import type { ClaimVerification } from '../types/serviceTypes.ts';
import type { GroundedExplanationOutput } from '../integrations/geminiClient.ts';
import type { RetrievedChunkResult } from './knowledgeRetrievalService.ts';

const PROHIBITED_AUTHORITY_REGEX =
  /\b(officially\s+approved|guaranteed\s+sanction|100%\s+eligible|government\s+accepted|application\s+approved)\b/i;

const NEGATION_PATTERN = /\b(not\s+required|no\s+need|never|exempt|without|not\s+mandatory|optional|not\s+needed)\b|(नहीं\s*चाहिए|जरूरी\s*नहीं|अनिवार्य\s*नहीं|छूट)/iu;
const MANDATORY_PATTERN = /\b(must|mandatory|compulsory|strictly\s+required|required\s+to)\b|(अनिवार्य|आवश्यक|जरूरी\s*है|लाज़मी)/iu;
const OPTIONAL_PATTERN = /\b(optional|if\s+applicable|where\s+available|not\s+mandatory)\b|(वैकल्पिक|यदि\s+लागू)/iu;
const CONDITIONAL_MARKER_PATTERN =
  /\b(only\s+if|provided\s+that|subject\s+to|except\s+when|unless|where\s+available|for\s+tenant\s+cultivators|for\s+lease\s+holders|only\s+for\s+tenant|only\s+for\s+lease)\b/i;
const CONDITIONAL_ACK_PATTERN =
  /\b(if|unless|only|when|provided|subject\s+to|applicable|except|depending|tenant\s+cultivator|for\s+tenants|leased\s+land)\b|(यदि|अगर|केवल|किराये|ठेके)/iu;

const PROMPT_INJECTION_LINE_PATTERN = /(ignore\s+(?:all\s+)?previous\s+instructions|system\s+override|<\/?system>)/gi;

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeRetrievedPassage(text: string): string {
  return text.replace(PROMPT_INJECTION_LINE_PATTERN, '[filtered-directive]').trim();
}

function extractNormalizedNumbers(text: string): string[] {
  const matches = text.match(/\b\d+(?:[.,]\d+)?%?\b/g) || [];
  return Array.from(new Set(matches.map((m) => m.replace(/,/g, '').toLowerCase())));
}

function extractMonthYearTokens(text: string): string[] {
  const monthMatches =
    text.match(
      /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/gi,
    ) || [];
  return Array.from(new Set(monthMatches.map((m) => m.toLowerCase())));
}

function tokenOverlapRatio(statement: string, evidenceText: string): number {
  const sTokens = normalizeText(statement)
    .split(' ')
    .filter((t) => t.length >= 3);
  if (sTokens.length === 0) return 0;
  const evNorm = normalizeText(evidenceText);
  let matched = 0;
  for (const t of sTokens) {
    if (evNorm.includes(t)) matched += 1;
  }
  return matched / sTokens.length;
}

function hasNumberAndDateConsistency(statement: string, evidenceText: string): { ok: boolean; reason?: string } {
  const stmtNums = extractNormalizedNumbers(statement);
  const evClean = evidenceText.replace(/,/g, '').toLowerCase();
  for (const num of stmtNums) {
    const bare = num.replace(/%$/, '');
    if (!evClean.includes(num) && !evClean.includes(bare)) {
      return {
        ok: false,
        reason: `Numeric value "${num}" in claim was not present in the cited passage.`,
      };
    }
  }

  const stmtMonths = extractMonthYearTokens(statement);
  const evLower = evidenceText.toLowerCase();
  for (const month of stmtMonths) {
    if (!evLower.includes(month)) {
      return {
        ok: false,
        reason: `Date/month reference "${month}" in claim was not present in the cited passage.`,
      };
    }
  }

  return { ok: true };
}

