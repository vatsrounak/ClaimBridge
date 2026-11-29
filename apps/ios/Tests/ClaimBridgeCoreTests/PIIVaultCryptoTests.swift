import XCTest
@testable import ClaimBridgeCore

final class PIIVaultCryptoTests: XCTestCase {

    func testGoldenVector1() throws {
        let passphrase = "STORM-2026-VAULT"
        let saltB64 = "AQIDBAUGBwgJCgsMDQ4PEA=="
        let ivB64 = "oaKjpKWmp6ipsLGy"
        let expectedCiphertextB64 = "c42Gok5IID9P3Qqb2YZaMi1NA+jx9GEZLp9Zcgx7XQIqpNqmuFDddULl7QX3KP+O9dAWYRZP3/CFvCsEg6IgoJ1YkF/yQtPpUdTimB+tl44zB2nZa81eMx+N7KpkvTV0dQMo0BCx7CJdx7+nBrk3O5xZal1eCEQ="

        guard let salt = Data(base64Encoded: saltB64),
              let iv = Data(base64Encoded: ivB64) else {
            XCTFail("Base64 decode failed")
            return
        }

        let piiMap = [
            "[POLICYHOLDER_1]": "Sarah Jenkins",
            "[ADDRESS_1]": "742 Evergreen Terrace",
            "[POLICY_ID_1]": "HO3-889124"
        ]

        // 1. Encryption matches expected Golden Vector 1
        let vault = try PIIVaultCrypto.encryptPiiMap(
            piiMap: piiMap,
            passphrase: passphrase,
            fixedSalt: salt,
            fixedIv: iv
        )

        XCTAssertEqual(vault.ciphertextB64, expectedCiphertextB64)
        XCTAssertEqual(vault.saltB64, saltB64)
        XCTAssertEqual(vault.ivB64, ivB64)
        XCTAssertEqual(vault.entityCount, 3)

        // 2. Decryption yields original map
        let decrypted = try PIIVaultCrypto.decryptPiiVault(vault: vault, passphrase: passphrase)
        XCTAssertEqual(decrypted, piiMap)
    }

    func testGoldenVector2() throws {
        let passphrase = "DEMO-UNDERWRITER-PASS-2026"
        let saltB64 = "8fLz9PX29/jh4uPk5ebn6A=="
        let ivB64 = "wcLDxMXGx8jJ0NHS"
        let expectedCiphertextB64 = "lbs1iNEBDHJSIh2I9W8zeCqk63rRP3zgbGHT3Y48l2YED+kYHPm6YqQ1dUWMVkJBLRjZg8X3eNk+tgCgSns2vNVpxtoCa3VYSCmTqb+LATR852h3DHRxZcQ9ZDosVMj6xAIB3zJZFvpW5U6P9HnP31/C69DwaZlr1mTol71i0J9zuFh821b0+y7zaJ7kt98w3+52OvnEXfWLW8iB1QRaFGbmk9xLc5HCQ4+bBtqfkt67ovH9kYN58nAX"

        guard let salt = Data(base64Encoded: saltB64),
              let iv = Data(base64Encoded: ivB64) else {
            XCTFail("Base64 decode failed")
            return
        }

        let piiMap = [
            "[POLICYHOLDER_1]": "Elena Rostova",
            "[ADDRESS_1]": "482 Harbor View Drive",
            "[POLICY_ID_1]": "HO3-119834",
            "[PHONE_1]": "555-019-4821",
            "[EMAIL_1]": "elena.rostova@example.com"
        ]

        let vault = try PIIVaultCrypto.encryptPiiMap(
            piiMap: piiMap,
            passphrase: passphrase,
            fixedSalt: salt,
            fixedIv: iv
        )

        XCTAssertEqual(vault.ciphertextB64, expectedCiphertextB64)

        let decrypted = try PIIVaultCrypto.decryptPiiVault(vault: vault, passphrase: passphrase)
        XCTAssertEqual(decrypted, piiMap)
    }

    func testAdversarialTamperAndWrongPassphraseFailClosed() throws {
        let passphrase = "STORM-2026-VAULT"
        let piiMap = [
            "[POLICYHOLDER_1]": "Marcus Vance",
            "[ADDRESS_1]": "1180 Cedar Ridge Lane"
        ]

        let vault = try PIIVaultCrypto.encryptPiiMap(piiMap: piiMap, passphrase: passphrase)

        // 1. Wrong passphrase must fail closed
        XCTAssertThrowsError(try PIIVaultCrypto.decryptPiiVault(vault: vault, passphrase: "WRONG-PASSPHRASE")) { error in
            guard let cryptoError = error as? PIIVaultCryptoError else {
                XCTFail("Unexpected error type: \(error)")
                return
            }
            XCTAssertEqual(cryptoError, .decryptionFailed)
        }

        // 2. Tampered ciphertext bit flip must fail closed
        guard var rawBytes = Data(base64Encoded: vault.ciphertextB64) else {
            XCTFail("Invalid base64")
            return
        }
        rawBytes[10] ^= 0x01 // Flip single bit
        let tamperedVault = EncryptedPiiVault(
            algorithm: vault.algorithm,
            kdf: vault.kdf,
            iterations: vault.iterations,
            saltB64: vault.saltB64,
            ivB64: vault.ivB64,
            ciphertextB64: rawBytes.base64EncodedString(),
            entityCount: vault.entityCount,
            entityTypes: vault.entityTypes
        )

        XCTAssertThrowsError(try PIIVaultCrypto.decryptPiiVault(vault: tamperedVault, passphrase: passphrase)) { error in
            guard let cryptoError = error as? PIIVaultCryptoError else {
                XCTFail("Unexpected error type: \(error)")
                return
            }
            XCTAssertEqual(cryptoError, .decryptionFailed)
        }
    }

    func testRehydrateText() {
        let sanitized = "Inspection at [ADDRESS_1] with homeowner [POLICYHOLDER_1]."
        let piiMap = [
            "[POLICYHOLDER_1]": "Jane Doe",
            "[ADDRESS_1]": "123 Main St"
        ]
        let rehydrated = PIIVaultCrypto.rehydrateText(sanitizedText: sanitized, piiMap: piiMap)
        XCTAssertEqual(rehydrated, "Inspection at 123 Main St with homeowner Jane Doe.")
    }
}
