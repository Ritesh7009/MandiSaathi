import { z } from 'zod';

export const WORKFLOW_STAGES = [
  'INTENT_IDENTIFICATION',
  'PATHWAY_SELECTION',
  'INFO_COLLECTION',
  'REQUIREMENT_EVALUATION',
  'CHECKLIST_GENERATION',
  'MISSING_INFO_RESOLUTION',
  'USER_CONFIRMATION',
  'MOCK_REFERRAL_PREP',
  'CASE_FILE_GENERATED',
  'ESCALATED',
  'UNSUPPORTED',
] as const;

export type WorkflowStage = (typeof WORKFLOW_STAGES)[number];

export const PACK_SCOPES = ['DEVELOPMENT_DEMO', 'ORGANIZER_APPROVED'] as const;
export type PackScope = (typeof PACK_SCOPES)[number];

export const LIFECYCLE_STATUSES = ['DRAFT', 'REVIEWED', 'APPROVED_PUBLISHED', 'RETIRED'] as const;
export type LifecycleStatus = (typeof LIFECYCLE_STATUSES)[number];

export const FACT_PROVENANCES = [
  'CITIZEN_REPORTED',
  'CONFIRMED_CONVERSATIONAL',
  'INDEPENDENTLY_VERIFIED',
] as const;
export type FactProvenance = (typeof FACT_PROVENANCES)[number];

export const CHECKLIST_ITEM_STATUSES = [
  'PROVIDED',
  'MISSING',
  'NEEDS_CLARIFICATION',
  'NOT_APPLICABLE',
] as const;
export type ChecklistItemStatus = (typeof CHECKLIST_ITEM_STATUSES)[number];

export const READINESS_STATUSES = [
  'SELF_REPORTED_READY_FOR_SUBMISSION',
  'MISSING_REQUIRED_INFO',
  'REQUIRES_CLARIFICATION_OR_REVIEW',
  'ESCALATED_FOR_HUMAN_ASSISTANCE',
] as const;
export type ReadinessStatus = (typeof READINESS_STATUSES)[number];

export const ConditionOperatorSchema = z.object({
  field: z.string().min(1),
  op: z.enum(['eq', 'neq', 'in', 'gte', 'lte', 'exists']),
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
});

export type ConditionExpr = {
  allOf?: Array<z.infer<typeof ConditionOperatorSchema>>;
  anyOf?: Array<z.infer<typeof ConditionOperatorSchema>>;
};

export const ConditionExprSchema: z.ZodType<ConditionExpr> = z.object({
  allOf: z.array(ConditionOperatorSchema).optional(),
  anyOf: z.array(ConditionOperatorSchema).optional(),
});

export const IntakeSlotSchema = z.object({
  slotKey: z.string().min(1).max(64),
  labelEn: z.string().min(1),
  labelHi: z.string().min(1),
  labelPa: z.string().optional(),
  promptEn: z.string().min(1),
  promptHi: z.string().min(1),
  promptPa: z.string().optional(),
  valueType: z.enum(['string', 'number', 'boolean', 'enum']),
  enumValues: z.array(z.string()).optional(),
  required: z.boolean().default(true),
  conditionExpr: ConditionExprSchema.optional(),
  sensitiveCategory: z.enum(['NONE', 'AADHAAR_STATUS_ONLY', 'BANK_STATUS_ONLY']).default('NONE'),
});

export const ServicePathwaySchema = z.object({
  pathwayCode: z.string().min(1).max(64),
  titleEn: z.string().min(1),
  titleHi: z.string().min(1),
  titlePa: z.string().optional(),
  descriptionEn: z.string().min(1),
  descriptionHi: z.string().min(1),
  matchKeywords: z.array(z.string()).min(1),
  conditionExpr: ConditionExprSchema.optional(),
});

export const RequirementRuleSchema = z.object({
  ruleCode: z.string().min(1),
  pathwayCode: z.string().optional(),
  descriptionEn: z.string().min(1),
  descriptionHi: z.string().min(1),
  sourceId: z.string().min(1),
  pageOrSection: z.string().min(1),
  conditionExpr: ConditionExprSchema,
  severity: z.enum(['MANDATORY', 'ADVISORY']).default('MANDATORY'),
  failureGuidanceEn: z.string().min(1),
  failureGuidanceHi: z.string().min(1),
});

