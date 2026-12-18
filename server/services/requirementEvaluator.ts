import type {
  CollectedFactEntry,
  ConditionExpr,
  IntakeSlotConfig,
  JourneyConfig,
  RequirementEvaluationItem,
} from '../types/serviceTypes.ts';

export type FactsMap = Record<string, CollectedFactEntry>;

export function evaluateConditionExpr(
  expr: ConditionExpr | undefined,
  facts: FactsMap,
): { status: 'TRUE' | 'FALSE' | 'UNKNOWN' } {
  if (!expr) return { status: 'TRUE' };

  const evalOperator = (opDef: {
    field: string;
    op: 'eq' | 'neq' | 'in' | 'gte' | 'lte' | 'exists';
    value?: string | number | boolean | string[];
  }): 'TRUE' | 'FALSE' | 'UNKNOWN' => {
    const entry = facts[opDef.field];
    if (opDef.op === 'exists') {
      if (!entry) return 'FALSE';
      if (typeof entry.value === 'string' && entry.value.trim() === '') return 'FALSE';
      return 'TRUE';
    }
    if (!entry) return 'UNKNOWN';
    const val = entry.value;

    switch (opDef.op) {
      case 'eq':
        return String(val).toUpperCase() === String(opDef.value).toUpperCase() ? 'TRUE' : 'FALSE';
      case 'neq':
        return String(val).toUpperCase() !== String(opDef.value).toUpperCase() ? 'TRUE' : 'FALSE';
      case 'in':
        return Array.isArray(opDef.value) &&
          opDef.value.map((v) => v.toUpperCase()).includes(String(val).toUpperCase())
          ? 'TRUE'
          : 'FALSE';
      case 'gte':
        return Number(val) >= Number(opDef.value) ? 'TRUE' : 'FALSE';
      case 'lte':
        return Number(val) <= Number(opDef.value) ? 'TRUE' : 'FALSE';
      default:
        return 'UNKNOWN';
    }
  };

  if (expr.allOf && expr.allOf.length > 0) {
    let sawUnknown = false;
    for (const item of expr.allOf) {
      const res = evalOperator(item);
      if (res === 'FALSE') return { status: 'FALSE' };
      if (res === 'UNKNOWN') sawUnknown = true;
    }
    if (sawUnknown) return { status: 'UNKNOWN' };
  }

  if (expr.anyOf && expr.anyOf.length > 0) {
    let sawTrue = false;
    let sawUnknown = false;
    for (const item of expr.anyOf) {
      const res = evalOperator(item);
      if (res === 'TRUE') {
        sawTrue = true;
        break;
      }
      if (res === 'UNKNOWN') sawUnknown = true;
    }
    if (!sawTrue) {
      return { status: sawUnknown ? 'UNKNOWN' : 'FALSE' };
    }
  }

  return { status: 'TRUE' };
}

export function selectPathway(config: JourneyConfig, facts: FactsMap): string | null {
  for (const pathway of config.pathways) {
    if (!pathway.conditionExpr) continue;
    const cond = evaluateConditionExpr(pathway.conditionExpr, facts);
    if (cond.status === 'TRUE') {
      return pathway.pathwayCode;
    }
  }
  return null;
}

export function getApplicableIntakeSlots(config: JourneyConfig, facts: FactsMap): IntakeSlotConfig[] {
  return config.intakeSlots.filter((slot) => {
    const cond = evaluateConditionExpr(slot.conditionExpr, facts);
    return cond.status === 'TRUE';
  });
}

export function getMissingRequiredSlots(config: JourneyConfig, facts: FactsMap): IntakeSlotConfig[] {
  const applicable = getApplicableIntakeSlots(config, facts);
  return applicable.filter((slot) => {
    if (!slot.required) return false;
    const entry = facts[slot.slotKey];
    if (!entry) return true;
    if (typeof entry.value === 'string' && entry.value.trim() === '') return true;
    return false;
  });
}

export function evaluateRequirements(
  config: JourneyConfig,
  facts: FactsMap,
  selectedPathwayCode: string | null,
): RequirementEvaluationItem[] {
  return config.requirementRules.map((rule) => {
    if (rule.pathwayCode && selectedPathwayCode && rule.pathwayCode !== selectedPathwayCode) {
      return {
        ruleCode: rule.ruleCode,
        descriptionEn: rule.descriptionEn,
        descriptionHi: rule.descriptionHi,
        sourceId: rule.sourceId,
        pageOrSection: rule.pageOrSection,
        severity: rule.severity,
        outcome: 'NOT_APPLICABLE',
        provenance: 'SOURCE_BACKED_REQUIREMENT',
        guidanceEn: rule.failureGuidanceEn,
        guidanceHi: rule.failureGuidanceHi,
      };
    }

    if (rule.pathwayCode && !selectedPathwayCode) {
      return {
        ruleCode: rule.ruleCode,
        descriptionEn: rule.descriptionEn,
        descriptionHi: rule.descriptionHi,
        sourceId: rule.sourceId,
        pageOrSection: rule.pageOrSection,
        severity: rule.severity,
        outcome: 'NEEDS_INFO',
        provenance: 'SOURCE_BACKED_REQUIREMENT',
        guidanceEn: rule.failureGuidanceEn,
        guidanceHi: rule.failureGuidanceHi,
      };
    }

    const cond = evaluateConditionExpr(rule.conditionExpr, facts);
    const outcome =
      cond.status === 'TRUE'
        ? 'MET_CITIZEN_REPORTED'
        : cond.status === 'FALSE'
        ? 'NOT_MET'
        : 'NEEDS_INFO';

    return {
      ruleCode: rule.ruleCode,
      descriptionEn: rule.descriptionEn,
      descriptionHi: rule.descriptionHi,
      sourceId: rule.sourceId,
      pageOrSection: rule.pageOrSection,
      severity: rule.severity,
      outcome,
      provenance: 'SOURCE_BACKED_REQUIREMENT',
      guidanceEn: rule.failureGuidanceEn,
      guidanceHi: rule.failureGuidanceHi,
    };
  });
}
