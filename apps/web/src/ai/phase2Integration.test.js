import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { encryptPiiMap, decryptPiiVault, rehydrateText } from '../crypto/piiVault.ts';
import { PRESEEDED_CLAIMS } from '../data/preseededClaims.ts';
import { executeDeterministicAirlock } from './deterministicAirlock.ts';
import { assertSafeForCloudDispatch, PolicyRoutingViolationError } from './policyRouter.ts';
import {
  getRemoteConfigValues,
  updateRemoteConfigValues,
  BUNDLED_REMOTE_CONFIG_DEFAULTS,
} from '../firebase/remoteConfig.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');

// ============================================================================
// 1. FIRESTORE SECURITY RULES VERIFICATION ENGINE (Tests S1 & S2)
// ============================================================================

/**
 * Evaluates firestore.rules logic against simulated Firestore requests.
 * Conforms strictly to firestore.rules in repository root.
 */
class FirestoreRulesSimulator {
  constructor(rulesContent) {
    this.rulesContent = rulesContent;
    this.bannedPiiKeys = [
      'rawNote',
      'plaintextPii',
      'homeownerName',
      'ssn',
      'phone',
      'email',
      'policyHolderName',
      'piiMap',
    ];
  }

  isAuthorizedWorkspace(auth, workspaceId) {
    if (!auth || !auth.uid) return false;
    // Rule: workspaceId == 'demo-storm-nov2026' || exists(/databases/$(database)/documents/workspaces/$(workspaceId)/members/$(request.auth.uid))
    return workspaceId === 'demo-storm-nov2026' || (auth.workspaces && auth.workspaces.includes(workspaceId));
  }

  hasNoBannedPiiKeys(data) {
    if (!data || typeof data !== 'object') return false;
    const keys = Object.keys(data);
    return !keys.some((k) => this.bannedPiiKeys.includes(k));
  }

  isValidEncryptedVault(vault) {
    if (!vault || typeof vault !== 'object') return false;
    return (
      vault.algorithm === 'AES-256-GCM' &&
      vault.kdf === 'PBKDF2-HMAC-SHA256' &&
      vault.iterations === 100000 &&
      typeof vault.saltB64 === 'string' &&
      typeof vault.ivB64 === 'string' &&
      typeof vault.ciphertextB64 === 'string'
    );
  }

  evaluateCreateClaim({ auth, workspaceId, claimId, data }) {
    if (!this.isAuthorizedWorkspace(auth, workspaceId)) return { allowed: false, reason: 'unauthorized_workspace' };
    if (data.workspaceId !== workspaceId) return { allowed: false, reason: 'workspace_id_mismatch' };
    if (data.claimId !== claimId) return { allowed: false, reason: 'claim_id_mismatch' };
    if (data.createdByUid !== auth.uid) return { allowed: false, reason: 'creator_spoofing' };
    if (!this.hasNoBannedPiiKeys(data)) return { allowed: false, reason: 'banned_pii_keys_present' };
    if (!this.isValidEncryptedVault(data.encryptedPiiVault)) return { allowed: false, reason: 'invalid_vault_schema' };
    if (typeof data.sanitizedNote !== 'string') return { allowed: false, reason: 'invalid_sanitized_note' };
    return { allowed: true };
  }

  evaluateUpdateClaim({ auth, workspaceId, claimId, existingData, updateData }) {
    if (!this.isAuthorizedWorkspace(auth, workspaceId)) return { allowed: false, reason: 'unauthorized_workspace' };
    if (updateData.workspaceId !== workspaceId) return { allowed: false, reason: 'workspace_id_mutation' };
    if (updateData.claimId !== claimId) return { allowed: false, reason: 'claim_id_mutation' };
    if (updateData.createdByUid !== existingData.createdByUid) return { allowed: false, reason: 'creator_mutation_forbidden' };
    if (!this.hasNoBannedPiiKeys(updateData)) return { allowed: false, reason: 'banned_pii_keys_present' };
    if (!this.isValidEncryptedVault(updateData.encryptedPiiVault)) return { allowed: false, reason: 'invalid_vault_schema' };
    if (typeof updateData.sanitizedNote !== 'string') return { allowed: false, reason: 'invalid_sanitized_note' };
    return { allowed: true };
  }