export const DocumentRequirementSchema = z.object({
  docCode: z.string().min(1),
  titleEn: z.string().min(1),
  titleHi: z.string().min(1),
  titlePa: z.string().optional(),
  requirementType: z.enum(['MANDATORY', 'CONDITIONAL', 'OPTIONAL']),
  conditionExpr: ConditionExprSchema.optional(),
  satisfiedBySlotKey: z.string().min(1),
  clarificationSlotKeys: z.array(z.string()).optional(),
  sourceId: z.string().min(1),
  pageOrSection: z.string().min(1),
  guidanceEn: z.string().min(1),
  guidanceHi: z.string().min(1),
});

export const JourneyConfigSchema = z.object({
  journeyCode: z.string().min(3).max(80),
  version: z.string().min(1).max(40),
  ruleVersion: z.string().min(1).max(40),
  packScope: z.enum(PACK_SCOPES),
  disclaimerEn: z.string().min(10),
  disclaimerHi: z.string().min(10),
  intakeSlots: z.array(IntakeSlotSchema).min(1),
  pathways: z.array(ServicePathwaySchema).min(1),
  requirementRules: z.array(RequirementRuleSchema).min(1),
  documentRequirements: z.array(DocumentRequirementSchema).min(1),
  referralSummaryConfig: z.object({
    disclaimerEn: z.string().min(10),
    disclaimerHi: z.string().min(10),
    officialPortalUrl: z.string().url().optional(),
    verifiedCenterGuidanceEn: z.string().min(10),
    verifiedCenterGuidanceHi: z.string().min(10),
    citizenNextStepsEn: z.array(z.string()).min(1),
    citizenNextStepsHi: z.array(z.string()).min(1),
  }),
});

export type JourneyConfig = z.infer<typeof JourneyConfigSchema>;
export type IntakeSlotConfig = z.infer<typeof IntakeSlotSchema>;
export type RequirementRuleConfig = z.infer<typeof RequirementRuleSchema>;
export type DocumentRequirementConfig = z.infer<typeof DocumentRequirementSchema>;

export interface CollectedFactEntry {
  value: string | number | boolean;
  provenance: FactProvenance;
  confirmedAt: string | null;
  sourceTurnNumber: number | null;
}

export interface RequirementEvaluationItem {
  ruleCode: string;
  descriptionEn: string;
  descriptionHi: string;
  sourceId: string;
  pageOrSection: string;
  severity: 'MANDATORY' | 'ADVISORY';
  outcome: 'MET_CITIZEN_REPORTED' | 'NOT_MET' | 'NEEDS_INFO' | 'NOT_APPLICABLE';
  provenance: 'SOURCE_BACKED_REQUIREMENT';
  guidanceEn: string;
  guidanceHi: string;
}

export interface ChecklistItem {
  docCode: string;
  titleEn: string;
  titleHi: string;
  titlePa?: string;
  requirementType: 'MANDATORY' | 'CONDITIONAL' | 'OPTIONAL';
  status: ChecklistItemStatus;
  evidenceCategory:
    | 'CITIZEN_REPORTED'
    | 'CONFIRMED_CONVERSATIONAL'
    | 'MISSING'
    | 'UNRESOLVED'
    | 'INDEPENDENTLY_VERIFIED'
    | 'NOT_APPLICABLE';
  sourceId: string;
  pageOrSection: string;
  guidanceEn: string;
  guidanceHi: string;
}

export interface SourceCitation {
  sourceId: string;
  documentTitle: string;
  version: string;
  pageOrSection: string;
  relevantText: string;
  packScope: PackScope;
  relevanceScore?: number;
}

export interface ClaimVerification {
  statement: string;
  citedSourceId: string;
  citedSection: string;
  verbatimAnchorPhrase: string;
  verifiedSupported: boolean;
  reason: string;
}
