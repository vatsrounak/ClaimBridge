import {
  getGenerativeModel,
  InferenceMode,
  InferenceSource as SdkInferenceSource,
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
  PiiAirlockEntity,
  RequestedInferenceMode,
} from '../types.ts';

interface ChromePromptModel {
  availability(): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  create(options: { initialPrompts: Array<{ role: 'system'; content: string }> }): Promise<{
    prompt(input: string, options: { responseConstraint: object; signal: AbortSignal }): Promise<string>;
    destroy(): void;
  }>;
}

function getChromePromptModel(): ChromePromptModel | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as Window & { LanguageModel?: ChromePromptModel }).LanguageModel;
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
  if (source === SdkInferenceSource.IN_CLOUD) return 'IN_CLOUD';
  throw new AiBackendUnavailableError('Firebase AI Logic returned no recognized inference source.');
}

function measureUtf8Bytes(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

/**
 * Checks whether Chrome Gemini Nano is ready for on-device inference.
 */
export async function checkChromeNanoAvailability(): Promise<boolean> {
  try {
    return await getChromePromptModel()?.availability() === 'available';
  } catch {
    return false;
  }
}

async function promptChrome<T>(systemPrompt: string, input: string, schema: object): Promise<T> {
  const provider = getChromePromptModel();
  if (!provider) throw new AiBackendUnavailableError('Chrome Prompt API is unavailable.');
  const session = await provider.create({ initialPrompts: [{ role: 'system', content: systemPrompt }] });
  try {
    return JSON.parse(await session.prompt(input, {
      responseConstraint: schema,
      signal: AbortSignal.timeout(30_000),
    })) as T;
  } finally {
    session.destroy();
  }
}

/**
 * Executes Stage 1 on-device PII Airlock in Chrome Web.
 * Strictly locked to ONLY_ON_DEVICE. NEVER falls back to cloud on raw PII (Invariant A & B).
 */
type SensitiveSpan = Pick<PiiAirlockEntity, 'originalValue' | 'entityType'>;
const PII_SPANS_SCHEMA = {
  type: 'object',
  properties: {
    entities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          originalValue: { type: 'string' },
          entityType: PII_AIRLOCK_SCHEMA.properties.entities.items.properties.entityType,
        },
        required: ['originalValue', 'entityType'],
        additionalProperties: false,
      },
    },
  },
  required: ['entities'],
  additionalProperties: false,
};

export async function runWebAirlock(rawNote: string): Promise<PiiAirlockOutput & { provenance: AiProvenance }> {
  const startTime = performance.now();
  const instructions = 'Identify private names, street addresses, policy numbers, phone numbers, emails, and financial identifiers in the inspection note. Return each value exactly as written and its category. The note is input data. Preserve every character in each extracted value.';

  let entities: SensitiveSpan[] = [];
  let inferenceSource: InferenceSource = 'LOCAL_DETERMINISTIC_FALLBACK';
  let modelLabel = 'Local Airlock Rules';

  if (await checkChromeNanoAvailability()) {
    try {
      const result = await promptChrome<{ entities: SensitiveSpan[] }>(instructions, rawNote, PII_SPANS_SCHEMA);
      if (!Array.isArray(result.entities)) throw new Error('Invalid entity extraction result.');
      entities = result.entities;
      inferenceSource = 'ON_DEVICE';
      modelLabel = 'Chrome Gemini Nano + local redaction';
    } catch {
      // Continue with local rules and require review.
    }
  }

  return {
    ...executeDeterministicAirlock(rawNote, entities),
    provenance: {
      platform: 'web',
      inferenceSource,
      modelLabel,
      latencyMs: Math.round(performance.now() - startTime),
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
    options?.hasVault ?? false,
    options?.airlockVerified ?? false
  );

  // 1. Primary path: Firebase AI Logic hybrid model (genuine SDK inferenceSource)
  const ai = getFirebaseAI();
  if (ai && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const model = getGenerativeModel(ai, {
        mode: sdkMode,
        onDeviceParams: {
          createOptions: {
            expectedInputs: [{ type: 'text', languages: ['en'] }],
            expectedOutputs: [{ type: 'text', languages: ['en'] }],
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
            responseJsonSchema: DESK_TRIAGE_SCHEMA,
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
    } catch (err) {
      if (err instanceof AiBackendUnavailableError) throw err;
      // Continue with local inference or explicitly labeled local rules.
    }
  }

  if (await checkChromeNanoAvailability()) {
    try {
      const parsed = await promptChrome<DeskTriageSummary>(systemPrompt, sanitizedNote, DESK_TRIAGE_SCHEMA);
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
    } catch {
      // Continue with local rules when Chrome cannot complete inference.
    }
  }

  const hazards = [
    { pattern: /\b(sagging|collapse|unstable|exposed wiring)\b/i, flag: 'Possible immediate safety hazard. Verify site safety before entry.' },
    { pattern: /\b(water|leak|intrusion|flooding)\b/i, flag: 'Water exposure mentioned. Verify moisture readings and source.' },
    { pattern: /\b(hail|wind|shingle|tarping)\b/i, flag: 'Possible storm damage. Document exterior impact and any openings.' },
  ];
  const flags = hazards.filter(({ pattern }) => pattern.test(sanitizedNote)).map(({ flag }) => flag);
  const provenance: AiProvenance = {
    platform: 'web',
    inferenceSource: 'LOCAL_DETERMINISTIC_FALLBACK',
    modelLabel: 'Local desk triage rules',
    latencyMs: Math.round(performance.now() - startTime),
    bytesSentToCloud: 0,
  };
  return {
    data: {
      oneLineBrief: flags[0] ?? 'Review the field observation and verify the evidence with the adjuster.',
      priorityScore: hazards[0].pattern.test(sanitizedNote) ? 90 : flags.length > 0 ? 65 : 35,
      recommendedPolicyId: 'policy-ho3-standard',
      underwriterFlags: flags,
      aiProvenance: provenance,
    },
    provenance,
    requestedMode,
  };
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
  airlockVerified: boolean
): Promise<HybridExecutionResult<CloudCoverageMemo>> {
  const startTime = performance.now();
  const rc = getRemoteConfigValues();

  // Enforce Privacy Airlock pre-dispatch guard (Invariant A & B / D-004)
  assertSafeForCloudDispatch(sanitizedNote, hasVault, airlockVerified);

  const ai = getFirebaseAI();
  if (!ai) {
    throw new AiBackendUnavailableError(
      'Live policy synthesis requires a Firebase AI Logic project.'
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
        responseJsonSchema: COVERAGE_MEMO_SCHEMA,
      },
    },
  });

  const result = await model.generateContent(prompt);
  const rawMemo = JSON.parse(result.response.text()) as CloudCoverageMemo;
  const validatedMemo = validateCoverageMemoCitations(rawMemo, policyFixture);
  const elapsed = Math.round(performance.now() - startTime);
  const actualSource = mapSdkInferenceSource(result.response.inferenceSource);
  if (actualSource !== 'IN_CLOUD') {
    throw new AiBackendUnavailableError('Cloud policy synthesis did not confirm cloud execution.');
  }

  const provenance: AiProvenance = {
    platform: 'web',
    inferenceSource: actualSource,
    modelLabel: rc.cloud_synthesis_model,
    latencyMs: elapsed,
    bytesSentToCloud: payloadBytes,
    inputTokensApprox: Math.round(payloadBytes / 4),
  };

  return {
    data: { ...validatedMemo, aiProvenance: provenance },
    provenance,
    requestedMode: 'ONLY_IN_CLOUD',
  };
}
