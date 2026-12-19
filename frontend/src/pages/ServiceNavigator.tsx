import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Microphone,
  StopCircle,
  PaperPlaneRight,
  WarningCircle,
  ArrowRight,
  PlusCircle,
  WifiSlash,
} from '@phosphor-icons/react';
import { useLanguage } from '../context/LanguageContext';
import { useHealthCapabilities } from '../hooks/useHealthCapabilities';
import { useServiceSession } from '../hooks/useServiceSession';
import { VoiceTranscriptConfirmBar } from '../components/service/VoiceTranscriptConfirmBar';
import { ReadinessChecklistPanel } from '../components/service/ReadinessChecklistPanel';
import { CaseFileAndReferralView } from '../components/service/CaseFileAndReferralView';
import { SimplifiedVoiceAssistant } from '../components/service/SimplifiedVoiceAssistant';
import { LoadingSpinner } from '../components/LoadingSpinner';

export const ServiceNavigator: React.FC = () => {
  const { language } = useLanguage();
  const [searchParams] = useSearchParams();
  const capabilities = useHealthCapabilities();
  const [uiMode, setUiMode] = useState<'standard' | 'simplified'>(() => {
    try {
      return localStorage.getItem('mandisaathi_service_ui_mode') === 'simplified' ? 'simplified' : 'standard';
    } catch {
      return 'standard';
    }
  });
  const toggleUiMode = (next: 'standard' | 'simplified') => {
    setUiMode(next);
    try {
      localStorage.setItem('mandisaathi_service_ui_mode', next);
    } catch {
      // Ignore storage failures
    }
  };

  const {
    journeys,
    selectedJourneyCode,
    setSelectedJourneyCode,
    session,
    caseFile,
    referral,
    isLoadingJourneys,
    isLoadingSession,
    isSubmittingTurn,
    micState,
    recordingSeconds,
    pendingVoiceDraft,
    composerText,
    setComposerText,
    lastError,
    setLastError,
    lastNotice,
    versionConflictNotice,
    localDraft,
    draftHasConflict,
    isOnline,
    startNewSession,
    resumeSessionById,
    startVoiceRecording,
    stopVoiceRecording,
    discardVoiceDraft,
    submitConfirmedText,
    patchFacts,
    confirmAndGenerateCaseFile,
    escalateSession,
    saveOfflineDraft,
    discardOfflineDraft,
    applyOfflineDraftToComposer,
  } = useServiceSession(capabilities.serviceNavigatorEnabled);

  const requestedSessionId = searchParams.get('session');
  useEffect(() => {
    if (
      capabilities.serviceNavigatorEnabled &&
      requestedSessionId &&
      session?.sessionPublicId !== requestedSessionId
    ) {
      void resumeSessionById(requestedSessionId);
    }
  }, [capabilities.serviceNavigatorEnabled, requestedSessionId, resumeSessionById, session?.sessionPublicId]);

  const copy =
    language === 'hi'
      ? {
          pageTitle: 'नागरिक सेवा मार्गदर्शक',
          pageSubtitle:
            'बोलकर या लिखकर अपनी सरकारी सेवा की तैयारी जांचें, दस्तावेज़ सूची बनाएं और आगे की राह जानें।',
          disabledTitle: 'नागरिक सेवा मार्गदर्शक अभी बंद है',
          disabledBody:
            'प्रशासक द्वारा SERVICE_NAVIGATOR_ENABLED चालू होने पर यह सुविधा उपलब्ध होगी। मंडी भाव और कृषि सेवाएं सामान्य रूप से सक्रिय हैं।',
          backHome: 'मंडी होम पर लौटें',
          demoBannerTitle: 'परीक्षण डेमो मार्गदर्शक (गैर-आधिकारिक)',
          demoBannerDesc:
            'यह प्रारंभिक परीक्षण सेवा यात्रा है। आधिकारिक EY Techathon 7.0 आयोजक सेवा पैक आने पर इसे बिना कोड बदले अपलोड किया जाएगा।',
          selectJourney: 'सेवा चुनें',
          startSessionBtn: 'नया सहायता सत्र शुरू करें',
          newSessionBtn: 'नया सत्र',
          noJourneys:
            'अभी कोई प्रकाशित सेवा यात्रा उपलब्ध नहीं है। आयोजक पैक अपलोड करें या डेमो यात्रा सक्षम करें।',
          conversationHeading: 'वार्तालाप एवं मार्गदर्शन',
          emptyChatPrompt: 'अपनी बात बोलें या नीचे हिंदी / पंजाबी / अंग्रेजी में लिखकर भेजें।',
          micStart: 'बोलकर बताएं',
          micStop: 'रिकॉर्डिंग रोकें',
          micTranscribing: 'आवाज़ लिखी जा रही है...',
          micPermissionDenied: 'माइक्रोफ़ोन की अनुमति बंद है — कृपया ब्राउज़र सेटिंग में अनुमति दें या नीचे टाइप करें।',
          composerPlaceholder: 'उदाहरण: मेरी दो हेक्टेयर ज़मीन है, आधार और बैंक खाता जुड़ा है...',
          sendBtn: 'भेजें',
          nextSuggestedPrompt: 'अगला प्रश्न:',
          disclaimerDefault:
            'यह एक सहायक मार्गदर्शक है, आधिकारिक सरकारी पोर्टल या पात्रता निर्णय प्राधिकारी नहीं।',
          offlineNotice:
            'इंटरनेट उपलब्ध नहीं है। लाइव वॉइस/चैट के लिए ऑनलाइन आएं या नीचे ऑफ़लाइन नोट सहेजें।',
          myCasesLink: 'मेरे सहेजे गए मामले',
          speakerVoice: 'आप (आवाज़ से)',
          speakerTyped: 'आप (लिखकर)',
          demoOptionTag: 'डेमो',
        }
      : language === 'pa'
      ? {
          pageTitle: 'ਨਾਗਰਿਕ ਸੇਵਾ ਮਾਰਗਦਰਸ਼ਕ',
          pageSubtitle:
            'ਬੋਲ ਕੇ ਜਾਂ ਲਿਖ ਕੇ ਆਪਣੀ ਸਰਕਾਰੀ ਸੇਵਾ ਦੀ ਤਿਆਰੀ ਜਾਂਚੋ, ਦਸਤਾਵੇਜ਼ ਸੂਚੀ ਬਣਾਓ ਅਤੇ ਅਗਲਾ ਕਦਮ ਜਾਣੋ।',
          disabledTitle: 'ਨਾਗਰਿਕ ਸੇਵਾ ਮਾਰਗਦਰਸ਼ਕ ਬੰਦ ਹੈ',
          disabledBody:
            'ਪ੍ਰਸ਼ਾਸਕ ਵੱਲੋਂ SERVICE_NAVIGATOR_ENABLED ਚਾਲੂ ਕਰਨ ਤੇ ਇਹ ਸੇਵਾ ਉਪਲਬਧ ਹੋਵੇਗੀ। ਮੰਡੀ ਭਾਅ ਆਮ ਵਾਂਗ ਕੰਮ ਕਰ ਰਹੇ ਹਨ।',
          backHome: 'ਮੰਡੀ ਹੋਮ ਤੇ ਵਾਪਸ ਜਾਓ',
          demoBannerTitle: 'ਟੈਸਟਿੰਗ ਡੈਮੋ ਮਾਰਗਦਰਸ਼ਕ',
          demoBannerDesc:
            'ਇਹ ਸਿਰਫ਼ ਟੈਸਟਿੰਗ ਸੇਵਾ ਯਾਤਰਾ ਹੈ। ਅਧਿਕਾਰਤ ਆਯੋਜਕ ਸੇਵਾ ਪੈਕ ਆਉਣ ਤੇ ਇਸਨੂੰ ਅਪਲੋਡ ਕੀਤਾ ਜਾਵੇਗਾ।',
          selectJourney: 'ਸੇਵਾ ਚੁਣੋ',
          startSessionBtn: 'ਨਵਾਂ ਸਹਾਇਤਾ ਸੈਸ਼ਨ ਸ਼ੁਰੂ ਕਰੋ',
          newSessionBtn: 'ਨਵਾਂ ਸੈਸ਼ਨ',
          noJourneys: 'ਹਾਲੇ ਕੋਈ ਪ੍ਰਕਾਸ਼ਿਤ ਸੇਵਾ ਯਾਤਰਾ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।',
          conversationHeading: 'ਗੱਲਬਾਤ ਅਤੇ ਮਾਰਗਦਰਸ਼ਨ',
          emptyChatPrompt: 'ਆਪਣੀ ਲੋੜ ਬੋਲ ਕੇ ਦੱਸੋ ਜਾਂ ਹੇਠਾਂ ਲਿਖ ਕੇ ਭੇਜੋ।',
          micStart: 'ਬੋਲ ਕੇ ਦੱਸੋ',
          micStop: 'ਰਿਕਾਰਡਿੰਗ ਰੋਕੋ',
          micTranscribing: 'ਆਵਾਜ਼ ਲਿਖੀ ਜਾ ਰਹੀ ਹੈ...',
          micPermissionDenied: 'ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ ਮਿਲੀ — ਕਿਰਪਾ ਕਰਕੇ ਹੇਠਾਂ ਟਾਈਪ ਕਰੋ।',
          composerPlaceholder: 'ਉਦਾਹਰਨ: ਮੇਰੇ ਕੋਲ 2 ਹੈਕਟੇਅਰ ਜ਼ਮੀਨ ਹੈ, ਆਧਾਰ ਤੇ ਬੈਂਕ ਖਾਤਾ ਜੁੜਿਆ ਹੈ...',
          sendBtn: 'ਭੇਜੋ',
          nextSuggestedPrompt: 'ਅਗਲਾ ਸਵਾਲ:',
          disclaimerDefault:
            'ਇਹ ਇੱਕ ਸਹਾਇਕ ਮਾਰਗਦਰਸ਼ਕ ਹੈ, ਸਰਕਾਰੀ ਪੋਰਟਲ ਜਾਂ ਫ਼ੈਸਲਾ ਅਧਿਕਾਰੀ ਨਹੀਂ।',
          offlineNotice:
            'ਇੰਟਰਨੈੱਟ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਲਾਈਵ ਗੱਲਬਾਤ ਲਈ ਆਨਲਾਈਨ ਆਓ ਜਾਂ ਡਰਾਫਟ ਸੰਭਾਲੋ।',
          myCasesLink: 'ਮੇਰੇ ਕੇਸ ਵੇਖੋ',
          speakerVoice: 'ਤੁਸੀਂ (ਆਵਾਜ਼)',
          speakerTyped: 'ਤੁਸੀਂ (ਲਿਖਤ)',
          demoOptionTag: 'ਡੈਮੋ',
        }
      : {
          pageTitle: 'Citizen Service Navigator',
          pageSubtitle:
            'Explain your need by voice or text to build a grounded document checklist, check what is missing, and prepare a center-ready summary.',
          disabledTitle: 'Citizen Service Navigator is Currently Disabled',
          disabledBody:
            'The feature flag SERVICE_NAVIGATOR_ENABLED is disabled on this environment. All existing mandi price and farmer tools remain active.',
          backHome: 'Back to Mandi Home',
          demoBannerTitle: 'Preview Demonstration Journey',
          demoBannerDesc:
            'This is an internal preview journey. When the official EY Techathon 7.0 organizer service pack is published, it replaces this preview automatically.',
          selectJourney: 'Choose a Public Service',
          startSessionBtn: 'Start Guided Help',
          newSessionBtn: 'New Session',
          noJourneys:
            'No published citizen service journeys are active yet. Upload an organizer pack or enable the preview journey.',
          conversationHeading: 'Guided Conversation',
          emptyChatPrompt: 'Tap Speak Answer or type your situation below to begin.',
          micStart: 'Speak Answer',
          micStop: 'Stop Recording',
          micTranscribing: 'Writing down your speech...',
          micPermissionDenied: 'Microphone permission is blocked — please allow mic access in your browser or type below.',
          composerPlaceholder: 'Example: I have 2 hectares in Punjab, Aadhaar linked and bank account active...',
          sendBtn: 'Send',
          nextSuggestedPrompt: 'Next Question:',
          disclaimerDefault:
            'Independent preparation helper — not an official government portal or approval authority.',
          offlineNotice:
            'You are currently offline. Live voice/chat replies are paused, but you can save local notes below.',
          myCasesLink: 'My Saved Cases',
          speakerVoice: 'You (Voice)',
          speakerTyped: 'You (Typed)',
          demoOptionTag: 'Preview',
        };

  if (capabilities.isLoading) {
    return <LoadingSpinner />;
  }

  if (!capabilities.serviceNavigatorEnabled) {
    return (
      <section
        data-testid="service-feature-disabled"
        className="max-w-2xl mx-auto my-8 rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-4 shadow-card"
      >
        <h1 className="font-display font-bold text-xl sm:text-2xl text-ink">{copy.disabledTitle}</h1>
        <p className="text-sm text-ink-muted leading-relaxed">{copy.disabledBody}</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-canopy text-white text-sm font-semibold hover:brightness-110 transition-all"
        >
          <span>{copy.backHome}</span>
          <ArrowRight weight="bold" className="w-4 h-4" />
        </Link>
      </section>
    );
  }

  const activeJourney = journeys.find(
    (j) => j.journeyCode === (session?.journeyCode || selectedJourneyCode),
  );
  const friendlyJourneyTitle = activeJourney
    ? language === 'hi'
      ? activeJourney.titleHi
      : language === 'pa' && activeJourney.titlePa
      ? activeJourney.titlePa
      : activeJourney.titleEn
    : copy.conversationHeading;

  const showDemoBanner =
    session?.packScope === 'DEVELOPMENT_DEMO' || activeJourney?.packScope === 'DEVELOPMENT_DEMO';

  const nextPromptText = session?.nextPromptSlot
    ? language === 'hi'
      ? session.nextPromptSlot.promptHi
      : language === 'pa' && session.nextPromptSlot.promptPa
      ? session.nextPromptSlot.promptPa
      : session.nextPromptSlot.promptEn
    : null;

  return (
    <div className="space-y-5 pb-10" data-testid="service-navigator-page">
      {/* Page Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1.5 max-w-3xl">
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-ink tracking-tight">
            {copy.pageTitle}
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">{copy.pageSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {session && (
            <button
              type="button"
              data-testid="toggle-ui-mode-btn"
              onClick={() => toggleUiMode(uiMode === 'simplified' ? 'standard' : 'simplified')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-canopy/35 bg-canopy-soft/60 text-xs sm:text-sm font-semibold text-canopy dark:text-canopy-bright inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {uiMode === 'simplified'
                ? language === 'hi'
                  ? 'पूरा विवरण'
                  : language === 'pa'
                  ? 'ਪੂਰਾ ਵੇਰਵਾ'
                  : 'Standard View'
                : language === 'hi'
                ? 'सरल आवाज़ मोड'
                : language === 'pa'
                ? 'ਆਸਾਨ ਆਵਾਜ਼ ਮੋਡ'
                : 'Simplified Voice Mode'}
            </button>
          )}
          <Link
            to="/cases"
            data-testid="link-my-cases"
            className="min-h-[44px] px-4 py-2 rounded-xl border border-line-strong bg-surface hover:bg-surface-subtle text-xs sm:text-sm font-semibold text-ink inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>{copy.myCasesLink}</span>
            <ArrowRight weight="bold" className="w-4 h-4" />
          </Link>
          {session && (
            <button
              type="button"
              data-testid="start-new-session-btn"
              onClick={() => void startNewSession()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-canopy text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 whitespace-nowrap"
            >
              <PlusCircle weight="bold" className="w-4 h-4" />
              <span>{copy.newSessionBtn}</span>
            </button>
          )}
        </div>
      </header>

      {/* Non-sticky Demo Banner (only when DEVELOPMENT_DEMO pack is active) */}
      {showDemoBanner && (
        <aside
          data-testid="dev-demo-banner"
          className="rounded-2xl border border-saffron/35 bg-saffron-soft/75 px-4 py-3 text-xs space-y-1"
        >
          <div className="font-semibold text-saffron-text">{copy.demoBannerTitle}</div>
          <p className="text-ink-muted leading-relaxed">{copy.demoBannerDesc}</p>
        </aside>
      )}

      {/* Offline Banner */}
      {!isOnline && (
        <div
          data-testid="service-offline-banner"
          className="rounded-2xl border border-line-strong bg-surface-subtle px-4 py-3 flex items-center gap-2.5 text-xs text-ink"
        >
          <WifiSlash weight="bold" className="w-4 h-4 text-saffron-text shrink-0" />
          <span>{copy.offlineNotice}</span>
        </div>
      )}

      {/* Errors / Conflict / Status Notices */}
      {versionConflictNotice && (
        <div
          data-testid="version-conflict-alert"
          role="alert"
          className="rounded-2xl border border-saffron/45 bg-saffron-soft px-4 py-3 text-xs text-saffron-text font-medium"
        >
          {versionConflictNotice}
        </div>
      )}

      {lastError && (
        <div
          data-testid="service-error-alert"
          role="alert"
          className="rounded-2xl border border-danger/35 bg-danger-soft px-4 py-3 flex items-start justify-between gap-3 text-xs text-danger"
        >
          <span className="flex items-start gap-2">
            <WarningCircle weight="duotone" className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{lastError}</span>
          </span>
          <button
            type="button"
            onClick={() => setLastError(null)}
            className="min-h-[32px] px-2 text-xs font-semibold underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {lastNotice && !lastError && (
        <div className="rounded-2xl border border-line bg-canopy-soft/60 px-4 py-2.5 text-xs text-canopy dark:text-canopy-bright font-medium">
          {lastNotice}
        </div>
      )}

      {/* Session Starter if no active session yet */}
      {!session && (
        <section
          data-testid="service-journey-selector"
          className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4 shadow-card max-w-3xl"
        >
          {isLoadingJourneys || isLoadingSession ? (
            <LoadingSpinner />
          ) : journeys.length === 0 ? (
            <p className="text-sm text-ink-muted">{copy.noJourneys}</p>
          ) : (
            <>
              <div className="space-y-1.5">
                <label htmlFor="journey-select" className="block text-sm font-semibold text-ink">
                  {copy.selectJourney}
                </label>
                <select
                  id="journey-select"
                  data-testid="journey-select"
                  value={selectedJourneyCode}
                  onChange={(e) => setSelectedJourneyCode(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-line-strong bg-canvas px-3.5 text-sm text-ink"
                >
                  {journeys.map((j) => {
                    const label =
                      language === 'hi'
                        ? j.titleHi
                        : language === 'pa' && j.titlePa
                        ? j.titlePa
                        : j.titleEn;
                    return (
                      <option key={`${j.journeyCode}:${j.version}`} value={j.journeyCode}>
                        {j.packScope === 'DEVELOPMENT_DEMO' ? `${label} (${copy.demoOptionTag})` : label}
                      </option>
                    );
                  })}
                </select>
              </div>

              {activeJourney && (
                <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                  {language === 'hi' ? activeJourney.descriptionHi : activeJourney.descriptionEn}
                </p>
              )}

              <button
                type="button"
                data-testid="create-session-btn"
                disabled={!selectedJourneyCode || !isOnline}
                onClick={() => void startNewSession(selectedJourneyCode)}
                className="min-h-[48px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-canopy hover:brightness-110 text-white text-sm font-semibold transition-all cursor-pointer disabled:opacity-50"
              >
                {copy.startSessionBtn}
              </button>
            </>
          )}
        </section>
      )}

      {/* Simplified Voice Assistance Mode (accessible single-question flow) */}
      {session && uiMode === 'simplified' && (
        <SimplifiedVoiceAssistant
          session={session}
          nextPromptText={nextPromptText}
          isSubmitting={isSubmittingTurn}
          isOnline={isOnline}
          micState={micState}
          recordingSeconds={recordingSeconds}
          pendingVoiceDraft={pendingVoiceDraft}
          composerText={composerText}
          onComposerChange={setComposerText}
          onStartVoice={() => void startVoiceRecording()}
          onStopVoice={stopVoiceRecording}
          onDiscardVoiceDraft={discardVoiceDraft}
          onSubmitText={async (text, opts) => {
            await submitConfirmedText(text, opts);
            return true;
          }}
          onPatchFacts={async (updates) => Boolean(await patchFacts(updates))}
          onOpenStandardMode={() => toggleUiMode('standard')}
          onNeedHelp={async () => Boolean(await escalateSession('Citizen requested helpdesk assistance from Simplified Voice Mode', ''))}
        />
      )}

      {/* Active Two-Column Navigation Workspace */}
      {session && uiMode === 'standard' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Conversation + Progressive 1-Question Focus + Thumb-Zone Composer */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 flex-1 flex flex-col gap-4 shadow-subtle">
              <div className="border-b border-line pb-3 space-y-1">
                <h2 className="font-display font-semibold text-base sm:text-lg text-ink">
                  {friendlyJourneyTitle}
                </h2>
                {!showDemoBanner && (
                  <p className="text-xs text-ink-muted">
                    {language === 'hi' ? session.disclaimerHi : session.disclaimer || copy.disclaimerDefault}
                  </p>
                )}
              </div>

              {/* Conversation Turns */}
              <div
                data-testid="conversation-turns-list"
                aria-live="polite"
                className="space-y-3 min-h-[200px] max-h-[480px] overflow-y-auto pr-1"
              >
                {session.turns.length === 0 ? (
                  <div className="rounded-xl border border-line bg-canvas/50 p-4 text-sm text-ink-muted">
                    {copy.emptyChatPrompt}
                  </div>
                ) : (
                  session.turns.map((turn) => (
                    <div key={turn.turnNumber} className="space-y-2">
                      <div className="rounded-xl bg-canopy-soft/75 border border-line p-3 text-sm text-ink ml-auto max-w-[92%]">
                        <div className="text-[11px] font-medium text-ink-muted mb-1">
                          {turn.inputMode.startsWith('VOICE') ? copy.speakerVoice : copy.speakerTyped}
                        </div>
                        <p className="whitespace-pre-wrap">{turn.redactedUserText}</p>
                      </div>

                      <div className="rounded-xl bg-surface-subtle border border-line p-3.5 text-sm text-ink mr-auto max-w-[95%] space-y-1.5">
                        <p className="whitespace-pre-wrap leading-relaxed">{turn.assistantMessage}</p>
                        {turn.citations.length > 0 && (
                          <div className="text-[11px] text-ink-muted pt-1.5 border-t border-line">
                            {turn.citations
                              .slice(0, 2)
                              .map((c) => `${c.documentTitle} · ${c.pageOrSection}`)
                              .join(' | ')}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Progressive 1-Question Focus Prompt */}
              {nextPromptText && (
                <div
                  data-testid="active-next-question"
                  className="rounded-xl border-2 border-canopy/30 bg-canopy-soft/45 px-4 py-3 text-sm space-y-0.5"
                >
                  <span className="text-xs font-semibold text-canopy dark:text-canopy-bright block">
                    {copy.nextSuggestedPrompt}
                  </span>
                  <p className="font-medium text-ink leading-snug">{nextPromptText}</p>
                </div>
              )}

              {/* Mandatory Voice Draft Confirmation Bar (never auto-commits) */}
              {pendingVoiceDraft && (
                <VoiceTranscriptConfirmBar
                  draft={pendingVoiceDraft}
                  isSubmitting={isSubmittingTurn}
                  isOnline={isOnline}
                  onConfirmAndSend={async (edited) => {
                    await submitConfirmedText(edited, { fromVoiceDraft: true, generateTts: true });
                  }}
                  onDiscard={discardVoiceDraft}
                />
              )}

              {micState === 'permission_denied' && (
                <p className="text-xs text-danger font-medium">{copy.micPermissionDenied}</p>
              )}

              {/* Voice-First Primary Control + Secondary Text Composer (Thumb-Zone Friendly) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitConfirmedText(composerText);
                }}
                className="space-y-3 border-t border-line pt-3"
              >
                {/* Prominent Voice Primary Action */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  {micState === 'recording' ? (
                    <button
                      type="button"
                      data-testid="service-mic-stop-btn"
                      onClick={stopVoiceRecording}
                      className="min-h-[52px] w-full sm:flex-1 px-5 py-2.5 rounded-xl bg-danger text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap shadow-subtle"
                    >
                      <StopCircle weight="fill" className="w-5 h-5" />
                      <span className="tnum">
                        {copy.micStop} ({recordingSeconds}s)
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="service-mic-start-btn"
                      disabled={!isOnline || isSubmittingTurn || micState === 'transcribing'}
                      onClick={() => void startVoiceRecording()}
                      className="min-h-[52px] w-full sm:flex-1 px-5 py-2.5 rounded-xl bg-canopy hover:brightness-110 text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-subtle"
                    >
                      <Microphone weight="fill" className="w-5 h-5" />
                      <span>
                        {micState === 'transcribing' ? copy.micTranscribing : copy.micStart}
                      </span>
                    </button>
                  )}
                </div>

                {/* Secondary Text Input Fallback */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    data-testid="service-text-input"
                    aria-label={copy.composerPlaceholder}
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    placeholder={copy.composerPlaceholder}
                    disabled={isSubmittingTurn}
                    className="flex-1 min-w-0 min-h-[46px] rounded-xl border border-line-strong bg-canvas px-4 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-canopy-bright"
                  />

                  <button
                    type="submit"
                    data-testid="service-send-btn"
                    disabled={!isOnline || isSubmittingTurn || !composerText.trim()}
                    className="min-h-[46px] px-4 py-2 rounded-xl border border-canopy bg-canopy-soft text-canopy dark:text-canopy-bright text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <span>{copy.sendBtn}</span>
                    <PaperPlaneRight weight="bold" className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Right Column: Friendly Checklist + Citations + Prepared Summary & Draft */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <ReadinessChecklistPanel
              session={session}
              intakeSlots={activeJourney?.intakeSlots || []}
              isSubmitting={isSubmittingTurn}
              onPatchFacts={patchFacts}
            />

            <CaseFileAndReferralView
              session={session}
              caseFile={caseFile}
              referral={referral}
              isSubmitting={isSubmittingTurn}
              isOnline={isOnline}
              localDraft={localDraft}
              draftHasConflict={draftHasConflict}
              composerText={composerText}
              onGenerateCaseFile={confirmAndGenerateCaseFile}
              onEscalate={escalateSession}
              onSaveOfflineDraft={saveOfflineDraft}
              onApplyOfflineDraft={applyOfflineDraftToComposer}
              onDiscardOfflineDraft={discardOfflineDraft}
            />
          </div>
        </div>
      )}
    </div>
  );
};
