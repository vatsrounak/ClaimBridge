import {
  getGenerativeModel,
  InferenceMode,
  InferenceSource as SdkInferenceSource,
  type SchemaRequest,
} from 'firebase/ai';
import { getFirebaseAI } from '../firebase/init.ts';
import { getRemoteConfigValues } from '../firebase/remoteConfig.ts';
import { assertSafeForCloudDispatch } from './policyRouter.ts';
import { executeDeterministicAirlock } from './deterministicAirlock.ts';
import { validateCoverageMemoCitations } from './citationValidator.ts';
import {
  PII_AIRLOCK_SCHEMA,
  DESK_TRIAGE_SCHEMA,
  COVERAGE_MEMO_SCHEMA,
} from './schemas.ts';
import type {
  AiProvenance,
  DeskTriageSummary,
  CloudCoverageMemo,
  InferenceSource,
  PiiAirlockOutput,
  RequestedInferenceMode,
} from '../types.ts';

// Chrome Prompt API type definitions (direct check for UI capability indicator)
declare global {
  interface Window {
    ai?: {
      languageModel?: {
        capabilities: () => Promise<{ available: 'readily' | 'after-download' | 'no' }>;
        create: (options?: {
          systemPrompt?: string;
          initialPrompts?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
        }) => Promise<{
          prompt: (input: string, options?: { responseConstraint?: object }) => Promise<string>;
          destroy: () => void;
        }>;
      };
    };
  }
}

export class AiBackendUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiBackendUnavailableError';
  }
}

export interface HybridExecutionResult<T> {
  data: T;
  provenance: AiProvenance;
  requestedMode: RequestedInferenceMode;
}

function mapSdkInferenceSource(source?: string): InferenceSource {
  if (source === SdkInferenceSource.ON_DEVICE) {
    return 'ON_DEVICE';
  }
  return 'IN_CLOUD';
}

function measureUtf8Bytes(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

/**
 * Checks whether Chrome Gemini Nano is ready for on-device inference.
 */
export async function checkChromeNanoAvailability(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.ai?.languageModel) {
    return false;
  }
  try {
    const caps = await window.ai.languageModel.capabilities();
    return caps.available === 'readily';
  } catch {
    return false;
  }
}

/**
 * Executes Stage 1 on-device PII Airlock in Chrome Web.
 * Strictly locked to ONLY_ON_DEVICE. NEVER falls back to cloud on raw PII (Invariant A & B).
 */
export async function runWebAirlock(rawNote: string): Promise<{
  redactedText: string;
  entities: PiiAirlockOutput['entities'];
  piiMap: Record<string, string>;
  provenance: AiProvenance;
  requiresManualReview: boolean;
  confidenceScore: number;
}> {
  const startTime = performance.now();
  const systemPrompt =
    'You are a strict privacy airlock. Identify homeowner PII (names, street addresses, policy numbers, phone numbers, emails, SSNs) and replace them with deterministic tokens like [POLICYHOLDER_1], [ADDRESS_1], [POLICY_ID_1]. Return valid JSON matching the schema.';

  // 1. Prefer Firebase AI Logic ONLY_ON_DEVICE when Firebase AI is initialized
  const ai = getFirebaseAI();
  if (ai) {
    try {
      const model = getGenerativeModel(ai, {
        mode: InferenceMode.ONLY_ON_DEVICE,
        onDeviceParams: {
          createOptions: {
            initialPrompts: [{ role: 'system', content: [{ type: 'text', value: systemPrompt }] }],
          },
          promptOptions: {
            responseConstraint: PII_AIRLOCK_SCHEMA,
          },
        },
      });

      const result = await model.generateContent(rawNote);
      const parsed = JSON.parse(result.response.text()) as PiiAirlockOutput;
      const elapsed = Math.round(performance.now() - startTime);
      const source = mapSdkInferenceSource(result.response.inferenceSource);

      return {
        redactedText: parsed.redactedText,
        entities: parsed.entities || [],
        piiMap: parsed.piiMap || {},
        requiresManualReview: Boolean(parsed.requiresManualReview),
        confidenceScore: typeof parsed.confidenceScore === 'number' ? parsed.confidenceScore : 0.9,
        provenance: {
          platform: 'web',
          inferenceSource: source,
          modelLabel: 'Firebase AI Logic (Chrome Gemini Nano)',
          latencyMs: elapsed,
          bytesSentToCloud: 0,
        },
      };
    } catch {
      // Fall through to direct Chrome Prompt API or fail-closed local deterministic fallback
    }
  }

  // 2. Direct Chrome Prompt API (strictly on-device, 0 B cloud) when Firebase is unconfigured
  const isNanoAvailable = await checkChromeNanoAvailability();
  if (isNanoAvailable && window.ai?.languageModel) {
    try {
      const session = await window.ai.languageModel.create({ systemPrompt });
      const responseText = await session.prompt(rawNote, {
        responseConstraint: PII_AIRLOCK_SCHEMA,
      });
      session.destroy();

      const parsed = JSON.parse(responseText) as PiiAirlockOutput;
      const elapsed = Math.round(performance.now() - startTime);
      return {
        redactedText: parsed.redactedText,
        entities: parsed.entities || [],
        piiMap: parsed.piiMap || {},
        requiresManualReview: Boolean(parsed.requiresManualReview),
        confidenceScore: typeof parsed.confidenceScore === 'number' ? parsed.confidenceScore : 0.9,
        provenance: {
          platform: 'web',
          inferenceSource: 'ON_DEVICE',
          modelLabel: 'Chrome Gemini Nano (Prompt API)',
          latencyMs: elapsed,
          bytesSentToCloud: 0,
        },
      };
    } catch {
      // Fall through to deterministic local sanitizer (fail-closed)
    }
  }

  // 3. Deterministic local pattern-based sanitizer (NEVER sends to Cloud; requires manual review)
  const result = executeDeterministicAirlock(rawNote);
  const elapsed = Math.round(performance.now() - startTime);

  return {
    redactedText: result.redactedText,
    entities: result.entities,
    piiMap: result.piiMap,
    requiresManualReview: true,
    confidenceScore: result.confidenceScore,
    provenance: {
      platform: 'web',
      inferenceSource: 'LOCAL_DETERMINISTIC_FALLBACK',
      modelLabel: 'Local Deterministic Airlock (Manual Review Required)',
      latencyMs: elapsed,
      bytesSentToCloud: 0,
    },
  };
}

