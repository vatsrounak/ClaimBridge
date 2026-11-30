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
  return {
    ...citation,
    verificationStatus: findPolicyExcerpt(citation.section, canonicalPolicyText)
      ? 'VERIFIED' : 'UNVERIFIED_CITATION',
  };
}

export function findPolicyExcerpt(section: string, policy: string): { heading: string; text: string } | null {
  const lines = policy.split('\n');
  const bodyStart = lines.lastIndexOf('PART 1: AGREEMENT & CORE DEFINITIONS');
  const normalizedSection = normalizeForMatch(section);
  const anchors = extractClauseAnchors(section);
  const headings = /^(?:SECTION I\s*-\s*(?:PERIL[S]?\b|EXCLUSIONS?\b)|SUBSECTION\s+\d|COVERAGE\s+[A-F]\b|ADDITIONAL (?:PROPERTY )?COVERAGES\b|CONDITION\s+\d)/i;
  const matchingHeadings = lines.flatMap((line, index) => {
    const heading = line.trim();
    if (index <= bodyStart || !headings.test(heading)) return [];
    const reference = normalizeForMatch(heading);
    const headingAnchors = extractClauseAnchors(heading);
    const matches = anchors.length > 0
      ? anchors.every((anchor) => headingAnchors.includes(anchor))
      : normalizedSection.length >= 6 && reference === normalizedSection;
    return matches ? [{ heading, index }] : [];
  });
  if (matchingHeadings.length !== 1) return null;
  const [{ heading, index }] = matchingHeadings;
  const excerpt: string[] = [];
  for (const line of lines.slice(index + 1)) {
    const text = line.trim();
    if (!text || headings.test(text) || text.startsWith('====')) break;
    excerpt.push(text);
  }
  return excerpt.length ? { heading, text: excerpt.join(' ') } : null;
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
