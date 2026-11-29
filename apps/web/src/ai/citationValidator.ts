import type { ClauseCitation, CloudCoverageMemo } from '../types.ts';

/**
 * Client-side policy fixture citation validator (Test P1).
 * Verifies that every cited clause actually exists in the canonical HO-3 fixture
 * and flags fabricated/hallucinated clauses with `UNVERIFIED_CITATION`.
 */

function normalizeForMatch(input: string): string {
  return input
    .toUpperCase()
    .replace(/[—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts canonical clause identifiers (e.g. "§2.C(8)", "§1.E", "PERIL 4", "SUBSECTION 2.A", "COVERAGE A")
 * from a citation section string.
 */
function extractClauseAnchors(section: string): string[] {
  const normalized = normalizeForMatch(section);
  const anchors: string[] = [];

  // Match §-style references like §2.c(8) or §1.e
  const sectionSymbols = normalized.match(/§\s*\d+(?:\.[A-Z0-9]+)*(?:\([A-Z0-9]+\))?/g);
  if (sectionSymbols) {
    anchors.push(...sectionSymbols.map((s) => s.replace(/\s+/g, '')));
  }

  // Match Subsection X.Y, Peril N, Coverage X, Exclusion 1.x, Condition N
  const namedClauses = normalized.match(
    /\b(?:SUBSECTION\s+\d+\.[A-Z](?:\(\d+\))?|PERIL\s+\d+|EXCLUSION\s+\d+\.[A-Z]|COVERAGE\s+[A-F]|CONDITION\s+\d+|ADDITIONAL\s+(?:PROPERTY\s+)?COVERAGES)\b/g
  );
  if (namedClauses) {
    anchors.push(...namedClauses);
  }

  return Array.from(new Set(anchors));
}

export function validateClauseCitation(
  citation: ClauseCitation,
  canonicalPolicyText: string
): ClauseCitation {
  const normalizedPolicy = normalizeForMatch(canonicalPolicyText);
  const normalizedSection = normalizeForMatch(citation.section);

  // 1. Direct normalized substring match of the full section identifier
  if (normalizedSection.length >= 6 && normalizedPolicy.includes(normalizedSection)) {
    return { ...citation, verificationStatus: 'VERIFIED' };
  }

  // 2. Anchor match: every extracted canonical clause anchor must exist in the policy fixture
  const anchors = extractClauseAnchors(citation.section);
  if (anchors.length > 0 && anchors.every((anchor) => normalizedPolicy.includes(anchor))) {
    return { ...citation, verificationStatus: 'VERIFIED' };
  }

  return { ...citation, verificationStatus: 'UNVERIFIED_CITATION' };
}

export function validateCoverageMemoCitations(
  memo: CloudCoverageMemo,
  canonicalPolicyText: string
): CloudCoverageMemo {
  return {
    ...memo,
    clauseCitations: memo.clauseCitations.map((citation) =>
      validateClauseCitation(citation, canonicalPolicyText)
    ),
  };
}