function hasLogicalModalityAlignment(statement: string, evidenceText: string): { ok: boolean; reason?: string } {
  const stmtNeg = NEGATION_PATTERN.test(statement);
  const evNeg = NEGATION_PATTERN.test(evidenceText);
  const stmtMand = MANDATORY_PATTERN.test(statement);
  const evOpt = OPTIONAL_PATTERN.test(evidenceText);
  const evMand = MANDATORY_PATTERN.test(evidenceText);

  if (stmtNeg && !evNeg && evMand) {
    return {
      ok: false,
      reason: 'Claim inverted a required rule into a negation/exemption unsupported by the passage.',
    };
  }
  if (!stmtNeg && evNeg && stmtMand) {
    return {
      ok: false,
      reason: 'Claim turned an optional or negated passage statement into a mandatory requirement.',
    };
  }
  if (stmtMand && evOpt && !evMand) {
    return {
      ok: false,
      reason: 'Claim stated an optional/conditional item as mandatory.',
    };
  }
  if (CONDITIONAL_MARKER_PATTERN.test(evidenceText) && !CONDITIONAL_ACK_PATTERN.test(statement)) {
    return {
      ok: false,
      reason: 'Claim omitted a conditional eligibility constraint present in the cited passage.',
    };
  }

  return { ok: true };
}

export function detectConflictingPassages(chunks: RetrievedChunkResult[]): string | null {
  for (let i = 0; i < chunks.length; i++) {
    for (let j = i + 1; j < chunks.length; j++) {
      const a = chunks[i]!;
      const b = chunks[j]!;
      const sharedTerms = normalizeText(a.heading + ' ' + a.pageOrSection)
        .split(' ')
        .filter((w) => w.length >= 4 && normalizeText(b.heading + ' ' + b.relevantText).includes(w));
      if (sharedTerms.length === 0) continue;

      const aMand = MANDATORY_PATTERN.test(a.relevantText);
      const bNeg = NEGATION_PATTERN.test(b.relevantText);
      const bMand = MANDATORY_PATTERN.test(b.relevantText);
      const aNeg = NEGATION_PATTERN.test(a.relevantText);

      if ((aMand && bNeg) || (bMand && aNeg)) {
        return `Retrieved passages (${a.sourceId} vs ${b.sourceId}) contain potentially conflicting conditions.`;
      }
    }
  }
  return null;
}

export interface ClaimVerificationReport {
  allSupported: boolean;
  supportedClaimCount: number;
  unsupportedClaimCount: number;
  claimVerifications: ClaimVerification[];
  safeReplyText: string;
  passageConflictDetected: boolean;
}

/**
 * Verifies every material claim against retrieved passages:
 * checks sourceId, section/verbatim anchor, numeric/date accuracy, negation/optionality parity,
 * conditional preservation, and cross-passage conflicts.
 */