/**
 * Executes Stage 2 Desk Triage across sanitized claims.
 * Uses Firebase AI Logic hybrid mode (`PREFER_ON_DEVICE` or `PREFER_IN_CLOUD` via Remote Config).
 * Never fabricates cloud responses or telemetry when backend credentials are absent.
 */
export async function runDeskTriage(
  sanitizedNote: string,
  options?: {
    forceCloudFallback?: boolean;
    hasVault?: boolean;
    airlockVerified?: boolean;
  }
): Promise<HybridExecutionResult<DeskTriageSummary>> {
  const startTime = performance.now();
  const rc = getRemoteConfigValues();
  const systemPrompt =
    'You are an insurance claims desk triage assistant. Analyze the sanitized property damage note and output valid JSON matching the schema. Never invent PII.';

  const usePreferInCloud =
    options?.forceCloudFallback || rc.routing_field_triage_mode === 'prefer_in_cloud';
  const requestedMode: RequestedInferenceMode = usePreferInCloud
    ? 'PREFER_IN_CLOUD'
    : 'PREFER_ON_DEVICE';
  const sdkMode = usePreferInCloud
    ? InferenceMode.PREFER_IN_CLOUD
    : InferenceMode.PREFER_ON_DEVICE;

  // Enforce pre-dispatch airlock guard whenever cloud escalation is possible
  assertSafeForCloudDispatch(
    sanitizedNote,
    options?.hasVault ?? true,
    options?.airlockVerified ?? true
  );

  // 1. Primary path: Firebase AI Logic hybrid model (genuine SDK inferenceSource)
  const ai = getFirebaseAI();
  if (ai) {
    const model = getGenerativeModel(ai, {
      mode: sdkMode,
      onDeviceParams: {
        createOptions: {
          initialPrompts: [{ role: 'system', content: [{ type: 'text', value: systemPrompt }] }],
        },
        promptOptions: {
          responseConstraint: DESK_TRIAGE_SCHEMA,
        },
      },
      inCloudParams: {
        model: rc.cloud_fallback_model,
        systemInstruction: systemPrompt,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: DESK_TRIAGE_SCHEMA as unknown as SchemaRequest,
        },
      },
    });

    const result = await model.generateContent(sanitizedNote);
    const parsed = JSON.parse(result.response.text()) as DeskTriageSummary;
    const elapsed = Math.round(performance.now() - startTime);
    const actualSource = mapSdkInferenceSource(result.response.inferenceSource);
    const payloadBytes =
      actualSource === 'ON_DEVICE' ? 0 : measureUtf8Bytes(sanitizedNote);

    const provenance: AiProvenance = {
      platform: 'web',
      inferenceSource: actualSource,
      modelLabel:
        actualSource === 'ON_DEVICE'
          ? 'Firebase AI Logic (Chrome Gemini Nano)'
          : rc.cloud_fallback_model,
      latencyMs: elapsed,
      bytesSentToCloud: payloadBytes,
      inputTokensApprox: Math.round(payloadBytes / 4),
    };

    return {
      data: { ...parsed, aiProvenance: provenance },
      provenance,
      requestedMode,
    };
  }

  // 2. Direct Chrome Prompt API when Firebase is unconfigured and local mode is requested
  if (!usePreferInCloud && (await checkChromeNanoAvailability()) && window.ai?.languageModel) {
    const session = await window.ai.languageModel.create({ systemPrompt });
    const responseText = await session.prompt(sanitizedNote, {
      responseConstraint: DESK_TRIAGE_SCHEMA,
    });
    session.destroy();

    const parsed = JSON.parse(responseText) as DeskTriageSummary;
    const elapsed = Math.round(performance.now() - startTime);
    const provenance: AiProvenance = {
      platform: 'web',
      inferenceSource: 'ON_DEVICE',
      modelLabel: 'Chrome Gemini Nano (Prompt API)',
      latencyMs: elapsed,
      bytesSentToCloud: 0,
    };

    return {
      data: { ...parsed, aiProvenance: provenance },
      provenance,
      requestedMode,
    };
  }

  // Fail cleanly rather than fabricating cloud inference or fake latency
  throw new AiBackendUnavailableError(
    'Live desk triage unavailable: Chrome Gemini Nano is not active in this browser and Firebase AI Logic credentials (VITE_FIREBASE_*) are not configured.'
  );
}

