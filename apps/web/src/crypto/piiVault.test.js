import test from 'node:test';
import assert from 'node:assert/strict';

// In Node 25, globalThis.crypto is SubtleCrypto compliant
import {
  encryptPiiMap,
  decryptPiiVault,
  rehydrateText,
  base64ToBytes,
} from './piiVault.ts';

test('Golden Vector 1: Compact 3-entity PII map parity', async () => {
  const passphrase = 'STORM-2026-VAULT';
  const saltB64 = 'AQIDBAUGBwgJCgsMDQ4PEA==';
  const ivB64 = 'oaKjpKWmp6ipsLGy';
  const expectedCiphertextB64 =
    'c42Gok5IID9P3Qqb2YZaMi1NA+jx9GEZLp9Zcgx7XQIqpNqmuFDddULl7QX3KP+O9dAWYRZP3/CFvCsEg6IgoJ1YkF/yQtPpUdTimB+tl44zB2nZa81eMx+N7KpkvTV0dQMo0BCx7CJdx7+nBrk3O5xZal1eCEQ=';

  const piiMap = {
    '[POLICYHOLDER_1]': 'Sarah Jenkins',
    '[ADDRESS_1]': '742 Evergreen Terrace',
    '[POLICY_ID_1]': 'HO3-889124',
  };

  const vault = await encryptPiiMap(piiMap, passphrase, {
    fixedSalt: base64ToBytes(saltB64),
    fixedIv: base64ToBytes(ivB64),
  });

  assert.equal(vault.ciphertextB64, expectedCiphertextB64);
  assert.equal(vault.saltB64, saltB64);
  assert.equal(vault.ivB64, ivB64);
  assert.equal(vault.iterations, 100000);

  // Decrypt check
  const decrypted = await decryptPiiVault(vault, passphrase);
  assert.deepEqual(decrypted, piiMap);

  // Rehydration check
  const sanitized = 'Damaged roof at [ADDRESS_1] for [POLICYHOLDER_1] under policy [POLICY_ID_1].';
  const expectedRehydrated = 'Damaged roof at 742 Evergreen Terrace for Sarah Jenkins under policy HO3-889124.';
  assert.equal(rehydrateText(sanitized, decrypted), expectedRehydrated);
});

test('Golden Vector 2: Extended 5-entity PII map parity', async () => {
  const passphrase = 'DEMO-UNDERWRITER-PASS-2026';
  const saltB64 = '8fLz9PX29/jh4uPk5ebn6A==';
  const ivB64 = 'wcLDxMXGx8jJ0NHS';
  const expectedCiphertextB64 =
    'lbs1iNEBDHJSIh2I9W8zeCqk63rRP3zgbGHT3Y48l2YED+kYHPm6YqQ1dUWMVkJBLRjZg8X3eNk+tgCgSns2vNVpxtoCa3VYSCmTqb+LATR852h3DHRxZcQ9ZDosVMj6xAIB3zJZFvpW5U6P9HnP31/C69DwaZlr1mTol71i0J9zuFh821b0+y7zaJ7kt98w3+52OvnEXfWLW8iB1QRaFGbmk9xLc5HCQ4+bBtqfkt67ovH9kYN58nAX';

  const piiMap = {
    '[POLICYHOLDER_1]': 'Elena Rostova',
    '[ADDRESS_1]': '482 Harbor View Drive',
    '[POLICY_ID_1]': 'HO3-119834',
    '[PHONE_1]': '555-019-4821',
    '[EMAIL_1]': 'elena.rostova@example.com',
  };

  const vault = await encryptPiiMap(piiMap, passphrase, {
    fixedSalt: base64ToBytes(saltB64),
    fixedIv: base64ToBytes(ivB64),
  });

  assert.equal(vault.ciphertextB64, expectedCiphertextB64);

  // Decrypt check
  const decrypted = await decryptPiiVault(vault, passphrase);
  assert.deepEqual(decrypted, piiMap);
});

test('Adversarial Test S3: Wrong passphrase and tampered tag fail closed', async () => {
  const piiMap = { '[POLICYHOLDER_1]': 'Secret Person' };
  const vault = await encryptPiiMap(piiMap, 'CORRECT-PASS');

  // Wrong passphrase
  await assert.rejects(
    async () => {
      await decryptPiiVault(vault, 'WRONG-PASS');
    },
    (err) => err instanceof Error
  );

  // Tampered ciphertext (flip 1 byte)
  const tamperedBytes = base64ToBytes(vault.ciphertextB64);
  tamperedBytes[0] ^= 0x01;
  let binary = '';
  for (let i = 0; i < tamperedBytes.byteLength; i++) {
    binary += String.fromCharCode(tamperedBytes[i]);
  }
  const tamperedVault = {
    ...vault,
    ciphertextB64: btoa(binary),
  };

  await assert.rejects(
    async () => {
      await decryptPiiVault(tamperedVault, 'CORRECT-PASS');
    },
    (err) => err instanceof Error
  );
});