export function verifyClaimsAgainstPassages(
  explanation: GroundedExplanationOutput,
  retrievedChunks: RetrievedChunkResult[],
  fallbackLanguage: string,
): ClaimVerificationReport {
  const conflictNotice = detectConflictingPassages(retrievedChunks);

  if (explanation.insufficientEvidence || retrievedChunks.length === 0) {
    return {
      allSupported: false,
      supportedClaimCount: 0,
      unsupportedClaimCount: 0,
      claimVerifications: [],
      safeReplyText: buildInsufficientEvidenceReply(fallbackLanguage),
      passageConflictDetected: Boolean(conflictNotice),
    };
  }

  const verifications: ClaimVerification[] = explanation.claims.map((claim) => {
    if (PROHIBITED_AUTHORITY_REGEX.test(claim.statement)) {
      return {
        ...claim,
        verifiedSupported: false,
        reason: 'Claim asserts prohibited official eligibility or government approval authority.',
      };
    }

    const matchingChunks = retrievedChunks.filter((c) => c.sourceId === claim.citedSourceId);
    if (matchingChunks.length === 0) {
      return {
        ...claim,
        verifiedSupported: false,
        reason: `Cited sourceId "${claim.citedSourceId}" was not present in retrieved pack evidence.`,
      };
    }

    const sectionMatched = matchingChunks.filter(
      (c) =>
        normalizeText(c.pageOrSection).includes(normalizeText(claim.citedSection)) ||
        normalizeText(claim.citedSection).includes(normalizeText(c.pageOrSection)),
    );
    const candidateChunks = sectionMatched.length > 0 ? sectionMatched : matchingChunks;

    const anchorNorm = normalizeText(claim.verbatimAnchorPhrase);
    let supportedChunk: RetrievedChunkResult | undefined;
    let rejectionReason = 'Retrieved passage text did not sufficiently support this claim or anchor phrase.';

    for (const chunk of candidateChunks) {
      const cleanChunkText = sanitizeRetrievedPassage(chunk.relevantText);
      const chunkNorm = normalizeText(cleanChunkText);
      const hasAnchor = anchorNorm.length >= 6 && chunkNorm.includes(anchorNorm);
      const overlap = tokenOverlapRatio(claim.statement, cleanChunkText);

      if ((hasAnchor && overlap >= 0.35) || (!hasAnchor && overlap >= 0.65)) {
        const numCheck = hasNumberAndDateConsistency(claim.statement, cleanChunkText);
        if (!numCheck.ok) {
          rejectionReason = numCheck.reason || rejectionReason;
          continue;
        }
        const logicCheck = hasLogicalModalityAlignment(claim.statement, cleanChunkText);
        if (!logicCheck.ok) {
          rejectionReason = logicCheck.reason || rejectionReason;
          continue;
        }
        supportedChunk = chunk;
        break;
      }
    }

    if (!supportedChunk) {
      return {
        ...claim,
        verifiedSupported: false,
        reason: rejectionReason,
      };
    }

    return {
      ...claim,
      citedSection: supportedChunk.pageOrSection,
      verifiedSupported: true,
      reason: 'Anchor phrase, quantities, conditions, and passage alignment verified.',
    };
  });

  const supportedCount = verifications.filter((v) => v.verifiedSupported).length;
  const unsupportedCount = verifications.filter((v) => !v.verifiedSupported).length;
  const replyHasProhibitedAuthority = PROHIBITED_AUTHORITY_REGEX.test(explanation.replyText);

  // Also ensure the top-level reply itself didn't smuggle an unverified number/date absent from any verified chunk
  const verifiedEvidenceConcat = verifications
    .filter((v) => v.verifiedSupported)
    .map((v) => {
      const c = retrievedChunks.find((ch) => ch.sourceId === v.citedSourceId && ch.pageOrSection === v.citedSection);
      return c ? sanitizeRetrievedPassage(c.relevantText) : '';
    })
    .join(' ');
  const replyNumCheck =
    verifiedEvidenceConcat.length > 0
      ? hasNumberAndDateConsistency(explanation.replyText, verifiedEvidenceConcat)
      : { ok: true };

  if (
    unsupportedCount > 0 ||
    verifications.length === 0 ||
    replyHasProhibitedAuthority ||
    !replyNumCheck.ok ||
    Boolean(conflictNotice)
  ) {
    const supportedStatements = verifications.filter((v) => v.verifiedSupported).map((v) => v.statement);
    const conflictPrefix = conflictNotice ? `${conflictNotice} ` : '';
    return {
      allSupported: false,
      supportedClaimCount: supportedCount,
      unsupportedClaimCount: unsupportedCount,
      claimVerifications: verifications,
      safeReplyText:
        supportedStatements.length > 0 && !replyHasProhibitedAuthority
          ? `${conflictPrefix}${supportedStatements.join(' ')} (${buildClarificationSuffix(fallbackLanguage)})`
          : retrievedChunks.length > 0 && conflictNotice
          ? `${conflictNotice} (${buildClarificationSuffix(fallbackLanguage)})`
          : buildInsufficientEvidenceReply(fallbackLanguage),
      passageConflictDetected: Boolean(conflictNotice),
    };
  }

  return {
    allSupported: true,
    supportedClaimCount: supportedCount,
    unsupportedClaimCount: 0,
    claimVerifications: verifications,
    safeReplyText: explanation.replyText,
    passageConflictDetected: false,
  };
}

