import XCTest
@testable import ClaimBridgeCore

final class WorkstreamCTests: XCTestCase {

    // MARK: - 1. Cryptographic Parity & Adversarial Security (Test S3)

    func testGoldenVector1Parity() throws {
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

        let vault = try PIIVaultCrypto.encryptPiiMap(piiMap: piiMap, passphrase: passphrase, fixedSalt: salt, fixedIv: iv)
        XCTAssertEqual(vault.ciphertextB64, expectedCiphertextB64, "Golden Vector 1 ciphertext mismatch")

        let decrypted = try PIIVaultCrypto.decryptPiiVault(vault: vault, passphrase: passphrase)
        XCTAssertEqual(decrypted, piiMap)
    }

    func testGoldenVector2Parity() throws {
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

        let vault = try PIIVaultCrypto.encryptPiiMap(piiMap: piiMap, passphrase: passphrase, fixedSalt: salt, fixedIv: iv)
        XCTAssertEqual(vault.ciphertextB64, expectedCiphertextB64, "Golden Vector 2 ciphertext mismatch")

        let decrypted = try PIIVaultCrypto.decryptPiiVault(vault: vault, passphrase: passphrase)
        XCTAssertEqual(decrypted, piiMap)
    }

    func testAdversarialS3WrongPassphraseAndTamperFailClosed() throws {
        let piiMap = ["[POLICYHOLDER_1]": "Marcus Vance", "[ADDRESS_1]": "1180 Cedar Ridge Lane"]
        let vault = try PIIVaultCrypto.encryptPiiMap(piiMap: piiMap, passphrase: "CORRECT-PASSWORD")

        XCTAssertThrowsError(try PIIVaultCrypto.decryptPiiVault(vault: vault, passphrase: "WRONG-PASSWORD")) { error in
            XCTAssertEqual(error as? PIIVaultCryptoError, .decryptionFailed)
        }

        var tamperedBytes = Data(base64Encoded: vault.ciphertextB64)!
        tamperedBytes[8] ^= 0x01
        let tamperedVault = EncryptedPiiVault(
            algorithm: vault.algorithm,
            kdf: vault.kdf,
            iterations: vault.iterations,
            saltB64: vault.saltB64,
            ivB64: vault.ivB64,
            ciphertextB64: tamperedBytes.base64EncodedString(),
            entityCount: vault.entityCount,
            entityTypes: vault.entityTypes
        )

        XCTAssertThrowsError(try PIIVaultCrypto.decryptPiiVault(vault: tamperedVault, passphrase: "CORRECT-PASSWORD")) { error in
            XCTAssertEqual(error as? PIIVaultCryptoError, .decryptionFailed)
        }
    }

    func testNewlineAndControlCharacterJsonRoundtrip() throws {
        let piiMap = [
            "[POLICYHOLDER_1]": "Jane \"JJ\" Doe",
            "[ADDRESS_1]": "742 Evergreen\nApt 2B\tFloor 2"
        ]
        let vault = try PIIVaultCrypto.encryptPiiMap(piiMap: piiMap, passphrase: "STORM-2026-VAULT")
        let decrypted = try PIIVaultCrypto.decryptPiiVault(vault: vault, passphrase: "STORM-2026-VAULT")
        XCTAssertEqual(decrypted, piiMap)
    }

    // MARK: - 2. On-Device Airlock & Fail-Closed Privacy (Decision D-004)

    func testAppleAirlockSanitizationAndHonestProvenance() throws {
        let rawNote = "Met with homeowner John Doe at 1042 Maple Drive, Denver CO 80203. Policy HO3-847291. Contact phone (303) 555-0199."
        let result = try AppleAirlockService.executeAirlock(rawNote: rawNote, passphrase: "STORM-2026-VAULT")

        XCTAssertFalse(result.redactedText.contains("John Doe"))
        XCTAssertFalse(result.redactedText.contains("1042 Maple Drive"))
        XCTAssertFalse(result.redactedText.contains("Denver CO 80203"))
        XCTAssertFalse(result.redactedText.contains("HO3-847291"))
        XCTAssertFalse(result.redactedText.contains("555-0199"))

        XCTAssertTrue(result.requiresManualReview, "Regex/NLTagger airlock must require manual review per D-004")
        XCTAssertEqual(result.provenance.inferenceSource, .localDeterministicFallback)
        XCTAssertEqual(result.provenance.bytesSentToCloud, 0)
        XCTAssertEqual(result.vault.entityCount, result.piiMap.count)
    }

