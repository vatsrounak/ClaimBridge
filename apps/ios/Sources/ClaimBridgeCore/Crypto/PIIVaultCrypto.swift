import Foundation
import CryptoKit
import CommonCrypto

public enum PIIVaultCryptoError: Error, LocalizedError, Equatable {
    case invalidBase64(String)
    case derivationFailed
    case encryptionFailed
    case decryptionFailed
    case invalidNonceLength
    case wireLengthTooShort
    case invalidJsonEncoding

    public var errorDescription: String? {
        switch self {
        case .invalidBase64(let field):
            return "Failed to decode base64 field: \(field)"
        case .derivationFailed:
            return "PBKDF2 key derivation failed"
        case .encryptionFailed:
            return "AES-256-GCM encryption failed"
        case .decryptionFailed:
            return "Authentication failed: Passphrase incorrect or ciphertext altered"
        case .invalidNonceLength:
            return "IV / Nonce must be exactly 12 bytes"
        case .wireLengthTooShort:
            return "Ciphertext wire buffer must be at least 16 bytes (auth tag)"
        case .invalidJsonEncoding:
            return "Failed to serialize or deserialize JSON payload"
        }
    }
}

public struct EncryptedPiiVault: Codable, Equatable {
    public let algorithm: String
    public let kdf: String
    public let iterations: Int
    public let saltB64: String
    public let ivB64: String
    public let ciphertextB64: String
    public let entityCount: Int
    public let entityTypes: [String]

    public init(
        algorithm: String = "AES-256-GCM",
        kdf: String = "PBKDF2-HMAC-SHA256",
        iterations: Int = 100_000,
        saltB64: String,
        ivB64: String,
        ciphertextB64: String,
        entityCount: Int,
        entityTypes: [String]
    ) {
        self.algorithm = algorithm
        self.kdf = kdf
        self.iterations = iterations
        self.saltB64 = saltB64
        self.ivB64 = ivB64
        self.ciphertextB64 = ciphertextB64
        self.entityCount = entityCount
        self.entityTypes = entityTypes
    }
}

public enum PIIVaultCrypto {
    public static let iterations: UInt32 = 100_000
    public static let saltLengthBytes: Int = 16
    public static let ivLengthBytes: Int = 12
    public static let tagLengthBytes: Int = 16
    public static let keyLengthBytes: Int = 32

    private static func canonicalRank(_ key: String) -> Int {
        if key.hasPrefix("[POLICYHOLDER") { return 1 }
        if key.hasPrefix("[ADDRESS") { return 2 }
        if key.hasPrefix("[POLICY_ID") { return 3 }
        if key.hasPrefix("[PHONE") { return 4 }
        if key.hasPrefix("[EMAIL") { return 5 }
        if key.hasPrefix("[FINANCIAL") { return 6 }
        return 7
    }

    private static func escapeJsonString(_ value: String) -> String {
        var escaped = ""
        escaped.reserveCapacity(value.count)
        for scalar in value.unicodeScalars {
            switch scalar.value {
            case 0x22: escaped += "\\\""
            case 0x5C: escaped += "\\\\"
            case 0x08: escaped += "\\b"
            case 0x0C: escaped += "\\f"
            case 0x0A: escaped += "\\n"
            case 0x0D: escaped += "\\r"
            case 0x09: escaped += "\\t"
            case 0x00...0x1F:
                escaped += String(format: "\\u%04x", scalar.value)
            default:
                escaped.unicodeScalars.append(scalar)
            }
        }
        return escaped
    }

    /// Serializes a PII dictionary into deterministic canonical JSON matching Web Crypto test vectors.
    public static func canonicalJsonData(for piiMap: [String: String]) -> Data {
        let sortedKeys = piiMap.keys.sorted { k1, k2 in
            let r1 = canonicalRank(k1)
            let r2 = canonicalRank(k2)
            if r1 != r2 { return r1 < r2 }
            return k1 < k2
        }
        let parts = sortedKeys.map { key -> String in
            let escapedKey = escapeJsonString(key)
            let escapedVal = escapeJsonString(piiMap[key]!)
            return "\"\(escapedKey)\":\"\(escapedVal)\""
        }
        let jsonString = "{" + parts.joined(separator: ",") + "}"
        return Data(jsonString.utf8)
    }

    /// Derives an AES-256 key using CommonCrypto PBKDF2-HMAC-SHA256 (100,000 iterations).
    public static func deriveKey(passphrase: String, salt: Data) throws -> SymmetricKey {
        var derivedBytes = [UInt8](repeating: 0, count: keyLengthBytes)
        let passBytes = Array(passphrase.utf8)

        let status = salt.withUnsafeBytes { saltPtr -> Int32 in
            guard let saltBaseAddress = saltPtr.bindMemory(to: UInt8.self).baseAddress else {
                return Int32(kCCMemoryFailure)
            }
            return CCKeyDerivationPBKDF(
                CCPBKDFAlgorithm(kCCPBKDF2),
                passBytes, passBytes.count,
                saltBaseAddress, salt.count,
                CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
                iterations,
                &derivedBytes, keyLengthBytes
            )
        }

        guard status == kCCSuccess else {
            throw PIIVaultCryptoError.derivationFailed
        }

        return SymmetricKey(data: derivedBytes)
    }