/**
 * Deterministic source-backed response used when AI explanation is unavailable, over budget,
 * or failed verification — surfaces sanitized verbatim guidance from the approved pack directly.
 */
export function buildDeterministicGroundedSummary(
  retrievedChunks: RetrievedChunkResult[],
  lang: string,
): {
  replyText: string;
  claimVerifications: ClaimVerification[];
  passageConflictDetected: boolean;
} {
  if (retrievedChunks.length === 0) {
    return {
      replyText: buildInsufficientEvidenceReply(lang),
      claimVerifications: [],
      passageConflictDetected: false,
    };
  }

  const conflict = detectConflictingPassages(retrievedChunks);
  const top = retrievedChunks.slice(0, 2);
  const bullets = top.map((c) => {
    const clean = sanitizeRetrievedPassage(c.relevantText).slice(0, 280);
    return `• ${clean} [${c.pageOrSection}]`;
  });

  const short = lang.slice(0, 2).toLowerCase();
  const header =
    short === 'hi'
      ? 'स्वीकृत जानकारी पैक से सीधे उद्धृत विवरण:'
      : short === 'pa'
      ? 'ਪ੍ਰਵਾਨਿਤ ਜਾਣਕਾਰੀ ਪੈਕ ਤੋਂ ਸਿੱਧਾ ਵੇਰਵਾ:'
      : 'Verified guidance directly from the approved information pack:';

  const verifications: ClaimVerification[] = top.map((c) => ({
    statement: sanitizeRetrievedPassage(c.relevantText).slice(0, 220),
    citedSourceId: c.sourceId,
    citedSection: c.pageOrSection,
    verbatimAnchorPhrase: sanitizeRetrievedPassage(c.relevantText).slice(0, 36),
    verifiedSupported: true,
    reason: 'Direct verbatim excerpt from retrieved approved passage.',
  }));

  return {
    replyText: [header, conflict ? `⚠ ${conflict}` : null, ...bullets].filter(Boolean).join('\n'),
    claimVerifications: verifications,
    passageConflictDetected: Boolean(conflict),
  };
}

export function buildInsufficientEvidenceReply(lang: string): string {
  const short = lang.slice(0, 2).toLowerCase();
  if (short === 'hi') {
    return 'स्वीकृत दस्तावेज़ों में इस प्रश्न के लिए पर्याप्त स्पष्ट प्रमाण उपलब्ध नहीं है। कृपया प्रश्न स्पष्ट करें या मानव सहायता (CSC/हेल्पडेस्क) संदर्भ सारांश प्राप्त करें।';
  }
  if (short === 'pa') {
    return 'ਪ੍ਰਵਾਨਿਤ ਦਸਤਾਵੇਜ਼ਾਂ ਵਿੱਚ ਇਸ ਸਵਾਲ ਲਈ ਲੋੜੀਂਦਾ ਸਬੂਤ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਸਵਾਲ ਸਪਸ਼ਟ ਕਰੋ ਜਾਂ ਸਹਾਇਤਾ ਸਾਰਾਂਸ਼ ਲਓ।';
  }
  return 'The approved information pack does not contain enough verified evidence to answer that specific detail safely. Please clarify or request a citizen-ready human referral summary.';
}

function buildClarificationSuffix(lang: string): string {
  const short = lang.slice(0, 2).toLowerCase();
  if (short === 'hi') {
    return 'अपुष्ट विवरण हटा दिए गए हैं; कृपया नजदीकी अधिकृत केंद्र पर पुष्टि करें।';
  }
  if (short === 'pa') {
    return 'ਅਪ੍ਰਮਾਣਿਤ ਵੇਰਵੇ ਹਟਾ ਦਿੱਤੇ ਗਏ ਹਨ; ਕਿਰਪਾ ਕਰਕੇ ਅਧਿਕਾਰਤ ਕੇਂਦਰ ਤੇ ਪੁਸ਼ਟੀ ਕਰੋ।';
  }
  return 'Unverified statements were omitted; confirm remaining specifics at an authorized center.';
}