    func testMultiNameNLTaggerRedaction() throws {
        let multiNameNote = "Spoke with Alice Smith and Bob Johnson about roof damage while Carol Davis watched."
        let result = try AppleAirlockService.executeAirlock(rawNote: multiNameNote, passphrase: "STORM-2026-VAULT")

        XCTAssertFalse(result.redactedText.contains("Alice Smith"))
        XCTAssertFalse(result.redactedText.contains("Bob Johnson"))
        XCTAssertFalse(result.redactedText.contains("Carol Davis"))
    }

    func testHybridPolicyRouterFailClosed() throws {
        XCTAssertThrowsError(try HybridPolicyRouter.assertSafeForCloudDispatch(text: "Clean note", vaultExists: false, airlockVerified: true))
        XCTAssertThrowsError(try HybridPolicyRouter.assertSafeForCloudDispatch(text: "Clean note", vaultExists: true, airlockVerified: false))
        XCTAssertThrowsError(try HybridPolicyRouter.assertSafeForCloudDispatch(text: "Call 555-019-4821 immediately", vaultExists: true, airlockVerified: true))
        XCTAssertThrowsError(try HybridPolicyRouter.assertSafeForCloudDispatch(text: "At 742 Evergreen Terrace damage is severe", vaultExists: true, airlockVerified: true))
        XCTAssertNoThrow(try HybridPolicyRouter.assertSafeForCloudDispatch(text: "Inspection at [ADDRESS_1] with homeowner [POLICYHOLDER_1].", vaultExists: true, airlockVerified: true))
    }

    // MARK: - 3. Field Triage Service

    func testFieldTriageClassification() {
        let sanitized = "Inspected roof puncture following severe hail storm. Drywall ceiling sagging with active drip in master bedroom."
        let ticket = FieldTriageService.triageClaim(sanitizedNote: sanitized)

        XCTAssertEqual(ticket.perilCategory, .windHail)
        XCTAssertEqual(ticket.severity, .critical)
        XCTAssertEqual(ticket.estimatedUrgencyHours, 24)
        XCTAssertFalse(ticket.missingEvidenceNudges.isEmpty)
        XCTAssertEqual(ticket.aiProvenance?.inferenceSource, .localDeterministicFallback)
        XCTAssertEqual(ticket.aiProvenance?.bytesSentToCloud, 0)
    }

    // MARK: - 4. Codable Schema Parity

    func testClaimCodableRoundtrip() throws {
        let vault = EncryptedPiiVault(
            saltB64: "AQIDBAUGBwgJCgsMDQ4PEA==",
            ivB64: "oaKjpKWmp6ipsLGy",
            ciphertextB64: "dummyCt==",
            entityCount: 1,
            entityTypes: ["POLICYHOLDER"]
        )

        let claim = Claim(
            claimId: "clm_test_001",
            workspaceId: "demo-storm-nov2026",
            createdByUid: "test_adjuster",
            sourcePlatform: "ios",
            createdAt: "2026-11-28T14:30:00Z",
            updatedAt: "2026-11-28T14:30:00Z",
            status: .triagedOffline,
            sanitizedNote: "Note text",
            airlockVerified: true,
            encryptedPiiVault: vault
        )

        let encoded = try JSONEncoder().encode(claim)
        let decoded = try JSONDecoder().decode(Claim.self, from: encoded)
        XCTAssertEqual(decoded, claim)
    }
}
