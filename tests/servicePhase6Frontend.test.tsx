// @vitest-environment jsdom
import React from 'react';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AstryxRootProvider } from '../frontend/src/components/AstryxRootProvider';
import { LanguageProvider } from '../frontend/src/context/LanguageContext';
import { ThemeProvider } from '../frontend/src/context/ThemeContext';
import { NetworkProvider } from '../frontend/src/context/NetworkContext';
import { ServiceNavigator } from '../frontend/src/pages/ServiceNavigator';
import { Settings } from '../frontend/src/pages/Settings';
import { Home } from '../frontend/src/pages/Home';
import { setStoredActiveSessionId } from '../frontend/src/utils/serviceOfflineDrafts';
import { VoiceTranscriptConfirmBar } from '../frontend/src/components/service/VoiceTranscriptConfirmBar';
import { ReadinessChecklistPanel } from '../frontend/src/components/service/ReadinessChecklistPanel';
import { CaseFileAndReferralView } from '../frontend/src/components/service/CaseFileAndReferralView';
import type { ServiceSessionSnapshot } from '../frontend/src/types/service';

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <LanguageProvider>
          <NetworkProvider>
            <MemoryRouter>
              <AstryxRootProvider>{ui}</AstryxRootProvider>
            </MemoryRouter>
          </NetworkProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const sampleSnapshot: ServiceSessionSnapshot = {
  sessionPublicId: 'svc-sess-demo-1',
  journeyCode: 'DEV_FARMER_PROCUREMENT_REGISTRATION',
  journeyVersion: '1.0.0-dev',
  knowledgePackId: 1,
  knowledgePackVersion: '1.0.0-dev',
  ruleVersion: '1.0.0-dev',
  sourceDocVersions: [
    { sourceId: 'DEV_PROC_DOC_01', version: '1.0.0', documentTitle: 'Procurement Guide' },
  ],
  packScope: 'DEVELOPMENT_DEMO',
  disclaimer: 'Demo navigator disclaimer',
  disclaimerHi: 'डेमो अस्वीकरण',
  language: 'en',
  currentStage: 'USER_CONFIRMATION',
  selectedPathwayCode: 'STANDARD_PORTAL',
  version: 4,
  collectedFacts: {
    has_aadhaar_linked: {
      value: true,
      provenance: 'CONFIRMED_CONVERSATIONAL',
      confirmedAt: '2026-12-18T10:00:00.000Z',
      sourceTurnNumber: 1,
    },
    land_area_acres: {
      value: 2.5,
      provenance: 'CITIZEN_REPORTED',
      confirmedAt: null,
      sourceTurnNumber: 2,
    },
  },
  readinessSummary: {
    readinessStatus: 'MISSING_REQUIRED_INFO',
    readinessScopeNoteEn: 'Preparation summary based on your answers — not government verified.',
    readinessScopeNoteHi: 'स्व-घोषित सारांश',
    checklist: [
      {
        docCode: 'DOC_AADHAAR',
        titleEn: 'Aadhaar Linkage Confirmation',
        titleHi: 'आधार लिंक पुष्टि',
        requirementType: 'MANDATORY',
        status: 'PROVIDED',
        evidenceCategory: 'CONFIRMED_CONVERSATIONAL',
        sourceId: 'DEV_PROC_DOC_01',
        pageOrSection: 'Sec 2.1',
        guidanceEn: 'Keep Aadhaar number ready at CSC; never share number in chat.',
        guidanceHi: 'आधार नंबर साथ रखें।',
      },
      {
        docCode: 'DOC_BANK_PASSBOOK',
        titleEn: 'Active Bank Passbook',
        titleHi: 'बैंक पासबुक',
        requirementType: 'MANDATORY',
        status: 'MISSING',
        evidenceCategory: 'MISSING',
        sourceId: 'DEV_PROC_DOC_01',
        pageOrSection: 'Sec 2.3',
        guidanceEn: 'Carry cancelled cheque or passbook.',
        guidanceHi: 'पासबुक साथ रखें।',
      },
    ],
    citizenReportedFacts: [{ slotKey: 'land_area_acres', value: 2.5 }],
    confirmedFacts: [
      {
        slotKey: 'has_aadhaar_linked',
        value: true,
        confirmedAt: '2026-12-18T10:00:00.000Z',
      },
    ],
    sourceBackedRequirements: [],
    missingItems: [
      {
        code: 'DOC_BANK_PASSBOOK',
        titleEn: 'Active Bank Passbook',
        titleHi: 'बैंक पासबुक',
        guidanceEn: 'Carry cancelled cheque or passbook.',
        guidanceHi: 'पासबुक साथ रखें।',
      },
    ],
    unresolvedItems: [],
    independentlyVerifiedItems: [],
  },
  nextPromptSlot: null,
  uncertaintyFlag: false,
  uncertaintyReason: null,
  turnCount: 1,
  turns: [
    {
      turnNumber: 1,
      inputMode: 'VOICE_CONFIRMED',
      redactedUserText: 'Mera aadhaar linked hai',
      providerConfidence: null,
      confirmedAt: '2026-12-18T10:00:00.000Z',
      stageBefore: 'INFO_COLLECTION',
      stageAfter: 'USER_CONFIRMATION',
      assistantMessage: 'Noted Aadhaar status; please confirm bank passbook availability.',
      claimVerifications: [],
      citations: [
        {
          sourceId: 'DEV_PROC_DOC_01',
          documentTitle: 'Procurement Guide',
          version: '1.0.0',
          pageOrSection: 'Sec 2.1',
          relevantText: 'Farmer must carry Aadhaar and linked active bank account passbook.',
          packScope: 'DEVELOPMENT_DEMO',
        },
      ],
      latencyMs: 120,
      createdAt: '2026-12-18T10:00:00.000Z',
    },
  ],
  latestCaseFileRef: null,
  latestEscalationRef: null,
  expiresAt: '2026-12-19T10:00:00.000Z',
  revokedAt: null,
  retentionExpiresAt: '2027-01-18T10:00:00.000Z',
  createdAt: '2026-12-18T09:55:00.000Z',
  updatedAt: '2026-12-18T10:00:00.000Z',
};

