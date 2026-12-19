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
  originalRequest?: string | null;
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
  originalRequest?: string | null;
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
    originalRequest: input.originalRequest || null,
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

const HUMAN_SLOT_LABELS: Record<string, string> = {
  state: 'State',
  district: 'District',
  cropType: 'Crop',
  cultivatorType: 'Land Arrangement',
  hasAadhaarLinkedMobileReady: 'Aadhaar-linked mobile (OTP) ready',
  hasLandRecordCopyReady: 'Land record copy (Jamabandi / Khatauni) ready',
  hasOwnerConsentLeaseDocReady: 'Landowner consent / lease document ready',
  hasWrittenLeaseOrConsentReady: 'Written lease or consent ready',
  hasAadhaarSeededBankAccountReady: 'DBT / NPCI-seeded bank account ready',
};

function humanizeSlotKey(slotKey: string): string {
  if (HUMAN_SLOT_LABELS[slotKey]) return HUMAN_SLOT_LABELS[slotKey]!;
  return slotKey
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
}

function humanizeFactValue(val: unknown): string {
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  const raw = String(val ?? '');
  if (raw === 'OWNER') return 'My own land';
  if (raw === 'TENANT_LEASE') return 'Rented / leased land';
  if (raw === 'SHARECROPPER') return 'Sharecropped land';
  return raw.replace(/_/g, ' ');
}

function humanizePathwayCode(code: string | null): string {
  if (!code) return 'General service readiness pathway';
  if (code === 'OWNER_CULTIVATOR_MSP') return 'Land-owning farmer crop procurement readiness';
  if (code === 'TENANT_SHARECROPPER_MSP') return 'Tenant / sharecropper crop procurement readiness';
  return code
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
}

function humanizeReadinessStatus(status: ReadinessStatus): string {
  if (status === 'SELF_REPORTED_READY_FOR_SUBMISSION') {
    return 'Ready for review (based on your answers)';
  }
  if (status === 'ESCALATED_FOR_HUMAN_ASSISTANCE') {
    return 'Human assistance required';
  }
  if (status === 'REQUIRES_CLARIFICATION_OR_REVIEW') {
    return 'Requires clarification';
  }
  return 'Missing documents or details';
}

function humanizeChecklistStatus(status: string): string {
  if (status === 'PROVIDED') return 'Available, according to your answer';
  if (status === 'MISSING') return 'Still needed';
  if (status === 'NEEDS_CLARIFICATION') return 'Needs clarification';
  if (status === 'NOT_APPLICABLE') return 'Not required';
  return status.replace(/_/g, ' ');
}

function humanizeEvidenceCategory(category: string): string {
  if (category === 'CITIZEN_REPORTED' || category === 'CITIZEN_SELF_REPORTED') return 'According to your answer';
  if (category === 'CONFIRMED_CONVERSATIONAL') return 'Confirmed during conversation (not government-verified)';
  if (category === 'SOURCE_BACKED_REQUIREMENT') return 'Referenced in guide';
  if (category === 'INDEPENDENTLY_VERIFIED') return 'Independently verified';
  if (category === 'UNRESOLVED') return 'Unresolved / needs check';
  if (category === 'MISSING') return 'Missing';
  if (category === 'NOT_APPLICABLE') return 'Not applicable';
  return category.replace(/_/g, ' ');
}

