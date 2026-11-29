import Foundation

func assertCondition(_ condition: Bool, _ message: String) {
    if !condition {
        print("❌ ASSERTION FAILED: \(message)")
        exit(1)
    }
}

func runAllTests() {
    print("=== CLAIMBRIDGE IOS (WORKSTREAM C) AUTOMATED VERIFICATION ===")

    // 1. Golden Vector 1
    let pass1 = "STORM-2026-VAULT"
    let salt1 = Data(base64Encoded: "AQIDBAUGBwgJCgsMDQ4PEA==")!
    let iv1 = Data(base64Encoded: "oaKjpKWmp6ipsLGy")!
    let expectedCt1 = "c42Gok5IID9P3Qqb2YZaMi1NA+jx9GEZLp9Zcgx7XQIqpNqmuFDddULl7QX3KP+O9dAWYRZP3/CFvCsEg6IgoJ1YkF/yQtPpUdTimB+tl44zB2nZa81eMx+N7KpkvTV0dQMo0BCx7CJdx7+nBrk3O5xZal1eCEQ="
    let map1 = [
        "[POLICYHOLDER_1]": "Sarah Jenkins",
        "[ADDRESS_1]": "742 Evergreen Terrace",
        "[POLICY_ID_1]": "HO3-889124"
    ]
    do {
        let v1 = try PIIVaultCrypto.encryptPiiMap(piiMap: map1, passphrase: pass1, fixedSalt: salt1, fixedIv: iv1)
        assertCondition(v1.ciphertextB64 == expectedCt1, "Golden Vector 1 ciphertext mismatch")
        let dec1 = try PIIVaultCrypto.decryptPiiVault(vault: v1, passphrase: pass1)
        assertCondition(dec1 == map1, "Golden Vector 1 decryption mismatch")
        print("✔ 1. Golden Vector 1 (3-entity PII map parity): PASS")
    } catch {
        assertCondition(false, "Golden Vector 1 failed with error: \(error)")
    }

    // 2. Golden Vector 2
    let pass2 = "DEMO-UNDERWRITER-PASS-2026"
    let salt2 = Data(base64Encoded: "8fLz9PX29/jh4uPk5ebn6A==")!
    let iv2 = Data(base64Encoded: "wcLDxMXGx8jJ0NHS")!
    let expectedCt2 = "lbs1iNEBDHJSIh2I9W8zeCqk63rRP3zgbGHT3Y48l2YED+kYHPm6YqQ1dUWMVkJBLRjZg8X3eNk+tgCgSns2vNVpxtoCa3VYSCmTqb+LATR852h3DHRxZcQ9ZDosVMj6xAIB3zJZFvpW5U6P9HnP31/C69DwaZlr1mTol71i0J9zuFh821b0+y7zaJ7kt98w3+52OvnEXfWLW8iB1QRaFGbmk9xLc5HCQ4+bBtqfkt67ovH9kYN58nAX"
    let map2 = [
        "[POLICYHOLDER_1]": "Elena Rostova",
        "[ADDRESS_1]": "482 Harbor View Drive",
        "[POLICY_ID_1]": "HO3-119834",
        "[PHONE_1]": "555-019-4821",
        "[EMAIL_1]": "elena.rostova@example.com"
    ]
    do {
        let v2 = try PIIVaultCrypto.encryptPiiMap(piiMap: map2, passphrase: pass2, fixedSalt: salt2, fixedIv: iv2)
        assertCondition(v2.ciphertextB64 == expectedCt2, "Golden Vector 2 ciphertext mismatch")
        let dec2 = try PIIVaultCrypto.decryptPiiVault(vault: v2, passphrase: pass2)
        assertCondition(dec2 == map2, "Golden Vector 2 decryption mismatch")
        print("✔ 2. Golden Vector 2 (5-entity PII map parity): PASS")
    } catch {
        assertCondition(false, "Golden Vector 2 failed with error: \(error)")
    }

    // 3. Adversarial Test S3
    do {
        let vault = try PIIVaultCrypto.encryptPiiMap(piiMap: ["[POLICYHOLDER_1]": "Test User"], passphrase: "CORRECT")
        var wrongPassFailed = false
        do {
            _ = try PIIVaultCrypto.decryptPiiVault(vault: vault, passphrase: "WRONG")
        } catch {
            wrongPassFailed = true
        }
        assertCondition(wrongPassFailed, "Wrong passphrase did not fail closed")

        var tamperedBytes = Data(base64Encoded: vault.ciphertextB64)!
        tamperedBytes[4] ^= 0x01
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
        var tamperFailed = false
        do {
            _ = try PIIVaultCrypto.decryptPiiVault(vault: tamperedVault, passphrase: "CORRECT")
        } catch {
            tamperFailed = true
        }
        assertCondition(tamperFailed, "Bit flip in ciphertext did not fail closed")
        print("✔ 3. Adversarial Test S3 (Wrong Passphrase & Ciphertext Tamper): PASS")
    } catch {
        assertCondition(false, "Adversarial S3 test error: \(error)")
    }

    // 4. Newline & Control-Character JSON Escaping Roundtrip (BUG-C04 Regression)
    do {
        let specialMap = [
            "[POLICYHOLDER_1]": "Jane \"JJ\" Doe",
            "[ADDRESS_1]": "742 Evergreen\nApt 2B\tFloor 2"
        ]
        let v = try PIIVaultCrypto.encryptPiiMap(piiMap: specialMap, passphrase: "STORM-2026-VAULT")
        let dec = try PIIVaultCrypto.decryptPiiVault(vault: v, passphrase: "STORM-2026-VAULT")
        assertCondition(dec == specialMap, "Newline/tab JSON roundtrip mismatch")
        print("✔ 4. Canonical JSON Newline/Tab Escaping Roundtrip: PASS")
    } catch {
        assertCondition(false, "Newline/tab JSON roundtrip failed: \(error)")
    }

    // 5. In-Memory Rehydration
    let sanitizedText = "Inspection at [ADDRESS_1] for homeowner [POLICYHOLDER_1]."
    let piiValues = ["[POLICYHOLDER_1]": "Jane Doe", "[ADDRESS_1]": "123 Main St"]
    let rehydrated = PIIVaultCrypto.rehydrateText(sanitizedText: sanitizedText, piiMap: piiValues)
    assertCondition(rehydrated == "Inspection at 123 Main St for homeowner Jane Doe.", "Rehydration failed")
    print("✔ 5. In-Memory Rehydration Parity: PASS")

    // 6. Local Airlock & Authentic Provenance
    let rawNote = "Met with homeowner John Doe at 1042 Maple Drive, Denver CO 80203. Policy HO3-847291. Phone (303) 555-0199."
    do {
        let res = try AppleAirlockService.executeAirlock(rawNote: rawNote, passphrase: "STORM-2026-VAULT")
        assertCondition(!res.redactedText.contains("John Doe"), "Airlock leaked John Doe")
        assertCondition(!res.redactedText.contains("1042 Maple Drive"), "Airlock leaked street address")
        assertCondition(!res.redactedText.contains("Denver CO 80203"), "Airlock leaked City ST ZIP")
        assertCondition(!res.redactedText.contains("HO3-847291"), "Airlock leaked policy number")
        assertCondition(!res.redactedText.contains("555-0199"), "Airlock leaked phone number")
        assertCondition(res.requiresManualReview, "Airlock must require manual review (D-004)")
        assertCondition(res.provenance.inferenceSource == .localDeterministicFallback, "Regex+NLTagger airlock must report LOCAL_DETERMINISTIC_FALLBACK")
        assertCondition(res.provenance.bytesSentToCloud == 0, "Airlock must send 0 B to cloud")
        print("✔ 6. Local Airlock (Zero PII Leakage & Authentic Provenance): PASS")
    } catch {
        assertCondition(false, "Airlock failed with error: \(error)")
    }

    // 7. Multi-Name NLTagger Redaction (BUG-C01 Regression)
    let multiNameNote = "Spoke with Alice Smith and Bob Johnson about roof damage while Carol Davis watched."
    do {
        let res = try AppleAirlockService.executeAirlock(rawNote: multiNameNote, passphrase: "STORM-2026-VAULT")
        assertCondition(!res.redactedText.contains("Alice Smith"), "Airlock leaked Alice Smith")
        assertCondition(!res.redactedText.contains("Bob Johnson"), "Airlock leaked Bob Johnson")
        assertCondition(!res.redactedText.contains("Carol Davis"), "Airlock leaked Carol Davis")
        print("✔ 7. Multi-Name NLTagger Reverse-Order Redaction: PASS")
    } catch {
        assertCondition(false, "Multi-name NLTagger test failed: \(error)")
    }

    // 8. Fail-Closed Policy Router & Sync Guard
    var unverifiedBlocked = false
    do {
        try HybridPolicyRouter.assertSafeForCloudDispatch(text: "Clean note", vaultExists: true, airlockVerified: false)
    } catch {
        unverifiedBlocked = true
    }
    assertCondition(unverifiedBlocked, "Unverified note was not blocked from cloud dispatch")

    var leakedPhoneBlocked = false
    do {
        try HybridPolicyRouter.assertSafeForCloudDispatch(text: "Call 555-019-4821 immediately", vaultExists: true, airlockVerified: true)
    } catch {
        leakedPhoneBlocked = true
    }
    assertCondition(leakedPhoneBlocked, "Leaked phone was not blocked from cloud dispatch")

    var cleanDispatchAllowed = false
    do {
        try HybridPolicyRouter.assertSafeForCloudDispatch(text: "Inspection at [ADDRESS_1] with homeowner [POLICYHOLDER_1].", vaultExists: true, airlockVerified: true)
        cleanDispatchAllowed = true
    } catch {
        cleanDispatchAllowed = false
    }
    assertCondition(cleanDispatchAllowed, "Clean sanitized note was erroneously blocked")
    print("✔ 8. Fail-Closed Policy Router & Cloud Pre-Dispatch Guard: PASS")

    // 9. Field Triage Service & Authentic Provenance
    let triageInput = "Inspected roof puncture after severe hail storm. Drywall ceiling sagging with active drip in master bedroom."
    let ticket = FieldTriageService.triageClaim(sanitizedNote: triageInput)
    assertCondition(ticket.perilCategory == .windHail, "Triage misclassified peril")
    assertCondition(ticket.severity == .critical, "Triage misclassified severity")
    assertCondition(ticket.estimatedUrgencyHours == 24, "Triage wrong urgency")
    assertCondition(!ticket.missingEvidenceNudges.isEmpty, "Triage missing nudges")
    assertCondition(ticket.aiProvenance?.inferenceSource == .localDeterministicFallback, "Deterministic triage must report LOCAL_DETERMINISTIC_FALLBACK")
    assertCondition(ticket.aiProvenance?.bytesSentToCloud == 0, "Triage must send 0 B to cloud")
    print("✔ 9. Local Field Triage & Authentic Provenance: PASS")

    // 10. Claim & AirlockEntity Codable Roundtrip + Queue Guard
    let testVault = EncryptedPiiVault(
        saltB64: "AQIDBAUGBwgJCgsMDQ4PEA==",
        ivB64: "oaKjpKWmp6ipsLGy",
        ciphertextB64: "dummy==",
        entityCount: 1,
        entityTypes: ["POLICYHOLDER"]
    )
    let claim = Claim(
        claimId: "clm_test_999",
        workspaceId: "demo-storm-nov2026",
        createdByUid: "test_adjuster",
        sourcePlatform: "ios",
        createdAt: "2026-11-28T14:30:00Z",
        updatedAt: "2026-11-28T14:30:00Z",
        status: .triagedOffline,
        sanitizedNote: "Sanitized observation",
        airlockVerified: true,
        encryptedPiiVault: testVault,
        fieldTriage: ticket
    )
    do {
        let encData = try JSONEncoder().encode(claim)
        let decClaim = try JSONDecoder().decode(Claim.self, from: encData)
        assertCondition(decClaim == claim, "Claim Codable mismatch")
        try FirebaseSyncService.queueClaimForSync(claim)

        var unverifiedClaim = claim
        unverifiedClaim.airlockVerified = false
        var blockedQueue = false
        do {
            try FirebaseSyncService.queueClaimForSync(unverifiedClaim)
        } catch {
            blockedQueue = true
        }
        assertCondition(blockedQueue, "queueClaimForSync did not block unverified claim")
        print("✔ 10. Claim Schema Codable Roundtrip & Sync Queue Guard: PASS")
    } catch {
        assertCondition(false, "Claim Codable / Sync Queue test failed: \(error)")
    }

    print("\n🎉 ALL 10 SWIFT UNIT & REGRESSION TESTS PASSED CLEANLY!")
}

runAllTests()