describe('Phase 6: Citizen Service Navigator Redesigned Frontend Components', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('mandisaathi_lang', 'en');
    vi.restoreAllMocks();
  });

  it('shows honest disabled notice when SERVICE_NAVIGATOR_ENABLED is false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: 'UP',
            timestamp: '2026-12-18T10:00:00.000Z',
            version: '1.0.0',
            environment: 'test',
            services: {
              database: { status: 'UP', type: 'postgresql' },
              serviceNavigator: {
                enabled: false,
                allowDevDemoJourney: false,
                geminiNluConfigured: false,
              },
            },
          }),
          { status: 200 },
        ),
      ),
    );

    renderWithProviders(<ServiceNavigator />);
    await waitFor(() => {
      expect(screen.getByTestId('service-feature-disabled')).toBeInTheDocument();
    });
    expect(screen.getByText(/SERVICE_NAVIGATOR_ENABLED is disabled/i)).toBeInTheDocument();
  });

  it('VoiceTranscriptConfirmBar hides technical confidence jargon, shows friendly PII notice, and requires explicit confirmation', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onDiscard = vi.fn();

    renderWithProviders(
      <VoiceTranscriptConfirmBar
        draft={{
          draftId: 'draft-token-123',
          transcript: 'Mera aadhaar [REDACTED_AADHAAR] link hai aur zameen 2 acre hai',
          hadPiiRedactions: true,
          redactionCategories: ['AADHAAR'],
          providerConfidence: null,
          detectedLanguage: 'hi-IN',
          sttLatencyMs: 210,
          ambiguityDetected: false,
          ambiguityReason: null,
          requiresUserConfirmation: true,
          privacyNotice: 'Voice audio processed in RAM and never stored.',
        }}
        isSubmitting={false}
        isOnline={true}
        onConfirmAndSend={onConfirm}
        onDiscard={onDiscard}
      />,
    );

    expect(screen.getByTestId('voice-transcript-confirm-bar')).toBeInTheDocument();
    expect(screen.getByText(/Aadhaar \/ ID number/i)).toBeInTheDocument();
    expect(screen.queryByText(/STT Provider Confidence/i)).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();

    const textarea = screen.getByTestId('voice-draft-textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, {
      target: { value: 'Mera aadhaar link hai aur zameen 3 acre hai' },
    });
    fireEvent.click(screen.getByTestId('confirm-voice-draft-btn'));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith('Mera aadhaar link hai aur zameen 3 acre hai');
    });
  });

  it('ReadinessChecklistPanel displays friendly status labels without raw backend enums and opens collapsible citations', () => {
    renderWithProviders(
      <ReadinessChecklistPanel
        session={sampleSnapshot}
        intakeSlots={[
          {
            slotKey: 'has_aadhaar_linked',
            labelEn: 'Aadhaar Linked',
            labelHi: 'आधार लिंक',
            promptEn: 'Is Aadhaar linked?',
            promptHi: 'क्या आधार जुड़ा है?',
            valueType: 'boolean',
            required: true,
          },
        ]}
        isSubmitting={false}
        onPatchFacts={vi.fn().mockResolvedValue(true)}
      />,
    );

    expect(screen.getByText(/Step 4 of 5/i)).toBeInTheDocument();
    expect(screen.getByText(/Details or documents still needed/i)).toBeInTheDocument();
    expect(screen.getByText(/Available, according to your answer/i)).toBeInTheDocument();
    expect(screen.getByText(/^Still needed$/i)).toBeInTheDocument();

    // Ensure raw backend enums never leak into citizen-facing UI
    expect(screen.queryByText(/USER_CONFIRMATION/)).not.toBeInTheDocument();
    expect(screen.queryByText(/MISSING_REQUIRED_INFO/)).not.toBeInTheDocument();
    expect(screen.queryByText(/SELF_REPORTED_READY_FOR_SUBMISSION/)).not.toBeInTheDocument();
    expect(screen.queryByText(/CONFIRMED_CONVERSATIONAL/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('toggle-citations-drawer'));
    const drawer = screen.getByTestId('citations-drawer-content');
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByText(/DEV_PROC_DOC_01/)).toBeInTheDocument();
  });

  it('CaseFileAndReferralView omits destructive delete/revoke controls and handles offline draft conflicts cleanly', () => {
    const onDiscardDraft = vi.fn();

    renderWithProviders(
      <CaseFileAndReferralView
        session={sampleSnapshot}
        caseFile={null}
        referral={null}
        isSubmitting={false}
        isOnline={true}
        localDraft={{
          sessionPublicId: sampleSnapshot.sessionPublicId,
          baseSessionVersion: 2,
          noteText: 'Offline note saved before server progressed to v4',
          updatedAt: '2026-12-18T09:58:00.000Z',
        }}
        draftHasConflict={true}
        composerText="New unsent note"
        onGenerateCaseFile={vi.fn().mockResolvedValue(null)}
        onEscalate={vi.fn().mockResolvedValue(null)}
        onSaveOfflineDraft={vi.fn()}
        onApplyOfflineDraft={vi.fn()}
        onDiscardOfflineDraft={onDiscardDraft}
      />,
    );

    expect(screen.getByTestId('draft-conflict-warning')).toBeInTheDocument();
    expect(screen.getByTestId('manage-privacy-settings-link')).toHaveAttribute(
      'href',
      '/settings#service-privacy',
    );
    expect(screen.queryByTestId('delete-session-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('revoke-session-btn')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('discard-offline-draft-btn'));
    expect(onDiscardDraft).toHaveBeenCalledTimes(1);
  });

  it('Settings hosts Citizen Service Session Privacy revoke & permanent deletion controls cleanly', () => {
    setStoredActiveSessionId('svc-sess-demo-1');
    renderWithProviders(<Settings />);

    const privacySection = screen.getByTestId('service-privacy-settings');
    expect(privacySection).toBeInTheDocument();
    expect(within(privacySection).getByTestId('revoke-session-btn')).toBeInTheDocument();
    expect(within(privacySection).getByTestId('delete-session-btn')).toBeInTheDocument();
  });

  it('Home exposes prominent voice-first Citizen Service Navigator entry banner', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('[]', { status: 200 })),
    );
    renderWithProviders(<Home />);
    const entry = await screen.findByTestId('home-service-navigator-entry');
    expect(entry).toBeInTheDocument();
    expect(screen.getByTestId('home-open-service-navigator-link')).toHaveAttribute('href', '/service');
  });

  it('ServiceNavigator displays clean friendly journey workspace, hides raw enums, and generates printable Case Summary link', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/health')) {
        return new Response(
          JSON.stringify({
            status: 'UP',
            timestamp: '2026-12-18T10:00:00.000Z',
            version: '1.0.0',
            environment: 'test',
            services: {
              database: { status: 'UP', type: 'postgresql' },
              serviceNavigator: {
                enabled: true,
                allowDevDemoJourney: true,
                geminiNluConfigured: false,
              },
            },
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/api/v1/service/journeys')) {
        return new Response(
          JSON.stringify({
            allowDevDemoJourney: true,
            journeys: [
              {
                journeyCode: 'DEV_FARMER_PROCUREMENT_REGISTRATION',
                version: '1.0.0-dev',
                packScope: 'DEVELOPMENT_DEMO',
                lifecycleStatus: 'APPROVED_PUBLISHED',
                titleEn: 'Demo Crop Procurement Readiness',
                titleHi: 'डेमो फसल खरीद तैयारी',
                descriptionEn: 'Demo guide',
                descriptionHi: 'डेमो मार्गदर्शक',
                ruleVersion: '1.0.0-dev',
                disclaimerEn: 'Demo disclaimer',
                disclaimerHi: 'डेमो अस्वीकरण',
                intakeSlots: [
                  {
                    slotKey: 'has_aadhaar_linked',
                    labelEn: 'Aadhaar Linked',
                    labelHi: 'आधार लिंक',
                    promptEn: 'Is Aadhaar linked?',
                    promptHi: 'क्या आधार जुड़ा है?',
                    valueType: 'boolean',
                    required: true,
                  },
                ],
                pathways: [],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/api/v1/service/sessions') && init?.method === 'POST') {
        return new Response(JSON.stringify({ snapshot: sampleSnapshot }), { status: 201 });
      }
      if (url.includes('/confirm') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            snapshot: {
              ...sampleSnapshot,
              version: 6,
              currentStage: 'CASE_FILE_GENERATED',
              latestCaseFileRef: 'CASE-2026-DEMO01',
            },
            replayedFromIdempotency: false,
            caseFile: {
              caseReference: 'CASE-2026-DEMO01',
              generatedAt: '2026-12-18T10:05:00.000Z',
              packScope: 'DEVELOPMENT_DEMO',
              pinnedMetadata: {
                journeyCode: sampleSnapshot.journeyCode,
                journeyVersion: sampleSnapshot.journeyVersion,
                knowledgePackVersion: sampleSnapshot.knowledgePackVersion,
                ruleVersion: sampleSnapshot.ruleVersion,
                sourceDocVersions: sampleSnapshot.sourceDocVersions,
              },
              readinessStatus: 'SELF_REPORTED_READY_FOR_SUBMISSION',
              readinessScopeNoteEn: 'Preparation summary based on your answers.',
              readinessScopeNoteHi: 'स्व-घोषित तैयारी सारांश।',
              disclaimerText: 'Not an official government portal.',
              selectedPathwayCode: 'STANDARD_PORTAL',
              citizenReportedFacts: [],
              confirmedFacts: [],
              sourceBackedRequirements: [],
              checklist: [],
              missingItems: [],
              unresolvedItems: [],
              independentlyVerifiedItems: [],
              citations: [],
              referralGuidance: {
                referralType: 'CITIZEN_READY_REFERRAL_SUMMARY',
                externalSubmissionVerified: false,
                disclaimerEn: 'Carry to authorized center.',
                disclaimerHi: 'अधिकृत केंद्र पर ले जाएं।',
                verifiedCenterGuidanceEn: 'Verify CSC locally.',
                verifiedCenterGuidanceHi: 'स्थानीय CSC जांचें।',
                citizenNextStepsEn: ['Carry passbook copy to authorized counter.'],
                citizenNextStepsHi: ['अधिकृत केंद्र पर पासबुक प्रति ले जाएं।'],
              },
            },
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);
    renderWithProviders(<ServiceNavigator />);

    await waitFor(() => {
      expect(screen.getByTestId('create-session-btn')).toBeInTheDocument();
    });
    expect(screen.getByTestId('dev-demo-banner')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('create-session-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('readiness-checklist-panel')).toBeInTheDocument();
    });
    expect(screen.getByText(/You \(Voice\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/VOICE_CONFIRMED/)).not.toBeInTheDocument();
    expect(screen.queryByText(/DEV_FARMER_PROCUREMENT_REGISTRATION/)).not.toBeInTheDocument();

    const genBtn = screen.getByTestId('generate-case-file-btn');
    expect(genBtn).toBeDisabled();
    fireEvent.click(screen.getByTestId('review-confirm-checkbox'));
    expect(genBtn).toBeEnabled();
    fireEvent.click(genBtn);
    await waitFor(() => {
      expect(screen.getByTestId('generated-case-file-card')).toBeInTheDocument();
    });
    expect(screen.getByText(/CASE-2026-DEMO01/)).toBeInTheDocument();
    expect(screen.queryByText(/externalSubmissionVerified/)).not.toBeInTheDocument();
    expect(screen.getByTestId('printable-case-link')).toHaveAttribute(
      'href',
      '/api/v1/service/cases/CASE-2026-DEMO01?format=printable',
    );
  });
});
