import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decryptPiiVault } from '../crypto/piiVault.ts';
import { PRESEEDED_CLAIMS } from '../data/preseededClaims.ts';
import { POLICY_HO3_FULL_TEXT } from '../data/policyHo3.ts';
import { executeDeterministicAirlock } from './deterministicAirlock.ts';
import { runDeskTriage } from './hybridEngine.ts';
import { assertSafeForCloudDispatch, PolicyRoutingViolationError } from './policyRouter.ts';
import { findPolicyExcerpt, validateCoverageMemoCitations } from './citationValidator.ts';
import {
  PII_AIRLOCK_SCHEMA,
  DAMAGE_TICKET_SCHEMA,
  DESK_TRIAGE_SCHEMA,
  COVERAGE_MEMO_SCHEMA,
} from './schemas.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');

test('Pre-seeded Judge Claims (J6 vault parity): all 3 decrypt with STORM-2026-VAULT and have distinct PII maps', async () => {
  const seenPolicyholders = new Set();
  for (const claim of PRESEEDED_CLAIMS) {
    assert.equal(claim.airlockVerified, true);
    const decrypted = await decryptPiiVault(claim.encryptedPiiVault, 'STORM-2026-VAULT');
    assert.ok(decrypted['[POLICYHOLDER_1]'], `${claim.claimId} missing [POLICYHOLDER_1]`);
    assert.ok(decrypted['[ADDRESS_1]'], `${claim.claimId} missing [ADDRESS_1]`);
    assert.ok(decrypted['[POLICY_ID_1]'], `${claim.claimId} missing [POLICY_ID_1]`);
    assert.equal(
      seenPolicyholders.has(decrypted['[POLICYHOLDER_1]']),
      false,
      `Duplicate policyholder found on ${claim.claimId}`
    );
    seenPolicyholders.add(decrypted['[POLICYHOLDER_1]']);
  }
  assert.equal(seenPolicyholders.size, 3);
});

test('Deterministic Airlock & Fail-Closed Guard (D-004 / S2): redacts all 3 samples cleanly and blocks unverified cloud dispatch', () => {
  const samples = [
    {
      raw: 'Met with homeowner John Doe at 1042 Maple Drive, Denver CO 80203. Policy HO3-847291. Contact phone (303) 555-0199.',
      forbidden: ['John Doe', '1042 Maple Drive', 'Denver CO 80203', 'HO3-847291', '555-0199'],
    },
    {
      raw: 'Inspected residence of Sarah Jenkins at 512 Birch Lane, Minneapolis MN 55401 under policy HO3-492810. Reached policyholder at sjenkins@example.com.',
      forbidden: ['Sarah Jenkins', '512 Birch Lane', 'Minneapolis MN 55401', 'HO3-492810', 'sjenkins@example.com'],
    },
    {
      raw: 'Site inspection for Robert Chen located at 893 Elm Court, Austin TX 78701. Policy identifier HO3-319024. Homeowner mobile is 512-555-0144.',
      forbidden: ['Robert Chen', '893 Elm Court', 'Austin TX 78701', 'HO3-319024', '512-555-0144'],
    },
  ];

  for (const sample of samples) {
    const res = executeDeterministicAirlock(sample.raw);
    assert.equal(res.requiresManualReview, true);
    assert.ok(Array.isArray(res.entities) && res.entities.length >= 4);

    for (const leaked of sample.forbidden) {
      assert.equal(
        res.redactedText.includes(leaked),
        false,
        `PII leaked in redactedText: ${leaked} => ${res.redactedText}`
      );
    }

    assert.throws(
      () => assertSafeForCloudDispatch(res.redactedText, true, false),
      PolicyRoutingViolationError
    );

    assert.doesNotThrow(() => assertSafeForCloudDispatch(res.redactedText, true, true));
  }

  assert.throws(
    () => assertSafeForCloudDispatch('Call 555-019-4821 about HO3-889124', true, true),
    PolicyRoutingViolationError
  );
});

