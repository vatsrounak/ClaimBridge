import type { Claim } from '../types.ts';

export const PRESEEDED_CLAIMS: Claim[] = [
  {
    claimId: 'clm_20261128_001',
    workspaceId: 'demo-storm-nov2026',
    createdByUid: 'anon_iphone17_adjuster',
    sourcePlatform: 'ios',
    createdAt: '2026-11-28T14:30:00Z',
    updatedAt: '2026-11-28T14:32:00Z',
    status: 'coverage_synthesized',
    airlockVerified: true,
    sanitizedNote:
      'Inspected property at [ADDRESS_1] following severe hail event on Nov 24. Homeowner [POLICYHOLDER_1] present with policy [POLICY_ID_1]. Found heavy impact damage on south-facing roof slope with multiple punctured asphalt shingles. In master bedroom directly beneath roof impact, drywall ceiling is sagging approximately 4 inches with active water drip. Subfloor beneath carpet registers 85% moisture. Inspected attic and noted light penetrating decking punctures. Immediate emergency tarping and ceiling stabilization required to prevent total drywall collapse.',
    encryptedPiiVault: {
      // Golden Vector 1 (passphrase: STORM-2026-VAULT)
      // Plaintext: Sarah Jenkins / 742 Evergreen Terrace / HO3-889124
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-HMAC-SHA256',
      iterations: 100000,
      saltB64: 'AQIDBAUGBwgJCgsMDQ4PEA==',
      ivB64: 'oaKjpKWmp6ipsLGy',
      ciphertextB64:
        'c42Gok5IID9P3Qqb2YZaMi1NA+jx9GEZLp9Zcgx7XQIqpNqmuFDddULl7QX3KP+O9dAWYRZP3/CFvCsEg6IgoJ1YkF/yQtPpUdTimB+tl44zB2nZa81eMx+N7KpkvTV0dQMo0BCx7CJdx7+nBrk3O5xZal1eCEQ=',
      entityCount: 3,
      entityTypes: ['POLICYHOLDER', 'ADDRESS', 'POLICY_ID'],
    },
    fieldTriage: {
      perilCategory: 'wind_hail',
      severity: 'critical',
      affectedAreas: [
        {
          room: 'Roof Assembly',
          element: 'South Slope Asphalt Shingles',
          observation: '12-square puncture pattern, fractured decking',
        },
        {
          room: 'Master Bedroom',
          element: 'Drywall Ceiling & Subfloor',
          observation: '4-inch sag with active drip, 85% subfloor dampness',
        },
      ],
      missingEvidenceNudges: [
        'Inspect attic decking directly above east wall for puncture points',
        'Check moisture meter reading on shared wall framing',
      ],
      estimatedUrgencyHours: 24,
      aiProvenance: {
        platform: 'ios',
        inferenceSource: 'ON_DEVICE',
        modelLabel: 'Pre-seeded iOS Fixture (Apple Foundation Models)',
        latencyMs: 380,
        bytesSentToCloud: 0,
      },
    },
    deskTriage: {
      oneLineBrief:
        'High-severity post-hail ceiling sag with active intrusion; requires attic roof-deck verification.',
      priorityScore: 94,
      recommendedPolicyId: 'policy-ho3-standard',
      underwriterFlags: [
        'Active water drip into living space',
        'Emergency tarping required',
        'Attic puncture verified',
      ],
      aiProvenance: {
        platform: 'web',
        inferenceSource: 'ON_DEVICE',
        modelLabel: 'Pre-seeded Fixture (Chrome Gemini Nano)',
        latencyMs: 290,
        bytesSentToCloud: 0,
      },
    },
    coverageAnalysis: {
      policyId: 'policy-ho3-standard',
      determination: 'LIKELY_COVERED_PENDING_INSPECTION',
      summarySanitized:
        'Sudden storm-created roof opening allowing rain intrusion is covered for [POLICYHOLDER_1] at [ADDRESS_1] under Perils Insured Against §2.c(8), subject to verifying absence of pre-existing repeated seepage under Exclusion §1.e.',
      clauseCitations: [
        {
          section: 'SECTION I - PERILS INSURED AGAINST §2.c(8)',
          clauseTitle: 'Storm-Created Openings & Rainwater Infiltration',
          relevance:
            'Covers interior water damage because hail force first damaged exterior roof assembly creating direct openings.',
          status: 'supports_coverage',
          verificationStatus: 'VERIFIED',
        },
        {
          section: 'SECTION I - EXCLUSIONS §1.e (Repeated Seepage)',
          clauseTitle: 'Continuous or Gradual Moisture Intrusion',
          relevance:
            'Inspect attic framing to confirm moisture intrusion is recent and not repeated leakage exceeding 14 days.',
          status: 'requires_verification',
          verificationStatus: 'VERIFIED',
        },
      ],
      repairScopeItems: [
        {
          item: 'Emergency roof tarp & water mitigation extraction',
          category: 'Mitigation',
          estRangeUsd: '$1,200 - $1,800',
        },
        {
          item: 'Master bedroom drywall & insulation replacement',
          category: 'Interior',
          estRangeUsd: '$2,400 - $3,600',
        },
        {
          item: 'South slope shingle replacement (12 squares)',
          category: 'Exterior',
          estRangeUsd: '$4,500 - $6,200',
        },
      ],
      adjusterNextActions: [
        'Document attic penetration points with measurement ruler',
        'Verify age of existing roof shingles with homeowner maintenance records',
      ],
      aiProvenance: {
        platform: 'web',
        inferenceSource: 'IN_CLOUD',
        modelLabel: 'Pre-seeded Fixture (gemini-3.8-flash)',
        latencyMs: 1420,
        bytesSentToCloud: 10450,
        inputTokensApprox: 2610,
      },
    },
  },
  {
    claimId: 'clm_20261128_002',
    workspaceId: 'demo-storm-nov2026',
    createdByUid: 'anon_iphone17_adjuster',
    sourcePlatform: 'ios',
    createdAt: '2026-11-28T16:15:00Z',
    updatedAt: '2026-11-28T16:20:00Z',
    status: 'synced',
    airlockVerified: true,
    sanitizedNote:
      'On-site inspection for policyholder [POLICYHOLDER_1] at [ADDRESS_1], policy number [POLICY_ID_1]. High sustained winds from storm system on Nov 26 caused a 12-inch diameter oak branch to fracture and impact west exterior wall. Vinyl siding shattered across a 10x8 foot section exposing oriented strand board (OSB) sheathing. One wall stud shows structural stress crack. Window casing on first floor guest bedroom is warped with broken seal, though glazing remained intact. No water entry detected in basement.',
    encryptedPiiVault: {
      // Encrypted with demo workspace passphrase: STORM-2026-VAULT
      // Plaintext: Elena Rostova / 482 Harbor View Drive / HO3-119834 / 555-019-4821 / elena.rostova@example.com
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-HMAC-SHA256',
      iterations: 100000,
      saltB64: '8fLz9PX29/jh4uPk5ebn6A==',
      ivB64: 'wcLDxMXGx8jJ0NHS',
      ciphertextB64:
        'LzG3dUMtpKDYqprLceNPH43svEB1suIBd6UeCXFRYA61T1caSl1ADnp57VUZU8s38KAWgbmcZkZQJ35nJ4TKO/H00AR2oqHxOxBalujnYE7RIKQRKOlCvAx7rlALJ8R4oJLO0MQ9WDsRMcpjC6/nqN64EQGcPb+PI8OOofWL9XChML+B12d2hQG/yckvnoXVmVrLFuMBmYHIzXZLfvPiPpoml6pE3Ci9TacmcdjU1aOur3SPzzk7GP7V',
      entityCount: 5,
      entityTypes: ['POLICYHOLDER', 'ADDRESS', 'POLICY_ID', 'PHONE', 'EMAIL'],
    },
    fieldTriage: {
      perilCategory: 'wind_hail',
      severity: 'high',
      affectedAreas: [
        {
          room: 'West Exterior Elevation',
          element: 'Vinyl Siding & OSB Sheathing',
          observation: '10x8 ft shattered siding section, fractured stud',
        },
        {
          room: 'Guest Bedroom',
          element: 'Window Casing & Trim',
          observation: 'Warped casing with broken seal, glazing intact',
        },
      ],
      missingEvidenceNudges: [
        'Document impact point with close-up ruler photos of fractured framing stud',
        'Inspect roof overhang and soffit directly above impacted siding',
      ],
      estimatedUrgencyHours: 48,
      aiProvenance: {
        platform: 'ios',
        inferenceSource: 'ON_DEVICE',
        modelLabel: 'Pre-seeded iOS Fixture (Apple Foundation Models)',
        latencyMs: 340,
        bytesSentToCloud: 0,
      },
    },
    deskTriage: {
      oneLineBrief:
        'Tree branch kinetic impact on west exterior wall with fractured stud and exposed sheathing.',
      priorityScore: 78,
      recommendedPolicyId: 'policy-ho3-standard',
      underwriterFlags: [
        'Exposed exterior sheathing',
        'Potential framing structural impact',
      ],
      aiProvenance: {
        platform: 'web',
        inferenceSource: 'ON_DEVICE',
        modelLabel: 'Pre-seeded Fixture (Chrome Gemini Nano)',
        latencyMs: 275,
        bytesSentToCloud: 0,
      },
    },
  },
  {
    claimId: 'clm_20261128_003',
    workspaceId: 'demo-storm-nov2026',
    createdByUid: 'anon_iphone17_adjuster',
    sourcePlatform: 'ios',
    createdAt: '2026-11-28T18:00:00Z',
    updatedAt: '2026-11-28T18:05:00Z',
    status: 'triaged_offline',
    airlockVerified: true,
    sanitizedNote:
      'Field assessment at [ADDRESS_1] for insured [POLICYHOLDER_1], policy [POLICY_ID_1]. Arrived home to find standing water across kitchen hardwood flooring. Traced source to burst pressurized cold water supply line beneath kitchen sink. Copper line exhibits sudden circumferential shear at compression fitting. Particle board base cabinet is swollen 3 inches. Hardwood planks in 12x15 foot kitchen area show severe cupping. Drywall behind base cabinet shows moisture line up to 14 inches.',
    encryptedPiiVault: {
      // Encrypted with demo workspace passphrase: STORM-2026-VAULT
      // Plaintext: Marcus Vance / 1180 Cedar Ridge Lane / HO3-554209
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-HMAC-SHA256',
      iterations: 100000,
      saltB64: 'ESIzRFVmd4iZqrvM3e7/AA==',
      ivB64: 'AQIDBAUGBwgJCgsM',
      ciphertextB64:
        'iuRf08pCSQoJsnb4A0IhdNqak/gHokx5fjW8/zMRtbxEnv5o1AcEngvT6SUBR7wJBeYU5vsE8wKLkyCAESbV8OvDa+Jxk0cZ0OAyErCGmfsT8RnTApMC8w9/sjaifO2veTcNIeECnRYn5mPFwfQdFIexk9jAbQ==',
      entityCount: 3,
      entityTypes: ['POLICYHOLDER', 'ADDRESS', 'POLICY_ID'],
    },
    fieldTriage: {
      perilCategory: 'water_intrusion',
      severity: 'high',
      affectedAreas: [
        {
          room: 'Kitchen',
          element: 'Hardwood Flooring & Sink Base Cabinet',
          observation: '12x15 ft severe cupping, 3-inch swollen cabinet base',
        },
      ],
      missingEvidenceNudges: [
        'Preserve failed copper fitting for subrogation metallurgical inspection',
        'Take thermal imaging scans of adjacent dining room wall to check moisture migration',
      ],
      estimatedUrgencyHours: 24,
      aiProvenance: {
        platform: 'ios',
        inferenceSource: 'ON_DEVICE',
        modelLabel: 'Pre-seeded iOS Fixture (Apple Foundation Models)',
        latencyMs: 310,
        bytesSentToCloud: 0,
      },
    },
  },
];