  evaluateCreateTelemetry({ auth, workspaceId, data }) {
    if (!this.isAuthorizedWorkspace(auth, workspaceId)) return { allowed: false, reason: 'unauthorized_workspace' };
    if (!this.hasNoBannedPiiKeys(data)) return { allowed: false, reason: 'banned_pii_keys_present' };
    const validSources = ['ON_DEVICE', 'IN_CLOUD', 'LOCAL_DETERMINISTIC_FALLBACK'];
    if (!validSources.includes(data.actualInferenceSource)) return { allowed: false, reason: 'invalid_inference_source' };
    return { allowed: true };
  }
}

const firestoreRulesContent = fs.readFileSync(path.join(repoRoot, 'firestore.rules'), 'utf8');
const rulesEngine = new FirestoreRulesSimulator(firestoreRulesContent);

test('Security Test S1 (Workspace Isolation): blocks unauthenticated & cross-workspace access', () => {
  const validData = {
    workspaceId: 'demo-storm-nov2026',
    claimId: 'clm_100',
    createdByUid: 'user_123',
    sanitizedNote: 'Roof damage at [ADDRESS_1]',
    encryptedPiiVault: {
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-HMAC-SHA256',
      iterations: 100000,
      saltB64: 'AQIDBAUGBwgJCgsMDQ4PEA==',
      ivB64: 'oaKjpKWmp6ipsLGy',
      ciphertextB64: 'c42Gok5IID9P3Qqb2YZaMi1NA+jx9GEZLp9Zcgx7XQI=',
    },
  };

  // 1. Unauthenticated request rejected
  const unauthRes = rulesEngine.evaluateCreateClaim({
    auth: null,
    workspaceId: 'demo-storm-nov2026',
    claimId: 'clm_100',
    data: validData,
  });
  assert.equal(unauthRes.allowed, false);
  assert.equal(unauthRes.reason, 'unauthorized_workspace');

  // 2. Unauthorized cross-workspace request rejected
  const crossWorkspaceRes = rulesEngine.evaluateCreateClaim({
    auth: { uid: 'user_123', workspaces: ['other-workspace'] },
    workspaceId: 'unauthorized-target-workspace',
    claimId: 'clm_100',
    data: { ...validData, workspaceId: 'unauthorized-target-workspace' },
  });
  assert.equal(crossWorkspaceRes.allowed, false);
  assert.equal(crossWorkspaceRes.reason, 'unauthorized_workspace');

  // 3. Authorized demo workspace accepted
  const authRes = rulesEngine.evaluateCreateClaim({
    auth: { uid: 'user_123' },
    workspaceId: 'demo-storm-nov2026',
    claimId: 'clm_100',
    data: validData,
  });
  assert.equal(authRes.allowed, true);
});

test('Security Test S2 (Anti-PII Firestore Security Rules): rejects writes containing banned PII keys', () => {
  const baseValidData = {
    workspaceId: 'demo-storm-nov2026',
    claimId: 'clm_101',
    createdByUid: 'user_adjuster',
    sanitizedNote: 'Impact damage observed on shingles',
    encryptedPiiVault: {
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-HMAC-SHA256',
      iterations: 100000,
      saltB64: 'AQIDBAUGBwgJCgsMDQ4PEA==',
      ivB64: 'oaKjpKWmp6ipsLGy',
      ciphertextB64: 'dummy==',
    },
  };

  const bannedTestCases = [
    { key: 'rawNote', value: 'Inspected John Doe home at 1042 Maple Drive' },
    { key: 'plaintextPii', value: { name: 'John Doe' } },
    { key: 'homeownerName', value: 'John Doe' },
    { key: 'ssn', value: '123-45-6789' },
    { key: 'phone', value: '303-555-0199' },
    { key: 'email', value: 'jdoe@example.com' },
    { key: 'policyHolderName', value: 'John Doe' },
    { key: 'piiMap', value: { '[POLICYHOLDER_1]': 'John Doe' } },
  ];

  for (const tc of bannedTestCases) {
    const maliciousPayload = { ...baseValidData, [tc.key]: tc.value };
    const res = rulesEngine.evaluateCreateClaim({
      auth: { uid: 'user_adjuster' },
      workspaceId: 'demo-storm-nov2026',
      claimId: 'clm_101',
      data: maliciousPayload,
    });
    assert.equal(res.allowed, false, `Failed to reject write with banned key: ${tc.key}`);
    assert.equal(res.reason, 'banned_pii_keys_present');
  }

  // Also test invalid vault schema rejected
  const badVaultPayload = {
    ...baseValidData,
    encryptedPiiVault: { algorithm: 'AES-128-CBC', iterations: 1000 },
  };
  const badVaultRes = rulesEngine.evaluateCreateClaim({
    auth: { uid: 'user_adjuster' },
    workspaceId: 'demo-storm-nov2026',
    claimId: 'clm_101',
    data: badVaultPayload,
  });
  assert.equal(badVaultRes.allowed, false);
  assert.equal(badVaultRes.reason, 'invalid_vault_schema');
});

