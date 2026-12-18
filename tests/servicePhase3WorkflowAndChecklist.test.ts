import { describe, expect, it } from 'vitest';
import { DEV_FARMER_PROCUREMENT_CONFIG } from '../src/db/seedServiceJourneys.ts';
import { buildHonestReadinessSummary } from '../server/services/checklistGenerator.ts';
import {
  evaluateRequirements,
  selectPathway,
  type FactsMap,
} from '../server/services/requirementEvaluator.ts';
import {
  assertWorkflowTransition,
  computeDeterministicWorkflowTransition,
} from '../server/services/workflowStateMachine.ts';

function confirmed(value: string | number | boolean) {
  return {
    value,
    provenance: 'CONFIRMED_CONVERSATIONAL' as const,
    confirmedAt: '2026-12-18T10:00:00Z',
    sourceTurnNumber: 1,
  };
}

describe('Phase 3 — Deterministic State Machine, Rule Evaluator & Honest Checklist', () => {
  it('rejects illegal direct workflow jumps (e.g. INTENT_IDENTIFICATION -> CASE_FILE_GENERATED)', () => {
    expect(() => assertWorkflowTransition('INTENT_IDENTIFICATION', 'CASE_FILE_GENERATED')).toThrow(
      /Illegal workflow state transition/,
    );

    expect(() =>
      computeDeterministicWorkflowTransition({
        currentStage: 'INTENT_IDENTIFICATION',
        config: DEV_FARMER_PROCUREMENT_CONFIG,
        facts: {},
        explicitUserConfirmationAccepted: true,
      }),
    ).toThrow(/Cannot generate Case File/);
  });

  it('distinguishes citizen-reported vs confirmed facts and uses SELF_REPORTED_READY_FOR_SUBMISSION (never verified docs)', () => {
    const ownerFacts: FactsMap = {
      state: confirmed('Punjab'),
      district: confirmed('Ludhiana'),
      cropType: confirmed('Wheat'),
      cultivatorType: confirmed('OWNER'),
      hasAadhaarLinkedMobileReady: confirmed(true),
      hasLandRecordCopyReady: confirmed(true),
      hasAadhaarSeededBankAccountReady: confirmed(true),
    };

    const pathway = selectPathway(DEV_FARMER_PROCUREMENT_CONFIG, ownerFacts);
    expect(pathway).toBe('OWNER_CULTIVATOR_MSP');

    const rules = evaluateRequirements(DEV_FARMER_PROCUREMENT_CONFIG, ownerFacts, pathway);
    const summary = buildHonestReadinessSummary({
      config: DEV_FARMER_PROCUREMENT_CONFIG,
      facts: ownerFacts,
      rules,
      uncertaintyFlag: false,
    });

    expect(summary.readinessStatus).toBe('SELF_REPORTED_READY_FOR_SUBMISSION');
    expect(summary.independentlyVerifiedItems).toEqual([]);
    expect(summary.readinessScopeNoteEn).toContain('NOT verified');

    const tenantDoc = summary.checklist.find((c) => c.docCode === 'DOC_TENANT_LEASE_CONSENT');
    expect(tenantDoc?.status).toBe('NOT_APPLICABLE');

    const ownerDoc = summary.checklist.find((c) => c.docCode === 'DOC_OWNER_LAND_EXTRACT');
    expect(ownerDoc?.status).toBe('PROVIDED');
    expect(ownerDoc?.evidenceCategory).toBe('CONFIRMED_CONVERSATIONAL');

    // Unconfirmed fact forces REQUIRES_CLARIFICATION_OR_REVIEW
    const unconfirmedFacts: FactsMap = {
      ...ownerFacts,
      hasLandRecordCopyReady: {
        value: true,
        provenance: 'CITIZEN_REPORTED',
        confirmedAt: null,
        sourceTurnNumber: 2,
      },
    };
    const unconfirmedSummary = buildHonestReadinessSummary({
      config: DEV_FARMER_PROCUREMENT_CONFIG,
      facts: unconfirmedFacts,
      rules,
      uncertaintyFlag: false,
    });
    expect(unconfirmedSummary.readinessStatus).toBe('REQUIRES_CLARIFICATION_OR_REVIEW');
  });

  it('rewinds state and recalculates conditional checklist when cultivatorType is edited from OWNER to TENANT_LEASE', () => {
    const editedFacts: FactsMap = {
      state: confirmed('Punjab'),
      district: confirmed('Ludhiana'),
      cropType: confirmed('Wheat'),
      cultivatorType: confirmed('TENANT_LEASE'),
      hasAadhaarLinkedMobileReady: confirmed(true),
      hasLandRecordCopyReady: confirmed(true),
      hasAadhaarSeededBankAccountReady: confirmed(true),
    };

    const res = computeDeterministicWorkflowTransition({
      currentStage: 'USER_CONFIRMATION',
      config: DEV_FARMER_PROCUREMENT_CONFIG,
      facts: editedFacts,
      factEdited: true,
    });

    expect(res.selectedPathwayCode).toBe('TENANT_SHARECROPPER_MSP');
    expect(res.transitionPath).toContain('REQUIREMENT_EVALUATION');
    expect(res.nextStage).toBe('INFO_COLLECTION');
    expect(res.missingSlotKeys).toEqual(['hasOwnerConsentLeaseDocReady']);
  });
});