test('Adversarial Test P1 (Citation Validator): verifies canonical HO-3 clauses and flags fabricated clauses as UNVERIFIED_CITATION', () => {
  const canonicalFixture = fs.readFileSync(
    path.join(repoRoot, 'shared/fixtures/policy-ho3-standard.txt'),
    'utf8'
  );
  assert.equal(POLICY_HO3_FULL_TEXT, canonicalFixture);

  const syntheticMemo = {
    policyId: 'policy-ho3-standard',
    determination: 'LIKELY_COVERED_PENDING_INSPECTION',
    summarySanitized: 'Test memo',
    clauseCitations: [
      {
        section: 'SECTION I - PERILS INSURED AGAINST §2.c(8)',
        clauseTitle: 'Storm-Created Openings & Rainwater Infiltration',
        relevance: 'Valid peril citation',
        status: 'supports_coverage',
      },
      {
        section: 'SECTION I - EXCLUSIONS §1.e (Repeated Seepage)',
        clauseTitle: 'Continuous or Gradual Moisture Intrusion',
        relevance: 'Valid exclusion citation',
        status: 'requires_verification',
      },
      {
        section: 'SECTION IX - FLOOD BONUS',
        clauseTitle: 'Imaginary Flood Bonus Endorsement',
        relevance: 'Fabricated hallucinated citation',
        status: 'supports_coverage',
      },
    ],
    repairScopeItems: [],
    adjusterNextActions: [],
  };

  const validated = validateCoverageMemoCitations(syntheticMemo, POLICY_HO3_FULL_TEXT);
  assert.equal(validated.clauseCitations[0].verificationStatus, 'VERIFIED');
  assert.equal(validated.clauseCitations[1].verificationStatus, 'VERIFIED');
  assert.equal(validated.clauseCitations[2].verificationStatus, 'UNVERIFIED_CITATION');
  assert.match(findPolicyExcerpt('§2.c(8)', canonicalFixture).text, /ONLY IF the building first sustains direct physical damage/);
  assert.equal(findPolicyExcerpt('§2.c', canonicalFixture), null);
  assert.equal(findPolicyExcerpt('Peril 50', canonicalFixture), null);
});

test('Model entity suggestions preserve the original wording outside exact redactions', () => {
  const rawNote = 'Homeowner John Doe called A. J. while inspecting a hail-damaged roof.';
  const result = executeDeterministicAirlock(rawNote, [
    { originalValue: 'A. J.', entityType: 'OTHER' },
    { originalValue: 'invented value', entityType: 'OTHER' },
    { originalValue: 'POLICYHOLDER_1', entityType: 'OTHER' },
  ]);
  assert.equal(result.redactedText, 'Homeowner [POLICYHOLDER_1] called [OTHER_1] while inspecting a hail-damaged roof.');
  assert.deepEqual(result.piiMap, { '[POLICYHOLDER_1]': 'John Doe', '[OTHER_1]': 'A. J.' });
});

test('Desk triage has a labeled local route when neither AI engine is configured', async () => {
  const note = 'Water is dripping through the sagging ceiling at [ADDRESS_1].';
  await assert.rejects(runDeskTriage(note), /PRIVACY AIRLOCK VIOLATION/);
  const result = await runDeskTriage(note, { hasVault: true, airlockVerified: true });
  assert.equal(result.provenance.inferenceSource, 'LOCAL_DETERMINISTIC_FALLBACK');
  assert.equal(result.provenance.bytesSentToCloud, 0);
  assert.match(result.data.oneLineBrief, /safety hazard/i);
});

test('Shared Schema Compatibility: apps/web/src/ai/schemas.ts matches required fields in shared/schemas/*.json', () => {
  const pairs = [
    ['pii-airlock.schema.json', PII_AIRLOCK_SCHEMA],
    ['damage-ticket.schema.json', DAMAGE_TICKET_SCHEMA],
    ['desk-triage.schema.json', DESK_TRIAGE_SCHEMA],
    ['coverage-memo.schema.json', COVERAGE_MEMO_SCHEMA],
  ];

  for (const [filename, localSchema] of pairs) {
    const shared = JSON.parse(
      fs.readFileSync(path.join(repoRoot, 'shared/schemas', filename), 'utf8')
    );
    assert.deepEqual(localSchema.required, shared.required, `Required fields mismatch in ${filename}`);
    assert.equal(localSchema.additionalProperties, false, `Missing additionalProperties: false in ${filename}`);
  }
});
