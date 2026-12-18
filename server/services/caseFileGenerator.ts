import crypto from 'node:crypto';
import type {
  ClaimVerification,
  JourneyConfig,
  PackScope,
  ReadinessStatus,
  SourceCitation,
} from '../types/serviceTypes.ts';
import type { HonestReadinessSummary } from './checklistGenerator.ts';

export interface CaseFileStructuredPayload {
  caseReference: string;
  generatedAt: string;
  packScope: PackScope;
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
  citizenReportedFacts: HonestReadinessSummary['citizenReportedFacts'];
  confirmedFacts: HonestReadinessSummary['confirmedFacts'];
  sourceBackedRequirements: HonestReadinessSummary['sourceBackedRequirements'];
  checklist: HonestReadinessSummary['checklist'];
  missingItems: HonestReadinessSummary['missingItems'];
  unresolvedItems: HonestReadinessSummary['unresolvedItems'];
  independentlyVerifiedItems: HonestReadinessSummary['independentlyVerifiedItems'];
  citations: SourceCitation[];
  claimVerifications: ClaimVerification[];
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

export function generateCaseReference(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `CASE-${year}-${suffix}`;
}

export function buildCaseFilePayload(input: {
  caseReference: string;
  journey: JourneyConfig;
  journeyVersion: string;
  knowledgePackVersion: string;
  sourceDocVersions: Array<{ sourceId: string; version: string; documentTitle: string }>;
  selectedPathwayCode: string | null;
  readiness: HonestReadinessSummary;
  citations: SourceCitation[];
  claimVerifications: ClaimVerification[];
}): CaseFileStructuredPayload {
  const disclaimerText =
    input.journey.packScope === 'DEVELOPMENT_DEMO'
      ? `${input.journey.disclaimerEn} ${input.journey.referralSummaryConfig.disclaimerEn}`
      : input.journey.referralSummaryConfig.disclaimerEn;

  return {
    caseReference: input.caseReference,
    generatedAt: new Date().toISOString(),
    packScope: input.journey.packScope,
    pinnedMetadata: {
      journeyCode: input.journey.journeyCode,
      journeyVersion: input.journeyVersion,
      knowledgePackVersion: input.knowledgePackVersion,
      ruleVersion: input.journey.ruleVersion,
      sourceDocVersions: input.sourceDocVersions,
    },
    readinessStatus: input.readiness.readinessStatus,
    readinessScopeNoteEn: input.readiness.readinessScopeNoteEn,
    readinessScopeNoteHi: input.readiness.readinessScopeNoteHi,
    disclaimerText,
    selectedPathwayCode: input.selectedPathwayCode,
    citizenReportedFacts: input.readiness.citizenReportedFacts,
    confirmedFacts: input.readiness.confirmedFacts,
    sourceBackedRequirements: input.readiness.sourceBackedRequirements,
    checklist: input.readiness.checklist,
    missingItems: input.readiness.missingItems,
    unresolvedItems: input.readiness.unresolvedItems,
    independentlyVerifiedItems: input.readiness.independentlyVerifiedItems,
    citations: input.citations,
    claimVerifications: input.claimVerifications,
    referralGuidance: {
      referralType: 'CITIZEN_READY_REFERRAL_SUMMARY',
      externalSubmissionVerified: false,
      disclaimerEn: input.journey.referralSummaryConfig.disclaimerEn,
      disclaimerHi: input.journey.referralSummaryConfig.disclaimerHi,
      verifiedCenterGuidanceEn: input.journey.referralSummaryConfig.verifiedCenterGuidanceEn,
      verifiedCenterGuidanceHi: input.journey.referralSummaryConfig.verifiedCenterGuidanceHi,
      citizenNextStepsEn: input.journey.referralSummaryConfig.citizenNextStepsEn,
      citizenNextStepsHi: input.journey.referralSummaryConfig.citizenNextStepsHi,
    },
  };
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderPrintableCaseFileHtml(payload: CaseFileStructuredPayload): string {
  const factRows = payload.confirmedFacts
    .map(
      (f) =>
        `<tr><td>${escapeHtml(f.slotKey)}</td><td>${escapeHtml(String(f.value))}</td><td>Confirmed in conversation</td></tr>`,
    )
    .join('');

  const checklistRows = payload.checklist
    .map(
      (c) =>
        `<tr><td>${escapeHtml(c.titleEn)}<br/><small>${escapeHtml(c.titleHi)}</small></td><td><strong>${escapeHtml(c.status)}</strong></td><td>${escapeHtml(c.evidenceCategory)}</td><td>${escapeHtml(c.sourceId)} (${escapeHtml(c.pageOrSection)})</td></tr>`,
    )
    .join('');

  const stepsList = payload.referralGuidance.citizenNextStepsEn
    .map((s) => `<li>${escapeHtml(s)}</li>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>MandiSaathi Service-Readiness Case File — ${escapeHtml(payload.caseReference)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f2419; max-width: 840px; margin: 24px auto; padding: 0 16px; line-height: 1.5; }
    .banner { background: #fef3c7; border: 1px solid #d97706; padding: 12px 16px; border-radius: 8px; margin-bottom: 16px; }
    .meta { font-size: 13px; color: #466052; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0 24px; font-size: 14px; }
    th, td { border: 1px solid #d1dfd6; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #eaf1ec; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="banner">
    <strong>Important Notice (${escapeHtml(payload.packScope)}):</strong> ${escapeHtml(payload.disclaimerText)}
  </div>
  <h1>Citizen Service-Readiness Case File: ${escapeHtml(payload.caseReference)}</h1>
  <div class="meta">
    Generated: ${escapeHtml(payload.generatedAt)} |
    Journey: ${escapeHtml(payload.pinnedMetadata.journeyCode)} (${escapeHtml(payload.pinnedMetadata.journeyVersion)}) |
    Pack: ${escapeHtml(payload.pinnedMetadata.knowledgePackVersion)} |
    Status: <strong>${escapeHtml(payload.readinessStatus)}</strong>
  </div>
  <p><em>${escapeHtml(payload.readinessScopeNoteEn)}</em></p>
  <h2>Confirmed Conversational Facts</h2>
  <table><thead><tr><th>Field</th><th>Value</th><th>Provenance</th></tr></thead><tbody>${factRows || '<tr><td colspan="3">None recorded</td></tr>'}</tbody></table>
  <h2>Document Readiness Checklist</h2>
  <table><thead><tr><th>Requirement</th><th>Status</th><th>Evidence Basis</th><th>Source Reference</th></tr></thead><tbody>${checklistRows}</tbody></table>
  <h2>Citizen-Ready Next Steps (Not an Official Submission)</h2>
  <p>${escapeHtml(payload.referralGuidance.verifiedCenterGuidanceEn)}</p>
  <ol>${stepsList}</ol>
</body>
</html>`;
}
