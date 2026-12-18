export type WorkflowStage =
  | 'INTENT_IDENTIFICATION'
  | 'PATHWAY_SELECTION'
  | 'INFO_COLLECTION'
  | 'REQUIREMENT_EVALUATION'
  | 'CHECKLIST_GENERATION'
  | 'MISSING_INFO_RESOLUTION'
  | 'USER_CONFIRMATION'
  | 'MOCK_REFERRAL_PREP'
  | 'CASE_FILE_GENERATED'
  | 'ESCALATED'
  | 'UNSUPPORTED';

export type ReadinessStatus =
  | 'SELF_REPORTED_READY_FOR_SUBMISSION'
  | 'MISSING_REQUIRED_INFO'
  | 'REQUIRES_CLARIFICATION_OR_REVIEW'
  | 'ESCALATED_FOR_HUMAN_ASSISTANCE';

export interface IntakeSlotConfig {
  slotKey: string;
  labelEn: string;
  labelHi: string;
  labelPa?: string;
  promptEn: string;
  promptHi: string;
  promptPa?: string;
  valueType: 'string' | 'number' | 'boolean' | 'enum';
  enumValues?: string[];
  required: boolean;
  sensitiveCategory?: 'NONE' | 'AADHAAR_STATUS_ONLY' | 'BANK_STATUS_ONLY';
}

export interface ServiceJourneySummary {
  journeyCode: string;
  version: string;
  packScope: 'DEVELOPMENT_DEMO' | 'ORGANIZER_APPROVED';
  lifecycleStatus: string;
  titleEn: string;
  titleHi: string;
  titlePa?: string | null;
  descriptionEn: string;
  descriptionHi: string;
  ruleVersion: string;
  disclaimerEn: string;
  disclaimerHi: string;
  intakeSlots: IntakeSlotConfig[];
  pathways: Array<{
    pathwayCode: string;
    titleEn: string;
    titleHi: string;
    titlePa?: string;
    descriptionEn: string;
    descriptionHi: string;
  }>;
}

