# ClaimBridge — Cross-Platform Cryptographic Specification & Golden Vectors

**Document:** `shared/crypto-spec.md`  
**Standard:** PBKDF2-HMAC-SHA256 (100,000 rounds) + AES-256-GCM (12-byte IV, 16-byte tag)  
**Contract Version:** `1.0.0` (Frozen in Phase 0B)  
**Scope:** Client-side end-to-end encryption of the PII entity map (`encryptedPiiVault`). Plaintext PII maps must never be sent to cloud LLMs or stored in plaintext in Cloud Firestore.

---

## 1. Cryptographic Primitive Parameters

| Parameter | Specification | Platform Reference |
| :--- | :--- | :--- |
| **Key Derivation Function (KDF)** | `PBKDF2-HMAC-SHA256` | Web: `SubtleCrypto.deriveKey`<br>iOS: `CommonCrypto.CCKeyDerivationPBKDF` |
| **Iteration Count** | **`100,000`** iterations | OWASP recommendation for client-side password derivation |
| **Salt** | **16 bytes** (128 bits) cryptographically secure random bytes | Base64-encoded as `saltB64` in vault payload |
| **Derived Key Length** | **32 bytes** (256 bits) for `AES-256` | Wrapped as `CryptoKit.SymmetricKey` in Swift |
| **Symmetric Cipher** | **`AES-256-GCM`** (Galois/Counter Mode) | Web: `SubtleCrypto.encrypt`<br>iOS: `CryptoKit.AES.GCM` |
| **Initialization Vector (IV / Nonce)** | **12 bytes** (96 bits) cryptographically secure random bytes | Base64-encoded as `ivB64` in vault payload |
| **Authentication Tag** | **16 bytes** (128 bits) GCM authentication tag | Appended to ciphertext |
| **Wire Ciphertext Format** | **`ciphertextBytes || authTagBytes`** | Base64-encoded as `ciphertextB64` |

---

## 2. Cross-Platform Implementation Rules

### Web Crypto API (Browser / Chrome Desktop)
- Native `SubtleCrypto.encrypt` produces `[ciphertext || 16-byte tag]`.
- Native `SubtleCrypto.decrypt` expects the combined `[ciphertext || 16-byte tag]` buffer.
- To encrypt:
  ```typescript
  const derivedKey = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    passphraseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
  const wireBytes = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, derivedKey, plaintextBytes);
  // wireBytes is [ciphertext || 16-byte tag]
  ```

### Swift CryptoKit + CommonCrypto (iOS 26+ / macOS)
- Apple's `CryptoKit` does **not** provide PBKDF2 natively. Use `CommonCrypto.CCKeyDerivationPBKDF` to derive the 32-byte key:
  ```swift
  import CommonCrypto
  import CryptoKit

  func deriveKey(passphrase: String, salt: Data) -> SymmetricKey {
      var derivedBytes = [UInt8](repeating: 0, count: 32)
      let passBytes = Array(passphrase.utf8)
      salt.withUnsafeBytes { saltPtr in
          CCKeyDerivationPBKDF(
              CCPBKDFAlgorithm(kCCPBKDF2),
              passBytes, passBytes.count,
              saltPtr.bindMemory(to: UInt8.self).baseAddress, salt.count,
              CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
              100_000,
              &derivedBytes, 32
          )
      }
      return SymmetricKey(data: derivedBytes)
  }
  ```
- **Swift Wire Concatenation:** `CryptoKit.AES.GCM.seal` returns a `SealedBox` with separate `.ciphertext` and `.tag`. Swift must write `sealedBox.ciphertext + sealedBox.tag` into `ciphertextB64`.
- **Swift Decryption Split:** Swift must take the wire `Data`, split the last 16 bytes as `tag` and the prefix as `ciphertext`, and initialize `AES.GCM.SealedBox(nonce: nonce, ciphertext: ct, tag: tag)`.

---

## 3. Canonical Golden Test Vectors (Byte-Level Verification)

The following vectors are verified across both Node.js `crypto` and browser `SubtleCrypto` (Web Crypto API). Both Swift and TypeScript test suites must pass these exact vectors.

