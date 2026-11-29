/**
 * Pre-dispatch policy router.
 * Enforces non-negotiable architectural invariant:
 * RAW PII MUST NEVER BE TRANSMITTED TO CLOUD ENDPOINTS.
 */

export class PolicyRoutingViolationError extends Error {
  constructor(message: string) {
    super(`[PRIVACY AIRLOCK VIOLATION] ${message}`);
    this.name = 'PolicyRoutingViolationError';
  }
}

/**
 * Validates that an input payload is sanitized and contains zero unencrypted PII
 * before allowing cloud dispatch.
 */
export function assertSafeForCloudDispatch(
  text: string,
  vaultExists: boolean
): void {
  if (!vaultExists) {
    throw new PolicyRoutingViolationError(
      'Cloud escalation blocked: No encrypted PII vault detected. Claims must be airlocked client-side first.'
    );
  }

  // Check for common accidental raw PII leak patterns
  const rawPiiIndicators = [
    /\b\d{3}-\d{2}-\d{4}\b/, // SSN
    /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/, // Unredacted phone
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/, // Unredacted email
  ];

  for (const regex of rawPiiIndicators) {
    if (regex.test(text)) {
      throw new PolicyRoutingViolationError(
        'Cloud escalation blocked: Unredacted PII patterns detected in payload. Fail-closed privacy active.'
      );
    }
  }
}
