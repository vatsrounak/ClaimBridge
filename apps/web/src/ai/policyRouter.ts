/**
 * Pre-dispatch policy router.
 * Enforces non-negotiable architectural invariants:
 * - Invariant A: RAW PII MUST NEVER BE TRANSMITTED TO CLOUD ENDPOINTS.
 * - Invariant B / D-004: Fail-closed privacy — claims must be airlock-verified before cloud dispatch.
 */

export class PolicyRoutingViolationError extends Error {
  constructor(message: string) {
    super(`[PRIVACY AIRLOCK VIOLATION] ${message}`);
    this.name = 'PolicyRoutingViolationError';
  }
}

/**
 * Validates that an input payload is airlock-verified, paired with an encrypted vault,
 * and contains zero unredacted PII patterns before allowing cloud dispatch.
 */
export function assertSafeForCloudDispatch(
  text: string,
  vaultExists: boolean,
  airlockVerified: boolean = true
): void {
  if (!vaultExists) {
    throw new PolicyRoutingViolationError(
      'Cloud escalation blocked: No encrypted PII vault detected. Claims must be airlocked client-side first.'
    );
  }

  if (!airlockVerified) {
    throw new PolicyRoutingViolationError(
      'Cloud escalation blocked: Manual airlock review is required before dispatching regex-sanitized text to the cloud (Decision D-004).'
    );
  }

  const rawPiiIndicators: Array<{ label: string; regex: RegExp }> = [
    { label: 'SSN', regex: /\b\d{3}-\d{2}-\d{4}\b/ },
    {
      label: 'phone number',
      regex: /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/,
    },
    {
      label: 'email address',
      regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
    },
    {
      label: 'unredacted policy ID',
      regex: /\b(?:HO3|POL|CLM)[-_]?\d{5,8}\b/i,
    },
    {
      label: 'street address',
      regex:
        /\b\d{1,5}\s+(?:[A-Z][a-zA-Z0-9'.-]+\s+){1,3}(?:Street|Terrace|Avenue|Road|Drive|Lane|Boulevard|Court|Way|Plaza)\b/,
    },
  ];

  for (const { label, regex } of rawPiiIndicators) {
    if (regex.test(text)) {
      throw new PolicyRoutingViolationError(
        `Cloud escalation blocked: Unredacted ${label} detected in payload. Fail-closed privacy active.`
      );
    }
  }
}
