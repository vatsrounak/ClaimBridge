# ClaimBridge — Security Architecture & Cryptographic Specification

**Document:** `docs/security.md`  
**Status:** Frozen & Cross-Platform Verified (`shared/crypto-spec.md` Compliant)  
**Verification Suite:** Automated Web Crypto & Swift CommonCrypto/CryptoKit suites (100% Bit-for-Bit Parity).

---

## 1. Cryptographic Wire Specification

ClaimBridge employs authenticated symmetric encryption to secure the homeowner identity map on-device before any synchronization or cloud transfer occurs.

### 1.1 Cipher & Key Derivation Parameters
- **Symmetric Cipher:** `AES-256-GCM` (NIST SP 800-38D)
  - Key Length: 256 bits (32 bytes)
  - Nonce / IV Length: 96 bits (12 bytes, cryptographically secure random)
  - Authentication Tag Length: 128 bits (16 bytes)
- **Key Derivation Function (KDF):** `PBKDF2-HMAC-SHA256` (RFC 8018 / NIST SP 800-132)
  - Iteration Count: **100,000 rounds** (OWASP Password Storage Cheat Sheet standard)
  - Salt Length: 128 bits (16 bytes, cryptographically secure random)
  - Output Key Length: 32 bytes (256 bits)
- **Secret Input:** User-supplied workspace passphrase (e.g. `STORM-2026-VAULT`).

### 1.2 Wire Buffer Construction
The ciphertext field on the wire follows the standard combined Web Crypto format:
```text
wireData = [ AES-GCM Ciphertext (variable length) || Auth Tag (16 bytes) ]
ciphertextB64 = Base64(wireData)
```

### 1.3 `EncryptedPiiVault` Data Schema
```json
{
  "algorithm": "AES-256-GCM",
  "kdf": "PBKDF2-HMAC-SHA256",
  "iterations": 100000,
  "saltB64": "AQIDBAUGBwgJCgsMDQ4PEA==",
  "ivB64": "oaKjpKWmp6ipsLGy",
  "ciphertextB64": "c42Gok5IID9P3Qqb2YZaMi1NA+jx9GEZLp9Zcgx7XQIqpNqmuFDddULl7QX3KP+O9dAWYRZP3/CFvCsEg6IgoJ1YkF/yQtPpUdTimB+tl44zB2nZa81eMx+N7KpkvTV0dQMo0BCx7CJdx7+nBrk3O5xZal1eCEQ=",
  "entityCount": 3,
  "entityTypes": ["ADDRESS", "POLICYHOLDER", "POLICY_ID"]
}
```

---

## 2. Cross-Platform Cryptographic Interoperability

To guarantee that a claim captured on an iPhone 17 in the field decrypts seamlessly in Google Chrome on the underwriter's desk, both implementations adhere strictly to canonical serialization.

### 2.1 Canonical Token Key Ordering
Standard JSON serialization produces non-deterministic key orders. ClaimBridge enforces **Semantic Canonical Ranking**:
```text
Rank 1: [POLICYHOLDER_*]
Rank 2: [ADDRESS_*]
Rank 3: [POLICY_ID_*]
Rank 4: [PHONE_*]
Rank 5: [EMAIL_*]
Rank 6: [FINANCIAL_*]
Rank 7: [OTHER_*]
```
Within identical ranks, keys are sorted alphabetically.

### 2.2 Control Character & RFC 8259 Escaping
To prevent corruption when field notes contain addresses with apartment numbers or line breaks, strings are escaped strictly per RFC 8259 (`\"`, `\\`, `\b`, `\f`, `\n`, `\r`, `\t`, and `\uXXXX` for control codes `0x00...0x1F`).

### 2.3 Golden Verification Vectors
Both implementations are continuously tested against frozen golden vectors:
- **Golden Vector 1 (3 Entities):**
  - Plaintext: `{"[POLICYHOLDER_1]":"Sarah Jenkins","[ADDRESS_1]":"742 Evergreen Terrace","[POLICY_ID_1]":"HO3-889124"}`
  - Passphrase: `STORM-2026-VAULT`
  - Salt: `AQIDBAUGBwgJCgsMDQ4PEA==`
  - IV: `oaKjpKWmp6ipsLGy`
  - Expected `ciphertextB64`: `c42Gok5IID9P3Qqb2YZaMi1NA+jx9GEZLp9Zcgx7XQIqpNqmuFDddULl7QX3KP+O9dAWYRZP3/CFvCsEg6IgoJ1YkF/yQtPpUdTimB+tl44zB2nZa81eMx+N7KpkvTV0dQMo0BCx7CJdx7+nBrk3O5xZal1eCEQ=`
  - **Verdict:** Bit-for-bit identical across Swift and Web Crypto.

---

## 3. Firestore Security Rules & Access Control

`firestore.rules` enforces multi-tenant workspace isolation and rejects any data payload containing unencrypted homeowner PII.

### 3.1 Workspace Authorization
```javascript
function isAuthorizedWorkspace(workspaceId) {
  return request.auth != null && (
    workspaceId == 'demo-storm-nov2026' ||
    exists(/databases/$(database)/documents/workspaces/$(workspaceId)/members/$(request.auth.uid))
  );
}
```
Anonymous and authenticated users can only read and write within explicitly authorized workspaces. Cross-workspace probes are rejected with `permission-denied`.

### 3.2 Anti-PII Rejection Gate
To guarantee that unredacted field notes are never accidentally synchronized, the rules inspect all write payloads:
```javascript
function hasNoBannedPiiKeys(data) {
  let bannedKeys = [
    'rawNote',
    'plaintextPii',
    'homeownerName',
    'ssn',
    'phone',
    'email',
    'policyHolderName',
    'piiMap'
  ];
  return !data.keys().hasAny(bannedKeys);
}
```
Any write containing any of these banned keys is aborted at the database boundary.

### 3.3 Creator Immutability & Anti-Spoofing
- On `create`: `request.resource.data.createdByUid == request.auth.uid`.
- On `update`: `request.resource.data.createdByUid == resource.data.createdByUid` (creators cannot be altered after creation).

---

## 4. Adversarial Security Verification (Test S3)

Both the Web Crypto and Swift test suites include negative security tests:
1. **Wrong Passphrase:** Supplying an incorrect passphrase throws authentication failure (`OperationError` in Web Crypto, `decryptionFailed` in Swift). Zero plaintext is returned.
2. **Ciphertext Tampering (Bit-Flip):** Flipping a single bit in the ciphertext or authentication tag causes GCM authentication tag verification to fail immediately. The vault fails closed.
