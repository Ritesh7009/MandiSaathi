import type { ClaimVerification } from '../types/serviceTypes.ts';
import type { GroundedExplanationOutput } from '../integrations/geminiClient.ts';
import type { RetrievedChunkResult } from './knowledgeRetrievalService.ts';

const PROHIBITED_AUTHORITY_REGEX =
  /\b(officially\s+approved|guaranteed\s+sanction|100%\s+eligible|government\s+accepted|application\s+approved)\b/i;

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

export interface ClaimVerificationReport {
  allSupported: boolean;
  supportedClaimCount: number;
  unsupportedClaimCount: number;
  claimVerifications: ClaimVerification[];
  safeReplyText: string;
}

/**
 * Verifies every material claim against an actual retrieved passage (never relying solely on sourceId existence).
 */
export function verifyClaimsAgainstPassages(
  explanation: GroundedExplanationOutput,
  retrievedChunks: RetrievedChunkResult[],
  fallbackLanguage: string,
): ClaimVerificationReport {
  if (explanation.insufficientEvidence || retrievedChunks.length === 0) {
    return {
      allSupported: false,
      supportedClaimCount: 0,
      unsupportedClaimCount: 0,
      claimVerifications: [],
      safeReplyText: buildInsufficientEvidenceReply(fallbackLanguage),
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

    const sectionMatched = matchingChunks.filter((c) =>
      normalizeText(c.pageOrSection).includes(normalizeText(claim.citedSection)) ||
      normalizeText(claim.citedSection).includes(normalizeText(c.pageOrSection)),
    );
    const candidateChunks = sectionMatched.length > 0 ? sectionMatched : matchingChunks;

    const anchorNorm = normalizeText(claim.verbatimAnchorPhrase);
    let supportedChunk: RetrievedChunkResult | undefined;

    for (const chunk of candidateChunks) {
      const chunkNorm = normalizeText(chunk.relevantText);
      const hasAnchor = anchorNorm.length >= 6 && chunkNorm.includes(anchorNorm);
      const overlap = tokenOverlapRatio(claim.statement, chunk.relevantText);
      if (hasAnchor && overlap >= 0.35) {
        supportedChunk = chunk;
        break;
      }
      if (!hasAnchor && overlap >= 0.65) {
        supportedChunk = chunk;
        break;
      }
    }

    if (!supportedChunk) {
      return {
        ...claim,
        verifiedSupported: false,
        reason: 'Retrieved passage text did not sufficiently support this specific claim or anchor phrase.',
      };
    }

    return {
      ...claim,
      citedSection: supportedChunk.pageOrSection,
      verifiedSupported: true,
      reason: 'Anchor phrase and passage alignment verified.',
    };
  });

  const supportedCount = verifications.filter((v) => v.verifiedSupported).length;
  const unsupportedCount = verifications.filter((v) => !v.verifiedSupported).length;
  const replyHasProhibitedAuthority = PROHIBITED_AUTHORITY_REGEX.test(explanation.replyText);

  if (unsupportedCount > 0 || verifications.length === 0 || replyHasProhibitedAuthority) {
    const supportedStatements = verifications.filter((v) => v.verifiedSupported).map((v) => v.statement);
    return {
      allSupported: false,
      supportedClaimCount: supportedCount,
      unsupportedClaimCount: unsupportedCount,
      claimVerifications: verifications,
      safeReplyText:
        supportedStatements.length > 0 && !replyHasProhibitedAuthority
          ? `${supportedStatements.join(' ')} (${buildClarificationSuffix(fallbackLanguage)})`
          : buildInsufficientEvidenceReply(fallbackLanguage),
    };
  }

  return {
    allSupported: true,
    supportedClaimCount: supportedCount,
    unsupportedClaimCount: 0,
    claimVerifications: verifications,
    safeReplyText: explanation.replyText,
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