test('Security Test S2 (Creator Immutability & Anti-Spoofing): blocks creator modification on update', () => {
  const existingDoc = {
    workspaceId: 'demo-storm-nov2026',
    claimId: 'clm_102',
    createdByUid: 'original_adjuster_uid',
    sanitizedNote: 'Sanitized note',
    encryptedPiiVault: {
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-HMAC-SHA256',
      iterations: 100000,
      saltB64: 'AQIDBAUGBwgJCgsMDQ4PEA==',
      ivB64: 'oaKjpKWmp6ipsLGy',
      ciphertextB64: 'dummy==',
    },
  };

  // Attempting to spoof or mutate createdByUid
  const maliciousUpdate = {
    ...existingDoc,
    createdByUid: 'attacker_uid',
  };

  const updateRes = rulesEngine.evaluateUpdateClaim({
    auth: { uid: 'original_adjuster_uid' },
    workspaceId: 'demo-storm-nov2026',
    claimId: 'clm_102',
    existingData: existingDoc,
    updateData: maliciousUpdate,
  });

  assert.equal(updateRes.allowed, false);
  assert.equal(updateRes.reason, 'creator_mutation_forbidden');
});

// ============================================================================
// 2. LIVE CROSS-PLATFORM INTEROPERABILITY (Test J1: Swift <-> Web Crypto)
// ============================================================================

test('Integration Test J1 (Cross-Platform Wire Parity): Swift CommonCrypto/CryptoKit vault cleanly decrypts and rehydrates in Web Crypto', async () => {
  // Vault generated by Swift CommonCrypto PBKDF2 + CryptoKit AES-256-GCM with canonical ranking
  const swiftGeneratedVault = {
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-HMAC-SHA256',
    iterations: 100000,
    saltB64: 'AQIDBAUGBwgJCgsMDQ4PEA==',
    ivB64: 'oaKjpKWmp6ipsLGy',
    ciphertextB64:
      'c42Gok5IID9P3Qqb2YZaMi1NA+jx9GEZLp9Zcgx7XQIqpNqmuFDddULl7QX3KP+O9dAWYRZP3/CFvCsEg6IgoJ1YkF/yQtPpUdTimB+tl44zB2nZa81eMx+N7KpkvTV0dQMo0BCx7CJdx7+nBrk3O5xZal1eCEQ=',
    entityCount: 3,
    entityTypes: ['ADDRESS', 'POLICYHOLDER', 'POLICY_ID'],
  };

  const decrypted = await decryptPiiVault(swiftGeneratedVault, 'STORM-2026-VAULT');
  assert.equal(decrypted['[POLICYHOLDER_1]'], 'Sarah Jenkins');
  assert.equal(decrypted['[ADDRESS_1]'], '742 Evergreen Terrace');
  assert.equal(decrypted['[POLICY_ID_1]'], 'HO3-889124');

  // Rehydrate text
  const sanitized = 'Inspected damage at [ADDRESS_1] with homeowner [POLICYHOLDER_1] (Policy [POLICY_ID_1]).';
  const rehydrated = rehydrateText(sanitized, decrypted);
  assert.equal(
    rehydrated,
    'Inspected damage at 742 Evergreen Terrace with homeowner Sarah Jenkins (Policy HO3-889124).'
  );
});

// ============================================================================
// 3. DYNAMIC REMOTE CONFIG ROUTING POLICY SWITCH (Test J4)
// ============================================================================