export function renderPrintableCaseFileHtml(payload: CaseFileStructuredPayload): string {
  const isDemo = payload.packScope === 'DEVELOPMENT_DEMO';
  const packClassificationLabel = isDemo
    ? 'Demo Reference Pack (Non-Official Preview)'
    : 'Organizer-Approved Reference Pack';

  const docVersionMap = new Map(
    payload.pinnedMetadata.sourceDocVersions.map((d) => [d.sourceId, d.version]),
  );

  const factRows = payload.confirmedFacts
    .map(
      (f) =>
        `<tr><td>${escapeHtml(humanizeSlotKey(f.slotKey))}</td><td>${escapeHtml(humanizeFactValue(f.value))}</td><td>Confirmed by citizen (not government-verified)</td></tr>`,
    )
    .join('');

  const checklistRows = payload.checklist
    .map(
      (c) =>
        `<tr><td>${escapeHtml(c.titleEn)}<br/><small lang="hi">${escapeHtml(c.titleHi)}</small>${
          c.titlePa ? `<br/><small lang="pa">${escapeHtml(c.titlePa)}</small>` : ''
        }</td><td><strong>${escapeHtml(humanizeChecklistStatus(c.status))}</strong></td><td>${escapeHtml(
          humanizeEvidenceCategory(c.evidenceCategory),
        )}</td><td>${escapeHtml(c.sourceId)} · ${escapeHtml(c.pageOrSection)}</td></tr>`,
    )
    .join('');

  const citationRows = payload.citations
    .map(
      (c) =>
        `<tr><td><strong>${escapeHtml(c.documentTitle)}</strong><br/><small>${escapeHtml(c.sourceId)} (v${escapeHtml(
          docVersionMap.get(c.sourceId) || payload.pinnedMetadata.knowledgePackVersion,
        )})</small></td><td>${escapeHtml(c.pageOrSection)}</td><td>${escapeHtml(
          c.relevantText,
        )}</td><td>${escapeHtml(packClassificationLabel)}</td></tr>`,
    )
    .join('');

  const stepsList = payload.referralGuidance.citizenNextStepsEn
    .map((s) => `<li>${escapeHtml(s)}</li>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>MandiSaathi Service-Readiness Case File — ${escapeHtml(payload.caseReference)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body {
      font-family: 'Noto Sans Devanagari', 'Noto Sans Gurmukhi', 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #0f2419;
      max-width: 820px;
      margin: 20px auto;
      padding: 0 16px 32px;
      line-height: 1.5;
      font-size: 14px;
    }
    h1 { font-size: 22px; margin: 12px 0 8px; }
    h2 { font-size: 16px; margin: 20px 0 8px; border-bottom: 1px solid #d1dfd6; padding-bottom: 4px; }
    .banner {
      background: ${isDemo ? '#fef3c7' : '#eaf5ee'};
      border: 1px solid ${isDemo ? '#d97706' : '#1b5e3a'};
      padding: 12px 16px;
      border-radius: 8px;
      margin-bottom: 14px;
    }
    .meta { font-size: 12.5px; color: #365042; margin-bottom: 14px; }
    .actions { margin-bottom: 16px; }
    .print-btn {
      background: #14532d;
      color: #fff;
      border: none;
      padding: 8px 14px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 18px; font-size: 13px; table-layout: fixed; word-wrap: break-word; }
    th, td { border: 1px solid #d1dfd6; padding: 7px 9px; text-align: left; vertical-align: top; }
    th { background: #eaf1ec; font-weight: 600; }
    section, .banner, tr { break-inside: avoid; page-break-inside: avoid; }
    small { color: #466052; font-size: 11.5px; }
    @media print {
      body { margin: 0; padding: 0; max-width: 100%; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="actions no-print">
    <button type="button" class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="banner">
    <strong>Important Notice — ${escapeHtml(packClassificationLabel)}:</strong>
    ${escapeHtml(payload.disclaimerText)}
  </div>
  <h1>Citizen Service-Readiness Summary: ${escapeHtml(payload.caseReference)}</h1>
  <div class="meta">
    Prepared on: ${escapeHtml(payload.generatedAt.slice(0, 19).replace('T', ' '))} UTC |
    Service Pathway: <strong>${escapeHtml(humanizePathwayCode(payload.selectedPathwayCode))}</strong> |
    Journey Version: ${escapeHtml(payload.pinnedMetadata.journeyVersion)} |
    Reference Pack: ${escapeHtml(payload.pinnedMetadata.knowledgePackVersion)} |
    Status: <strong>${escapeHtml(humanizeReadinessStatus(payload.readinessStatus))}</strong>
  </div>
  ${
    payload.originalRequest
      ? `<section><h2>Original Citizen Request</h2><p>${escapeHtml(payload.originalRequest)}</p></section>`
      : ''
  }
  <p><em>${escapeHtml(payload.readinessScopeNoteEn)}</em></p>
  <p lang="hi"><small>${escapeHtml(payload.readinessScopeNoteHi)}</small></p>

  <section>
    <h2>Confirmed Details (According to Your Answers)</h2>
    <table>
      <thead><tr><th style="width:34%">Detail</th><th style="width:32%">Value</th><th style="width:34%">Verification Status</th></tr></thead>
      <tbody>${factRows || '<tr><td colspan="3">No confirmed details recorded yet.</td></tr>'}</tbody>
    </table>
  </section>

  <section>
    <h2>Document Readiness Checklist</h2>
    <table>
      <thead><tr><th style="width:32%">Requirement</th><th style="width:20%">Status</th><th style="width:22%">Basis</th><th style="width:26%">Reference</th></tr></thead>
      <tbody>${checklistRows}</tbody>
    </table>
  </section>

  ${
    payload.missingItems.length > 0 || payload.unresolvedItems.length > 0
      ? `<section>
    <h2>Missing Documents &amp; Unresolved Issues</h2>
    <ul>
      ${payload.missingItems
        .map((m) => `<li><strong>Still needed:</strong> ${escapeHtml(m.titleEn)} — ${escapeHtml(m.guidanceEn)}</li>`)
        .join('')}
      ${payload.unresolvedItems
        .map((u) => `<li><strong>Needs clarification:</strong> ${escapeHtml(u.titleEn)} — ${escapeHtml(u.reason)}</li>`)
        .join('')}
    </ul>
  </section>`
      : ''
  }

  ${
    payload.citations.length > 0
      ? `<section>
    <h2>${isDemo ? 'Demo Reference Sources' : 'Approved Reference Sources'}</h2>
    <table>
      <thead><tr><th style="width:26%">Document &amp; Version</th><th style="width:20%">Section</th><th style="width:36%">Excerpt</th><th style="width:18%">Classification</th></tr></thead>
      <tbody>${citationRows}</tbody>
    </table>
  </section>`
      : ''
  }

  <section>
    <h2>Next Steps (Not an Official Submission)</h2>
    <p>${escapeHtml(payload.referralGuidance.verifiedCenterGuidanceEn)}</p>
    <p lang="hi"><small>${escapeHtml(payload.referralGuidance.verifiedCenterGuidanceHi)}</small></p>
    <ol>${stepsList}</ol>
  </section>
</body>
</html>`;
}