### Golden Test Vector 1 (Compact 3-Entity PII Map)
- **Vector ID:** `VECTOR-001-COMPACT`
- **Passphrase:** `STORM-2026-VAULT`
- **Salt (Hex):** `0102030405060708090a0b0c0d0e0f10`
- **Salt (Base64):** `AQIDBAUGBwgJCgsMDQ4PEA==`
- **IV / Nonce (Hex):** `a1a2a3a4a5a6a7a8a9b0b1b2`
- **IV / Nonce (Base64):** `oaKjpKWmp6ipsLGy`
- **Derived Key (Hex):** `de044df4b663626d7f28b793a443e67d58bed22541c878dd625956c68078cdc1`
- **Plaintext JSON (UTF-8):**
  ```json
  {"[POLICYHOLDER_1]":"Sarah Jenkins","[ADDRESS_1]":"742 Evergreen Terrace","[POLICY_ID_1]":"HO3-889124"}
  ```
- **Plaintext Byte Length:** `103` bytes
- **Wire Ciphertext Byte Length (`ciphertext + 16-byte tag`):** `119` bytes
- **Expected `ciphertextB64`:**
  ```text
  c42Gok5IID9P3Qqb2YZaMi1NA+jx9GEZLp9Zcgx7XQIqpNqmuFDddULl7QX3KP+O9dAWYRZP3/CFvCsEg6IgoJ1YkF/yQtPpUdTimB+tl44zB2nZa81eMx+N7KpkvTV0dQMo0BCx7CJdx7+nBrk3O5xZal1eCEQ=
  ```
- **Tamper Behavior:** Flipping any single bit of `ciphertextB64` causes `SubtleCrypto.decrypt` and `CryptoKit.AES.GCM.open` to throw an authentication failure.

---

### Golden Test Vector 2 (Extended 5-Entity PII Map)
- **Vector ID:** `VECTOR-002-EXTENDED`
- **Passphrase:** `DEMO-UNDERWRITER-PASS-2026`
- **Salt (Hex):** `f1f2f3f4f5f6f7f8e1e2e3e4e5e6e7e8`
- **Salt (Base64):** `8fLz9PX29/jh4uPk5ebn6A==`
- **IV / Nonce (Hex):** `c1c2c3c4c5c6c7c8c9d0d1d2`
- **IV / Nonce (Base64):** `wcLDxMXGx8jJ0NHS`
- **Derived Key (Hex):** `0f0ec2efe30c6aced233abb5b8476527464d82d7a746dd8401cbb757c3e0b06f`
- **Plaintext JSON (UTF-8):**
  ```json
  {"[POLICYHOLDER_1]":"Elena Rostova","[ADDRESS_1]":"482 Harbor View Drive","[POLICY_ID_1]":"HO3-119834","[PHONE_1]":"555-019-4821","[EMAIL_1]":"elena.rostova@example.com"}
  ```
- **Plaintext Byte Length:** `170` bytes
- **Wire Ciphertext Byte Length (`ciphertext + 16-byte tag`):** `186` bytes
- **Expected `ciphertextB64`:**
  ```text
  lbs1iNEBDHJSIh2I9W8zeCqk63rRP3zgbGHT3Y48l2YED+kYHPm6YqQ1dUWMVkJBLRjZg8X3eNk+tgCgSns2vNVpxtoCa3VYSCmTqb+LATR852h3DHRxZcQ9ZDosVMj6xAIB3zJZFvpW5U6P9HnP31/C69DwaZlr1mTol71i0J9zuFh821b0+y7zaJ7kt98w3+52OvnEXfWLW8iB1QRaFGbmk9xLc5HCQ4+bBtqfkt67ovH9kYN58nAX
  ```
- **Tamper Behavior:** Decryption with incorrect passphrase or modified tag cleanly fails closed with zero plaintext leakage.

---

## 4. Firestore Wire Schema for `encryptedPiiVault`

When stored in Cloud Firestore under `/workspaces/{workspaceId}/claims/{claimId}`, the vault is represented as a nested map:

```json
{
  "encryptedPiiVault": {
    "algorithm": "AES-256-GCM",
    "kdf": "PBKDF2-HMAC-SHA256",
    "iterations": 100000,
    "saltB64": "AQIDBAUGBwgJCgsMDQ4PEA==",
    "ivB64": "oaKjpKWmp6ipsLGy",
    "ciphertextB64": "c42Gok5IID9P3Qqb...",
    "entityCount": 3,
    "entityTypes": ["POLICYHOLDER", "ADDRESS", "POLICY_ID"]
  }
}
```
All plaintext identifiers remain strictly client-side.
