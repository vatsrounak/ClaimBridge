import type { PiiAirlockEntity, PiiAirlockOutput, PiiEntityType } from '../types.ts';

/**
 * Deterministic local pattern-based PII airlock fallback.
 * Strictly local-only. Always flags requiresManualReview = true because regex alone
 * cannot mathematically guarantee zero PII leakage (Decision D-004 / Invariant B).
 */

export interface AirlockResult extends PiiAirlockOutput {
  entityCount: number;
}

export function executeDeterministicAirlock(
  rawText: string,
  additionalEntities: Array<Pick<PiiAirlockEntity, 'originalValue' | 'entityType'>> = []
): AirlockResult {
  const piiMap: Record<string, string> = {};
  const entities: PiiAirlockEntity[] = [];
  let redacted = rawText;

  const counters: Record<PiiEntityType, number> = {
    POLICYHOLDER: 0,
    ADDRESS: 0,
    POLICY_ID: 0,
    PHONE: 0,
    EMAIL: 0,
    FINANCIAL: 0,
    OTHER: 0,
  };

  const registerEntity = (originalValue: string, entityType: PiiEntityType): string => {
    const existing = entities.find(
      (e) => e.originalValue === originalValue && e.entityType === entityType
    );
    if (existing) return existing.token;
    counters[entityType] += 1;
    const token = `[${entityType}_${counters[entityType]}]`;
    piiMap[token] = originalValue;
    entities.push({ originalValue, token, entityType });
    return token;
  };

  // 1. SSN / Financial IDs (e.g. 123-45-6789)
  const ssnRegex = /\b\d{3}-\d{2}-\d{4}\b/g;
  redacted = redacted.replace(ssnRegex, (match) => registerEntity(match, 'FINANCIAL'));

  // 2. Phone numbers (e.g. 555-019-4821 or (303) 555-0199)
  const phoneRegex = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g;
  redacted = redacted.replace(phoneRegex, (match) => registerEntity(match, 'PHONE'));

  // 3. Email addresses
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  redacted = redacted.replace(emailRegex, (match) => registerEntity(match, 'EMAIL'));

  // 4. Policy IDs (e.g. HO3-889124, POL-123456, CLM-999999)
  const policyRegex = /\b(?:HO3|POL|CLM)[-_]?\d{5,8}\b/gi;
  redacted = redacted.replace(policyRegex, (match) => registerEntity(match, 'POLICY_ID'));

  // 5. Street Addresses including optional ", City ST ZIP" suffix
  const addressRegex =
    /\b\d{1,5}\s+(?:[A-Z][a-zA-Z0-9'.-]+\s+){1,3}(?:Street|St\.?|Terrace|Ter\.?|Avenue|Ave\.?|Road|Rd\.?|Drive|Dr\.?|Lane|Ln\.?|Boulevard|Blvd\.?|Court|Ct\.?|Way|Plaza|Circle|Cir\.?)(?:,\s*[A-Z][a-zA-Z.\s]+,?\s+[A-Z]{2}\s+\d{5}(?:-\d{4})?)?/g;
  redacted = redacted.replace(addressRegex, (match) => registerEntity(match, 'ADDRESS'));

  // 6. Contextual Person Names (case-sensitive First Last after role/preposition trigger)
  // Matches phrases like "homeowner John Doe", "residence of Sarah Jenkins", "inspection for Robert Chen"
  const contextualNameRegex =
    /\b((?:[Hh]omeowner|[Pp]olicyholder|[Ii]nsured|[Cc]laimant|[Rr]esidence of|[Pp]roperty of|[Ii]nspection for|[Cc]ontact)\s+)([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/g;
  redacted = redacted.replace(
    contextualNameRegex,
    (_fullMatch, prefix: string, nameMatch: string) => {
      const token = registerEntity(nameMatch, 'POLICYHOLDER');
      return `${prefix}${token}`;
    }
  );

  for (const { originalValue, entityType } of additionalEntities) {
    if (typeof originalValue !== 'string' || originalValue.trim().length < 2 ||
        !Object.hasOwn(counters, entityType) || /[\[\]]/.test(originalValue)) continue;
    const escaped = originalValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exactSpan = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'gu');
    redacted = redacted.split(/(\[[A-Z_]+_\d+\])/).map((part, index) =>
      index % 2 === 1 ? part : part.replace(exactSpan, (value) => registerEntity(value, entityType))
    ).join('');
  }

  const entityCount = Object.keys(piiMap).length;

  return {
    redactedText: redacted,
    entities,
    piiMap,
    entityCount,
    // Regex alone is non-exhaustive; ALWAYS require human confirmation before cloud dispatch (D-004)
    requiresManualReview: true,
    confidenceScore: entityCount > 0 ? 0.75 : 0.4,
  };
}