/**
 * Executes Stage 3 Deep Policy Synthesis.
 * Strictly ONLY_IN_CLOUD via Firebase AI Logic.
 * Enforces pre-dispatch Privacy Airlock guard and validates returned citations against the HO-3 fixture (Test P1).
 */
export async function runDeepPolicySynthesis(
  sanitizedNote: string,
  hasVault: boolean,
  policyFixture: string,
  airlockVerified: boolean = true
): Promise<HybridExecutionResult<CloudCoverageMemo>> {
  const startTime = performance.now();
  const rc = getRemoteConfigValues();

  // Enforce Privacy Airlock pre-dispatch guard (Invariant A & B / D-004)
  assertSafeForCloudDispatch(sanitizedNote, hasVault, airlockVerified);

  const ai = getFirebaseAI();
  if (!ai) {
    throw new AiBackendUnavailableError(
      'Cloud Policy Synthesis requires configured Firebase AI Logic credentials (VITE_FIREBASE_*). No synthetic/mock cloud response was generated.'
    );
  }

  const systemInstruction =
    'You are a senior property claims coverage examiner. Cross-examine the sanitized field observation note strictly against the provided HO-3 policy contract. Cite ONLY exact clause sections that exist verbatim in the contract. Return valid JSON matching the schema with zero plaintext PII.';

  const prompt = `POLICY CONTRACT:\n${policyFixture}\n\nSANITIZED CLAIM OBSERVATION:\n${sanitizedNote}`;
  const payloadBytes = measureUtf8Bytes(prompt);

  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model: rc.cloud_synthesis_model,
      systemInstruction,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: COVERAGE_MEMO_SCHEMA as unknown as SchemaRequest,
      },
    },
  });

  const result = await model.generateContent(prompt);
  const rawMemo = JSON.parse(result.response.text()) as CloudCoverageMemo;
  const validatedMemo = validateCoverageMemoCitations(rawMemo, policyFixture);
  const elapsed = Math.round(performance.now() - startTime);
  const actualSource = mapSdkInferenceSource(result.response.inferenceSource);

  const provenance: AiProvenance = {
    platform: 'web',
    inferenceSource: actualSource,
    modelLabel: rc.cloud_synthesis_model,
    latencyMs: elapsed,
    bytesSentToCloud: actualSource === 'ON_DEVICE' ? 0 : payloadBytes,
    inputTokensApprox: Math.round(payloadBytes / 4),
  };

  return {
    data: { ...validatedMemo, aiProvenance: provenance },
    provenance,
    requestedMode: 'ONLY_IN_CLOUD',
  };
}
