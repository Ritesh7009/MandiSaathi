import type { JourneyConfig, WorkflowStage } from '../types/serviceTypes.ts';
import {
  evaluateRequirements,
  getMissingRequiredSlots,
  selectPathway,
  type FactsMap,
} from './requirementEvaluator.ts';
import { buildPersonalizedChecklist } from './checklistGenerator.ts';

export const ALLOWED_WORKFLOW_TRANSITIONS: Record<WorkflowStage, WorkflowStage[]> = {
  INTENT_IDENTIFICATION: ['INTENT_IDENTIFICATION', 'PATHWAY_SELECTION', 'INFO_COLLECTION', 'UNSUPPORTED', 'ESCALATED'],
  PATHWAY_SELECTION: ['PATHWAY_SELECTION', 'INFO_COLLECTION', 'REQUIREMENT_EVALUATION', 'UNSUPPORTED', 'ESCALATED'],
  INFO_COLLECTION: [
    'INFO_COLLECTION',
    'PATHWAY_SELECTION',
    'REQUIREMENT_EVALUATION',
    'CHECKLIST_GENERATION',
    'MISSING_INFO_RESOLUTION',
    'USER_CONFIRMATION',
    'ESCALATED',
  ],
  REQUIREMENT_EVALUATION: [
    'REQUIREMENT_EVALUATION',
    'INFO_COLLECTION',
    'CHECKLIST_GENERATION',
    'MISSING_INFO_RESOLUTION',
    'USER_CONFIRMATION',
    'ESCALATED',
  ],
  CHECKLIST_GENERATION: [
    'CHECKLIST_GENERATION',
    'REQUIREMENT_EVALUATION',
    'MISSING_INFO_RESOLUTION',
    'USER_CONFIRMATION',
    'ESCALATED',
  ],
  MISSING_INFO_RESOLUTION: [
    'MISSING_INFO_RESOLUTION',
    'REQUIREMENT_EVALUATION',
    'CHECKLIST_GENERATION',
    'USER_CONFIRMATION',
    'ESCALATED',
  ],
  USER_CONFIRMATION: [
    'USER_CONFIRMATION',
    'REQUIREMENT_EVALUATION',
    'MISSING_INFO_RESOLUTION',
    'MOCK_REFERRAL_PREP',
    'CASE_FILE_GENERATED',
    'ESCALATED',
  ],
  MOCK_REFERRAL_PREP: ['MOCK_REFERRAL_PREP', 'CASE_FILE_GENERATED', 'REQUIREMENT_EVALUATION', 'ESCALATED'],
  CASE_FILE_GENERATED: ['CASE_FILE_GENERATED', 'REQUIREMENT_EVALUATION', 'ESCALATED'],
  ESCALATED: ['ESCALATED', 'REQUIREMENT_EVALUATION'],
  UNSUPPORTED: ['UNSUPPORTED', 'INTENT_IDENTIFICATION', 'ESCALATED'],
};

export function assertWorkflowTransition(fromStage: WorkflowStage, toStage: WorkflowStage): void {
  const allowed = ALLOWED_WORKFLOW_TRANSITIONS[fromStage] || [];
  if (!allowed.includes(toStage)) {
    throw new Error(`Illegal workflow state transition: ${fromStage} -> ${toStage}`);
  }
}

export interface WorkflowComputationResult {
  nextStage: WorkflowStage;
  transitionPath: WorkflowStage[];
  selectedPathwayCode: string | null;
  missingSlotKeys: string[];
  nextPromptSlotKey: string | null;
  hasUnconfirmedFacts: boolean;
  requiresExplicitConfirmation: boolean;
}