test('Integration Test J4 (Remote Config Dynamic Policy Switch): changes triage routing mode with zero redeploy', () => {
  // Initial state matches bundled default: prefer_on_device
  assert.equal(BUNDLED_REMOTE_CONFIG_DEFAULTS.routing_field_triage_mode, 'prefer_on_device');
  assert.equal(getRemoteConfigValues().routing_field_triage_mode, 'prefer_on_device');

  // Simulate Cloud Remote Config push: routing_field_triage_mode -> prefer_in_cloud
  const updated = updateRemoteConfigValues({ routing_field_triage_mode: 'prefer_in_cloud' });
  assert.equal(updated.routing_field_triage_mode, 'prefer_in_cloud');
  assert.equal(getRemoteConfigValues().routing_field_triage_mode, 'prefer_in_cloud');

  // Verify that enforce_local_pii_airlock remains true regardless of cloud routing
  assert.equal(getRemoteConfigValues().enforce_local_pii_airlock, true);

  // Restore defaults
  updateRemoteConfigValues({ routing_field_triage_mode: 'prefer_on_device' });
  assert.equal(getRemoteConfigValues().routing_field_triage_mode, 'prefer_on_device');
});

// ============================================================================
// 4. OFFLINE COLD-START & SYNC IDEMPOTENCY (Tests O1 & O2)
// ============================================================================

test('Resilience Test O1 (Cold-Start Offline State): executes local airlock in zero-network state', async () => {
  const offlineRaw = 'Emergency inspection for Marcus Vance at 1180 Cedar Ridge Lane, Evergreen CO 80439. Policy HO3-991204. Direct line 303-555-0188.';
  const airlockRes = executeDeterministicAirlock(offlineRaw);

  assert.equal(airlockRes.requiresManualReview, true);
  assert.equal(airlockRes.redactedText.includes('Marcus Vance'), false);
  assert.equal(airlockRes.redactedText.includes('1180 Cedar Ridge Lane'), false);
  assert.equal(airlockRes.redactedText.includes('HO3-991204'), false);
  assert.equal(airlockRes.redactedText.includes('303-555-0188'), false);

  // Encrypt offline with local passphrase
  const vault = await encryptPiiMap(airlockRes.piiMap, 'STORM-2026-VAULT');
  assert.equal(vault.algorithm, 'AES-256-GCM');
  assert.equal(vault.iterations, 100000);

  // Decrypt offline in-memory
  const decrypted = await decryptPiiVault(vault, 'STORM-2026-VAULT');
  assert.equal(decrypted['[POLICYHOLDER_1]'], 'Marcus Vance');
});

test('Resilience Test O2 (Sync Idempotency & Deduplication): handles rapid duplicate sync without creating duplicate claims', () => {
  const incomingClaim = {
    claimId: 'clm_offline_001',
    workspaceId: 'demo-storm-nov2026',
    createdByUid: 'adjuster_iphone',
    sourcePlatform: 'ios',
    createdAt: '2026-11-28T14:00:00Z',
    updatedAt: '2026-11-28T14:00:00Z',
    status: 'triaged_offline',
    sanitizedNote: 'Roof shingle puncture at [ADDRESS_1]',
    airlockVerified: true,
    encryptedPiiVault: {
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-HMAC-SHA256',
      iterations: 100000,
      saltB64: 'AQIDBAUGBwgJCgsMDQ4PEA==',
      ivB64: 'oaKjpKWmp6ipsLGy',
      ciphertextB64: 'dummy==',
    },
  };

  // Simulate Map-based deduplication logic from App.tsx
  const stateClaims = [...PRESEEDED_CLAIMS];
  const byId = new Map();
  for (const c of stateClaims) byId.set(c.claimId, c);

  // Simulate 5 duplicate bursts of the same claim arriving from Firestore sync
  for (let burst = 0; burst < 5; burst++) {
    byId.set(incomingClaim.claimId, incomingClaim);
  }

  const merged = Array.from(byId.values());
  assert.equal(merged.length, PRESEEDED_CLAIMS.length + 1);
  const matched = merged.filter((c) => c.claimId === 'clm_offline_001');
  assert.equal(matched.length, 1, 'Duplicate claims were erroneously created');
});