    /// Encrypts a plaintext PII map locally into an EncryptedPiiVault.
    /// Wire format for ciphertextB64 is [ciphertext || 16-byte tag] matching Web Crypto.
    public static func encryptPiiMap(
        piiMap: [String: String],
        passphrase: String,
        fixedSalt: Data? = nil,
        fixedIv: Data? = nil
    ) throws -> EncryptedPiiVault {
        let salt: Data
        if let fixedSalt = fixedSalt {
            salt = fixedSalt
        } else {
            var randomSalt = [UInt8](repeating: 0, count: saltLengthBytes)
            guard SecRandomCopyBytes(kSecRandomDefault, saltLengthBytes, &randomSalt) == errSecSuccess else {
                throw PIIVaultCryptoError.encryptionFailed
            }
            salt = Data(randomSalt)
        }

        let iv: Data
        if let fixedIv = fixedIv {
            guard fixedIv.count == ivLengthBytes else {
                throw PIIVaultCryptoError.invalidNonceLength
            }
            iv = fixedIv
        } else {
            var randomIv = [UInt8](repeating: 0, count: ivLengthBytes)
            guard SecRandomCopyBytes(kSecRandomDefault, ivLengthBytes, &randomIv) == errSecSuccess else {
                throw PIIVaultCryptoError.encryptionFailed
            }
            iv = Data(randomIv)
        }

        let key = try deriveKey(passphrase: passphrase, salt: salt)
        let nonce = try AES.GCM.Nonce(data: iv)

        let plaintextData = canonicalJsonData(for: piiMap)
        let sealedBox = try AES.GCM.seal(plaintextData, using: key, nonce: nonce)
        let wireData = sealedBox.ciphertext + sealedBox.tag

        let entityTypes = Array(Set(piiMap.keys.map { token -> String in
            if token.hasPrefix("[POLICYHOLDER") { return "POLICYHOLDER" }
            if token.hasPrefix("[ADDRESS") { return "ADDRESS" }
            if token.hasPrefix("[POLICY_ID") { return "POLICY_ID" }
            if token.hasPrefix("[PHONE") { return "PHONE" }
            if token.hasPrefix("[EMAIL") { return "EMAIL" }
            if token.hasPrefix("[FINANCIAL") { return "FINANCIAL" }
            return "OTHER"
        })).sorted()

        return EncryptedPiiVault(
            algorithm: "AES-256-GCM",
            kdf: "PBKDF2-HMAC-SHA256",
            iterations: Int(iterations),
            saltB64: salt.base64EncodedString(),
            ivB64: iv.base64EncodedString(),
            ciphertextB64: wireData.base64EncodedString(),
            entityCount: piiMap.count,
            entityTypes: entityTypes
        )
    }

    /// Decrypts an EncryptedPiiVault into a plaintext token dictionary.
    /// Splits wire buffer into [ciphertext] and [16-byte tag] for CryptoKit AES.GCM.SealedBox.
    public static func decryptPiiVault(
        vault: EncryptedPiiVault,
        passphrase: String
    ) throws -> [String: String] {
        guard let salt = Data(base64Encoded: vault.saltB64) else {
            throw PIIVaultCryptoError.invalidBase64("saltB64")
        }
        guard let iv = Data(base64Encoded: vault.ivB64) else {
            throw PIIVaultCryptoError.invalidBase64("ivB64")
        }
        guard let wireData = Data(base64Encoded: vault.ciphertextB64) else {
            throw PIIVaultCryptoError.invalidBase64("ciphertextB64")
        }

        guard wireData.count >= tagLengthBytes else {
            throw PIIVaultCryptoError.wireLengthTooShort
        }

        let ciphertext = wireData.prefix(wireData.count - tagLengthBytes)
        let tag = wireData.suffix(tagLengthBytes)

        let key = try deriveKey(passphrase: passphrase, salt: salt)
        let nonce = try AES.GCM.Nonce(data: iv)
        let sealedBox = try AES.GCM.SealedBox(nonce: nonce, ciphertext: ciphertext, tag: tag)

        do {
            let decryptedData = try AES.GCM.open(sealedBox, using: key)
            let piiMap = try JSONDecoder().decode([String: String].self, from: decryptedData)
            return piiMap
        } catch {
            throw PIIVaultCryptoError.decryptionFailed
        }
    }

    /// Rehydrates sanitized text in local memory by replacing tokens with real PII values.
    public static func rehydrateText(sanitizedText: String, piiMap: [String: String]) -> String {
        var result = sanitizedText
        for (token, realValue) in piiMap {
            result = result.replacingOccurrences(of: token, with: realValue)
        }
        return result
    }
}
