import type { EncryptedPiiVault } from '../types.ts';

const ITERATIONS = 100000;
const KEY_LENGTH_BITS = 256;
const IV_LENGTH_BYTES = 12;
const SALT_LENGTH_BYTES = 16;

/**
 * Converts a Uint8Array buffer to a Base64 string.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Converts a Base64 string to a Uint8Array buffer.
 */
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Derives an AES-256-GCM CryptoKey using PBKDF2-HMAC-SHA256 (100k iterations).
 */
export async function deriveKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: KEY_LENGTH_BITS },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts a plaintext PII map locally into an EncryptedPiiVault structure.
 * Wire format is [ciphertext || 16-byte auth tag].
 */
export async function encryptPiiMap(
  piiMap: Record<string, string>,
  passphrase: string,
  options?: { fixedSalt?: Uint8Array; fixedIv?: Uint8Array }
): Promise<EncryptedPiiVault> {
  const salt = options?.fixedSalt ?? crypto.getRandomValues(new Uint8Array(SALT_LENGTH_BYTES));
  const iv = options?.fixedIv ?? crypto.getRandomValues(new Uint8Array(IV_LENGTH_BYTES));
  const derivedKey = await deriveKeyFromPassphrase(passphrase, salt);

  const enc = new TextEncoder();
  const plaintextBytes = enc.encode(JSON.stringify(piiMap));

  const wireBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    derivedKey,
    plaintextBytes
  );

  const entityTypes = Array.from(
    new Set(
      Object.keys(piiMap).map((key) => {
        const match = key.match(/^\[([A-Z_]+)(?:_\d+)?\]$/);
        return match ? match[1] : 'OTHER';
      })
    )
  );

  return {
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-HMAC-SHA256',
    iterations: ITERATIONS,
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(wireBuffer)),
    entityCount: Object.keys(piiMap).length,
    entityTypes,
  };
}

/**
 * Decrypts an EncryptedPiiVault using the workspace passphrase.
 * Returns the plaintext PII token map. Throws on incorrect passphrase or tampered ciphertext.
 */
export async function decryptPiiVault(
  vault: EncryptedPiiVault,
  passphrase: string
): Promise<Record<string, string>> {
  const salt = base64ToBytes(vault.saltB64);
  const iv = base64ToBytes(vault.ivB64);
  const wireBytes = base64ToBytes(vault.ciphertextB64);

  const derivedKey = await deriveKeyFromPassphrase(passphrase, salt);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    derivedKey,
    wireBytes as BufferSource
  );

  const dec = new TextDecoder();
  const jsonString = dec.decode(decryptedBuffer);
  return JSON.parse(jsonString) as Record<string, string>;
}

/**
 * Rehydrates a sanitized text in DOM memory by replacing tokens with real PII values.
 */
export function rehydrateText(
  sanitizedText: string,
  piiMap: Record<string, string>
): string {
  let rehydrated = sanitizedText;
  for (const [token, realValue] of Object.entries(piiMap)) {
    rehydrated = rehydrated.split(token).join(realValue);
  }
  return rehydrated;
}
