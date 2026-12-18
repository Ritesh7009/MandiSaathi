import type {
  ChecklistItem,
  CollectedFactEntry,
  JourneyConfig,
  ReadinessStatus,
  RequirementEvaluationItem,
} from '../types/serviceTypes.ts';
import { evaluateConditionExpr, type FactsMap } from './requirementEvaluator.ts';

export interface HonestReadinessSummary {
  readinessStatus: ReadinessStatus;
  readinessScopeNoteEn: string;
  readinessScopeNoteHi: string;
  checklist: ChecklistItem[];
  citizenReportedFacts: Array<{ slotKey: string; value: string | number | boolean }>;
  confirmedFacts: Array<{ slotKey: string; value: string | number | boolean; confirmedAt: string | null }>;
  sourceBackedRequirements: RequirementEvaluationItem[];
  missingItems: Array<{ code: string; titleEn: string; titleHi: string; guidanceEn: string; guidanceHi: string }>;
  unresolvedItems: Array<{ code: string; titleEn: string; titleHi: string; reason: string }>;
  independentlyVerifiedItems: Array<{ code: string; verificationSource: string }>;
}

export function buildPersonalizedChecklist(
  config: JourneyConfig,
  facts: FactsMap,
): ChecklistItem[] {
  return config.documentRequirements.map((doc) => {
    const applies = evaluateConditionExpr(doc.conditionExpr, facts);
    if (applies.status === 'FALSE') {
      return {
        docCode: doc.docCode,
        titleEn: doc.titleEn,
        titleHi: doc.titleHi,
        titlePa: doc.titlePa,
        requirementType: doc.requirementType,
        status: 'NOT_APPLICABLE',
        evidenceCategory: 'NOT_APPLICABLE',
        sourceId: doc.sourceId,
        pageOrSection: doc.pageOrSection,
        guidanceEn: doc.guidanceEn,
        guidanceHi: doc.guidanceHi,
      };
    }

    if (applies.status === 'UNKNOWN') {
      return {
        docCode: doc.docCode,
        titleEn: doc.titleEn,
        titleHi: doc.titleHi,
        titlePa: doc.titlePa,
        requirementType: doc.requirementType,
        status: 'NEEDS_CLARIFICATION',
        evidenceCategory: 'UNRESOLVED',
        sourceId: doc.sourceId,
        pageOrSection: doc.pageOrSection,
        guidanceEn: doc.guidanceEn,
        guidanceHi: doc.guidanceHi,
      };
    }

    const slotEntry: CollectedFactEntry | undefined = facts[doc.satisfiedBySlotKey];
    if (!slotEntry) {
      return {
        docCode: doc.docCode,
        titleEn: doc.titleEn,
        titleHi: doc.titleHi,
        titlePa: doc.titlePa,
        requirementType: doc.requirementType,
        status: 'MISSING',
        evidenceCategory: 'MISSING',
        sourceId: doc.sourceId,
        pageOrSection: doc.pageOrSection,
        guidanceEn: doc.guidanceEn,
        guidanceHi: doc.guidanceHi,
      };
    }

    const isPositive =
      typeof slotEntry.value === 'boolean'
        ? slotEntry.value
        : String(slotEntry.value).trim().length > 0 && String(slotEntry.value).toLowerCase() !== 'false';

    if (!isPositive) {
      return {
        docCode: doc.docCode,
        titleEn: doc.titleEn,
        titleHi: doc.titleHi,
        titlePa: doc.titlePa,
        requirementType: doc.requirementType,
        status: 'MISSING',
        evidenceCategory: 'MISSING',
        sourceId: doc.sourceId,
        pageOrSection: doc.pageOrSection,
        guidanceEn: doc.guidanceEn,
        guidanceHi: doc.guidanceHi,
      };
    }

    if (slotEntry.provenance === 'CITIZEN_REPORTED') {
      return {
        docCode: doc.docCode,
        titleEn: doc.titleEn,
        titleHi: doc.titleHi,
        titlePa: doc.titlePa,
        requirementType: doc.requirementType,
        status: 'NEEDS_CLARIFICATION',
        evidenceCategory: 'CITIZEN_REPORTED',
        sourceId: doc.sourceId,
        pageOrSection: doc.pageOrSection,
        guidanceEn: `${doc.guidanceEn} (Awaiting your explicit confirmation.)`,
        guidanceHi: `${doc.guidanceHi} (कृपया इस विवरण की पुष्टि करें।)`,
      };
    }

    return {
      docCode: doc.docCode,
      titleEn: doc.titleEn,
      titleHi: doc.titleHi,
      titlePa: doc.titlePa,
      requirementType: doc.requirementType,
      status: 'PROVIDED',
      evidenceCategory:
        slotEntry.provenance === 'INDEPENDENTLY_VERIFIED'
          ? 'INDEPENDENTLY_VERIFIED'
          : 'CONFIRMED_CONVERSATIONAL',
      sourceId: doc.sourceId,
      pageOrSection: doc.pageOrSection,
      guidanceEn: doc.guidanceEn,
      guidanceHi: doc.guidanceHi,
    };
  });
}