export function computeDeterministicWorkflowTransition(input: {
  currentStage: WorkflowStage;
  config: JourneyConfig;
  facts: FactsMap;
  factEdited?: boolean;
  explicitUserConfirmationAccepted?: boolean;
  isUnsupportedIntent?: boolean;
  isEscalationRequested?: boolean;
}): WorkflowComputationResult {
  const pathway = selectPathway(input.config, input.facts);
  const missingSlots = getMissingRequiredSlots(input.config, input.facts);
  const rules = evaluateRequirements(input.config, input.facts, pathway);
  const checklist = buildPersonalizedChecklist(input.config, input.facts);
  const hasUnconfirmedFacts = Object.values(input.facts).some(
    (entry) => entry.provenance === 'CITIZEN_REPORTED',
  );

  const missingDocCount = checklist.filter(
    (c) => c.requirementType !== 'OPTIONAL' && c.status === 'MISSING',
  ).length;
  const unmetMandatoryRuleCount = rules.filter(
    (r) => r.severity === 'MANDATORY' && r.outcome !== 'MET_CITIZEN_REPORTED',
  ).length;

  const baseResult = {
    selectedPathwayCode: pathway,
    missingSlotKeys: missingSlots.map((s) => s.slotKey),
    nextPromptSlotKey: missingSlots[0]?.slotKey || null,
    hasUnconfirmedFacts,
  };

  if (input.isEscalationRequested) {
    assertWorkflowTransition(input.currentStage, 'ESCALATED');
    return {
      ...baseResult,
      nextStage: 'ESCALATED',
      transitionPath: [input.currentStage, 'ESCALATED'],
      requiresExplicitConfirmation: false,
    };
  }

  if (input.isUnsupportedIntent) {
    assertWorkflowTransition(input.currentStage, 'UNSUPPORTED');
    return {
      ...baseResult,
      nextStage: 'UNSUPPORTED',
      transitionPath: [input.currentStage, 'UNSUPPORTED'],
      requiresExplicitConfirmation: false,
    };
  }

  // Fact edit at late stage strictly rewinds through REQUIREMENT_EVALUATION
  let workingStage = input.currentStage;
  const transitionPath: WorkflowStage[] = [workingStage];

  if (
    input.factEdited &&
    ['CHECKLIST_GENERATION', 'MISSING_INFO_RESOLUTION', 'USER_CONFIRMATION', 'MOCK_REFERRAL_PREP', 'CASE_FILE_GENERATED'].includes(
      workingStage,
    )
  ) {
    assertWorkflowTransition(workingStage, 'REQUIREMENT_EVALUATION');
    workingStage = 'REQUIREMENT_EVALUATION';
    transitionPath.push(workingStage);
  }

  // Explicit citizen confirmation at USER_CONFIRMATION advances through MOCK_REFERRAL_PREP -> CASE_FILE_GENERATED
  if (input.explicitUserConfirmationAccepted) {
    if (workingStage !== 'USER_CONFIRMATION' || hasUnconfirmedFacts || missingSlots.length > 0) {
      throw new Error(
        'Cannot generate Case File before all required intake slots and critical facts are explicitly confirmed.',
      );
    }
    assertWorkflowTransition(workingStage, 'MOCK_REFERRAL_PREP');
    assertWorkflowTransition('MOCK_REFERRAL_PREP', 'CASE_FILE_GENERATED');
    transitionPath.push('MOCK_REFERRAL_PREP', 'CASE_FILE_GENERATED');
    return {
      ...baseResult,
      nextStage: 'CASE_FILE_GENERATED',
      transitionPath,
      requiresExplicitConfirmation: false,
    };
  }

  // Progress deterministically based on collected facts
  if (!pathway && Object.keys(input.facts).length === 0) {
    const target: WorkflowStage =
      workingStage === 'INTENT_IDENTIFICATION' ? 'PATHWAY_SELECTION' : 'INFO_COLLECTION';
    assertWorkflowTransition(workingStage, target);
    if (target !== workingStage) transitionPath.push(target);
    return {
      ...baseResult,
      nextStage: target,
      transitionPath,
      requiresExplicitConfirmation: false,
    };
  }

  if (missingSlots.length > 0) {
    const target: WorkflowStage =
      workingStage === 'CHECKLIST_GENERATION' || workingStage === 'MISSING_INFO_RESOLUTION'
        ? 'MISSING_INFO_RESOLUTION'
        : 'INFO_COLLECTION';
    assertWorkflowTransition(workingStage, target);
    if (target !== workingStage) transitionPath.push(target);
    return {
      ...baseResult,
      nextStage: target,
      transitionPath,
      requiresExplicitConfirmation: false,
    };
  }

  // All required intake slots exist -> evaluate & build checklist
  if (workingStage !== 'REQUIREMENT_EVALUATION' && workingStage !== 'USER_CONFIRMATION') {
    assertWorkflowTransition(workingStage, 'REQUIREMENT_EVALUATION');
    workingStage = 'REQUIREMENT_EVALUATION';
    transitionPath.push(workingStage);
  }

  if (missingDocCount > 0 || unmetMandatoryRuleCount > 0 || hasUnconfirmedFacts) {
    assertWorkflowTransition(workingStage, 'MISSING_INFO_RESOLUTION');
    transitionPath.push('MISSING_INFO_RESOLUTION');
    // Note: if only missing docs (e.g., farmer genuinely answered NO to bank seeding), farmer can still confirm and get a MISSING_REQUIRED_INFO Case File!
    if (!hasUnconfirmedFacts && missingSlots.length === 0) {
      assertWorkflowTransition('MISSING_INFO_RESOLUTION', 'USER_CONFIRMATION');
      transitionPath.push('USER_CONFIRMATION');
      return {
        ...baseResult,
        nextStage: 'USER_CONFIRMATION',
        transitionPath,
        requiresExplicitConfirmation: true,
      };
    }
    return {
      ...baseResult,
      nextStage: 'MISSING_INFO_RESOLUTION',
      transitionPath,
      requiresExplicitConfirmation: hasUnconfirmedFacts,
    };
  }

  assertWorkflowTransition(workingStage, 'USER_CONFIRMATION');
  if (workingStage !== 'USER_CONFIRMATION') transitionPath.push('USER_CONFIRMATION');
  return {
    ...baseResult,
    nextStage: 'USER_CONFIRMATION',
    transitionPath,
    requiresExplicitConfirmation: true,
  };
}
