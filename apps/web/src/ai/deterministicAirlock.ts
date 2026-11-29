/**
 * Deterministic local pattern-based PII airlock fallback.
 * Strictly local-only. Flags requiresManualReview = true because regex alone
 * cannot mathematically guarantee zero PII leakage.
 */

export interface AirlockResult {
  redactedText: string;
  piiMap: Record<string, string>;
  entityCount: number;
  requiresManualReview: boolean;
  confidenceScore: number;
}

export function executeDeterministicAirlock(rawText: string): AirlockResult {
  const piiMap: Record<string, string> = {};
  let redacted = rawText;
  let counter = 1;

  // 1. Phone numbers (e.g. 555-019-4821 or (555) 019-4821)
  const phoneRegex = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;
  redacted = redacted.replace(phoneRegex, (match) => {
    const token = `[PHONE_${counter++}]`;
    piiMap[token] = match;
    return token;
  });

  // 2. Email addresses
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  redacted = redacted.replace(emailRegex, (match) => {
    const token = `[EMAIL_${counter++}]`;
    piiMap[token] = match;
    return token;
  });

  // 3. Policy IDs (e.g. HO3-889124, POL-123456)
  const policyRegex = /\b(?:HO3|POL|CLM)[-_]?\d{5,8}\b/gi;
  redacted = redacted.replace(policyRegex, (match) => {
    const token = `[POLICY_ID_${counter++}]`;
    piiMap[token] = match;
    return token;
  });

  // 4. Street Addresses (numbers followed by Street, Terrace, Road, Avenue, etc.)
  const addressRegex = /\b\d{1,5}\s+[A-Z][a-zA-Z]+\s+(?:Street|Terrace|Avenue|Road|Drive|Lane|Boulevard|Court|Way|Plaza)\b/gi;
  redacted = redacted.replace(addressRegex, (match) => {
    const token = `[ADDRESS_${counter++}]`;
    piiMap[token] = match;
    return token;
  });

  // 5. Contextual Names (e.g. "Homeowner Sarah Jenkins", "policyholder Marcus Vance", "for insured Elena Rostova")
  const nameRegex = /\b(?:homeowner|policyholder|insured)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/gi;
  redacted = redacted.replace(nameRegex, (_fullMatch, nameMatch) => {
    const token = `[POLICYHOLDER_${counter++}]`;
    piiMap[token] = nameMatch;
    return `policyholder ${token}`;
  });

  const entityCount = Object.keys(piiMap).length;

  return {
    redactedText: redacted,
    piiMap,
    entityCount,
    // Regex alone is non-exhaustive; always flag for reviewer verification
    requiresManualReview: true,
    confidenceScore: entityCount > 0 ? 0.75 : 0.5,
  };
}
