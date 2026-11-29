export type PerilCategory =
  | 'wind_hail'
  | 'water_intrusion'
  | 'fire_smoke'
  | 'structural'
  | 'vandalism_theft'
  | 'other';

export type ClaimSeverity = 'critical' | 'high' | 'moderate' | 'low';

export type ClaimStatus =
  | 'triaged_offline'
  | 'synced'
  | 'under_review'
  | 'coverage_synthesized';

export type InferenceSource =
  | 'ON_DEVICE'
  | 'IN_CLOUD'
  | 'LOCAL_DETERMINISTIC_FALLBACK';

export interface AiProvenance {
  platform: 'ios' | 'web';
  inferenceSource: InferenceSource;
  modelLabel: string;
  latencyMs: number;
  bytesSentToCloud: number;
  inputTokensApprox?: number;
}

export interface EncryptedPiiVault {
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-HMAC-SHA256';
  iterations: number;
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  entityCount: number;
  entityTypes: string[];
}

export interface AffectedArea {
  room: string;
  element: string;
  observation: string;
}

export interface FieldDamageTicket {
  perilCategory: PerilCategory;
  severity: ClaimSeverity;
  affectedAreas: AffectedArea[];
  missingEvidenceNudges: string[];
  estimatedUrgencyHours: number;
  aiProvenance?: AiProvenance;
}

export interface DeskTriageSummary {
  oneLineBrief: string;
  priorityScore: number;
  recommendedPolicyId: string;
  underwriterFlags: string[];
  aiProvenance?: AiProvenance;
}

export interface ClauseCitation {
  section: string;
  clauseTitle: string;
  relevance: string;
  status: 'supports_coverage' | 'requires_verification' | 'limits_or_excludes';
}

export interface RepairScopeItem {
  item: string;
  category: 'Mitigation' | 'Interior' | 'Exterior' | 'Structural' | 'Contents';
  estRangeUsd: string;
}

export interface CloudCoverageMemo {
  policyId: string;
  determination:
    | 'COVERED'
    | 'LIKELY_COVERED_PENDING_INSPECTION'
    | 'INVESTIGATION_REQUIRED'
    | 'EXCLUDED'
    | 'PARTIALLY_COVERED';
  summarySanitized: string;
  clauseCitations: ClauseCitation[];
  repairScopeItems: RepairScopeItem[];
  adjusterNextActions: string[];
  aiProvenance?: AiProvenance;
}

export interface Claim {
  claimId: string;
  workspaceId: string;
  createdByUid: string;
  sourcePlatform: 'ios' | 'web';
  createdAt: string;
  updatedAt: string;
  status: ClaimStatus;
  sanitizedNote: string;
  encryptedPiiVault: EncryptedPiiVault;
  fieldTriage?: FieldDamageTicket;
  deskTriage?: DeskTriageSummary;
  coverageAnalysis?: CloudCoverageMemo;
}

export interface TelemetryEvent {
  id: string;
  timestamp: string;
  platform: 'ios' | 'web';
  stage: 'airlock' | 'desk_triage' | 'policy_synthesis';
  requestedMode: 'ONLY_ON_DEVICE' | 'PREFER_ON_DEVICE' | 'ONLY_IN_CLOUD';
  actualInferenceSource: InferenceSource;
  modelLabel: string;
  latencyMs: number;
  bytesSentToCloud: number;
  piiEntitiesShielded: number;
}
