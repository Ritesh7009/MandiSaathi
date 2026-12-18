import crypto from 'node:crypto';
import type { JourneyConfig } from '../types/serviceTypes.ts';
import type { HonestReadinessSummary } from './checklistGenerator.ts';

export interface CitizenReferralSummary {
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
  missingItems: HonestReadinessSummary['missingItems'];
  unresolvedItems: HonestReadinessSummary['unresolvedItems'];
  confirmedFactsSummary: HonestReadinessSummary['confirmedFacts'];
  createdAt: string;
}

export function generateEscalationRef(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `ESC-${year}-${suffix}`;
}

/**
 * Generates an honest Citizen-Ready Referral Summary.
 * Never claims a government official or CSC operator has received/reviewed the case,
 * and never invents helpline phone numbers or street addresses.
 */
export function buildCitizenReadyReferral(input: {
  journey: JourneyConfig;
  triggerReason: string;
  citizenNote: string | null;
  readiness: HonestReadinessSummary;
}): CitizenReferralSummary {
  return {
    escalationRef: generateEscalationRef(),
    referralType: 'CITIZEN_READY_REFERRAL_SUMMARY',
    externalSubmissionVerified: false,
    status: 'PREPARED_CITIZEN_ACTION',
    triggerReason: input.triggerReason,
    citizenNote: input.citizenNote,
    honestyNoticeEn:
      'CITIZEN-READY REFERRAL SUMMARY ONLY: This summary has been prepared for your personal use. It has NOT been automatically transmitted to or reviewed by any government official or CSC operator.',
    honestyNoticeHi:
      'केवल नागरिक-तैयार संदर्भ सारांश: यह सारांश आपके उपयोग के लिए तैयार किया गया है। इसे किसी सरकारी अधिकारी या CSC ऑपरेटर को स्वतः नहीं भेजा गया है।',
    verifiedCenterGuidanceEn: input.journey.referralSummaryConfig.verifiedCenterGuidanceEn,
    verifiedCenterGuidanceHi: input.journey.referralSummaryConfig.verifiedCenterGuidanceHi,
    missingItems: input.readiness.missingItems,
    unresolvedItems: input.readiness.unresolvedItems,
    confirmedFactsSummary: input.readiness.confirmedFacts,
    createdAt: new Date().toISOString(),
  };
}