export function buildHonestReadinessSummary(input: {
  config: JourneyConfig;
  facts: FactsMap;
  rules: RequirementEvaluationItem[];
  uncertaintyFlag: boolean;
  isEscalated?: boolean;
}): HonestReadinessSummary {
  const checklist = buildPersonalizedChecklist(input.config, input.facts);

  const citizenReportedFacts = Object.entries(input.facts)
    .filter(([, entry]) => entry.provenance === 'CITIZEN_REPORTED')
    .map(([slotKey, entry]) => ({ slotKey, value: entry.value }));

  const confirmedFacts = Object.entries(input.facts)
    .filter(([, entry]) => entry.provenance === 'CONFIRMED_CONVERSATIONAL' || entry.provenance === 'INDEPENDENTLY_VERIFIED')
    .map(([slotKey, entry]) => ({ slotKey, value: entry.value, confirmedAt: entry.confirmedAt }));

  const missingItems = checklist
    .filter((c) => c.status === 'MISSING')
    .map((c) => ({
      code: c.docCode,
      titleEn: c.titleEn,
      titleHi: c.titleHi,
      guidanceEn: c.guidanceEn,
      guidanceHi: c.guidanceHi,
    }));

  const unresolvedItems = [
    ...checklist
      .filter((c) => c.status === 'NEEDS_CLARIFICATION')
      .map((c) => ({
        code: c.docCode,
        titleEn: c.titleEn,
        titleHi: c.titleHi,
        reason:
          c.evidenceCategory === 'CITIZEN_REPORTED'
            ? 'Unconfirmed conversational statement — confirm explicitly'
            : 'Depends on unresolved conditional facts',
      })),
    ...input.rules
      .filter((r) => r.outcome === 'NEEDS_INFO')
      .map((r) => ({
        code: r.ruleCode,
        titleEn: r.descriptionEn,
        titleHi: r.descriptionHi,
        reason: 'Missing prerequisite fact for rule evaluation',
      })),
  ];

  const hasMandatoryMissing = checklist.some(
    (c) => c.requirementType !== 'OPTIONAL' && c.status === 'MISSING',
  );
  const hasMandatoryRuleNotMet = input.rules.some(
    (r) => r.severity === 'MANDATORY' && r.outcome === 'NOT_MET',
  );
  const hasClarificationNeeded =
    input.uncertaintyFlag ||
    unresolvedItems.length > 0 ||
    citizenReportedFacts.length > 0;

  let readinessStatus: ReadinessStatus;
  if (input.isEscalated) {
    readinessStatus = 'ESCALATED_FOR_HUMAN_ASSISTANCE';
  } else if (hasMandatoryMissing || hasMandatoryRuleNotMet) {
    readinessStatus = 'MISSING_REQUIRED_INFO';
  } else if (hasClarificationNeeded) {
    readinessStatus = 'REQUIRES_CLARIFICATION_OR_REVIEW';
  } else {
    readinessStatus = 'SELF_REPORTED_READY_FOR_SUBMISSION';
  }

  return {
    readinessStatus,
    readinessScopeNoteEn:
      'Assessment reflects self-reported and conversationally confirmed readiness only. Physical/digital document authenticity is NOT verified by MandiSaathi.',
    readinessScopeNoteHi:
      'यह आकलन केवल नागरिक द्वारा बताए गए और संवाद में पुष्ट किए गए विवरण पर आधारित है। मंडीसाथी दस्तावेज़ों का आधिकारिक सत्यापन नहीं करता।',
    checklist,
    citizenReportedFacts,
    confirmedFacts,
    sourceBackedRequirements: input.rules,
    missingItems,
    unresolvedItems,
    independentlyVerifiedItems: [],
  };
}