export interface ChecklistItemDto {
  docCode: string;
  titleEn: string;
  titleHi: string;
  titlePa?: string;
  requirementType: 'MANDATORY' | 'CONDITIONAL' | 'OPTIONAL';
  status: 'PROVIDED' | 'MISSING' | 'NEEDS_CLARIFICATION' | 'NOT_APPLICABLE';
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

export interface HonestReadinessSummaryDto {
  readinessStatus: ReadinessStatus;
  readinessScopeNoteEn: string;
  readinessScopeNoteHi: string;
  checklist: ChecklistItemDto[];
  citizenReportedFacts: Array<{ slotKey: string; value: string | number | boolean }>;
  confirmedFacts: Array<{ slotKey: string; value: string | number | boolean; confirmedAt: string | null }>;
  sourceBackedRequirements: Array<{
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
  }>;
  missingItems: Array<{ code: string; titleEn: string; titleHi: string; guidanceEn: string; guidanceHi: string }>;
  unresolvedItems: Array<{ code: string; titleEn: string; titleHi: string; reason: string }>;
  independentlyVerifiedItems: Array<{ code: string; verificationSource: string }>;
}

export interface SourceCitationDto {
  sourceId: string;
  documentTitle: string;
  version: string;
  pageOrSection: string;
  relevantText: string;
  packScope: 'DEVELOPMENT_DEMO' | 'ORGANIZER_APPROVED';
  relevanceScore?: number;
}

export interface ServiceTurnViewDto {
  turnNumber: number;
  inputMode: string;
  redactedUserText: string;
  providerConfidence: number | null;
  confirmedAt: string | null;
  stageBefore: WorkflowStage;
  stageAfter: WorkflowStage;
  assistantMessage: string;
  claimVerifications: Array<{
    statement: string;
    citedSourceId: string;
    citedSection: string;
    verifiedSupported: boolean;
    reason: string;
  }>;
  citations: SourceCitationDto[];
  latencyMs: number;
  createdAt: string;
}

export interface ServiceSessionSnapshot {
  sessionPublicId: string;
  journeyCode: string;
  journeyVersion: string;
  knowledgePackId: number;
  knowledgePackVersion: string;
  ruleVersion: string;
  sourceDocVersions: Array<{ sourceId: string; version: string; documentTitle: string }>;
  packScope: 'DEVELOPMENT_DEMO' | 'ORGANIZER_APPROVED';
  disclaimer: string;
  disclaimerHi: string;
  language: string;
  currentStage: WorkflowStage;
  selectedPathwayCode: string | null;
  version: number;
  collectedFacts: Record<
    string,
    {
      value: string | number | boolean;
      provenance: 'CITIZEN_REPORTED' | 'CONFIRMED_CONVERSATIONAL' | 'INDEPENDENTLY_VERIFIED';
      confirmedAt: string | null;
      sourceTurnNumber: number | null;
    }
  >;
  readinessSummary: HonestReadinessSummaryDto;
  nextPromptSlot: IntakeSlotConfig | null;
  uncertaintyFlag: boolean;
  uncertaintyReason: string | null;
  turnCount: number;
  turns: ServiceTurnViewDto[];
  latestCaseFileRef: string | null;
  latestEscalationRef: string | null;
  expiresAt: string;
  revokedAt: string | null;
  retentionExpiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface VoiceDraftDto {
  draftId: string;
  transcript: string;
  hadPiiRedactions: boolean;
  redactionCategories: string[];
  providerConfidence: number | null;
  detectedLanguage: string;
  sttLatencyMs: number;
  ambiguityDetected: boolean;
  ambiguityReason: string | null;
  requiresUserConfirmation: true;
  privacyNotice: string;
}

export interface CaseFileDto {
  caseReference: string;
  generatedAt: string;
  packScope: 'DEVELOPMENT_DEMO' | 'ORGANIZER_APPROVED';
  pinnedMetadata: {
    journeyCode: string;
    journeyVersion: string;
    knowledgePackVersion: string;
    ruleVersion: string;
    sourceDocVersions: Array<{ sourceId: string; version: string; documentTitle: string }>;
  };
  readinessStatus: ReadinessStatus;
  readinessScopeNoteEn: string;
  readinessScopeNoteHi: string;
  disclaimerText: string;
  selectedPathwayCode: string | null;
  citizenReportedFacts: HonestReadinessSummaryDto['citizenReportedFacts'];
  confirmedFacts: HonestReadinessSummaryDto['confirmedFacts'];
  sourceBackedRequirements: HonestReadinessSummaryDto['sourceBackedRequirements'];
  checklist: ChecklistItemDto[];
  missingItems: HonestReadinessSummaryDto['missingItems'];
  unresolvedItems: HonestReadinessSummaryDto['unresolvedItems'];
  independentlyVerifiedItems: HonestReadinessSummaryDto['independentlyVerifiedItems'];
  citations: SourceCitationDto[];
  referralGuidance: {
    referralType: 'CITIZEN_READY_REFERRAL_SUMMARY';
    externalSubmissionVerified: false;
    disclaimerEn: string;
    disclaimerHi: string;
    verifiedCenterGuidanceEn: string;
    verifiedCenterGuidanceHi: string;
    citizenNextStepsEn: string[];
    citizenNextStepsHi: string[];
  };
}

export interface CitizenReferralDto {
  escalationRef: string;
  referralType: 'CITIZEN_READY_REFERRAL_SUMMARY';
  externalSubmissionVerified: false;
  status: 'PREPARED_CITIZEN_ACTION';
  triggerReason: string;
  citizenNote: string | null;
  honestyNoticeEn: string;
  honestyNoticeHi: string;
  verifiedCenterGuidanceEn: string;
  verifiedCenterGuidanceHi: string;
  createdAt: string;
}
