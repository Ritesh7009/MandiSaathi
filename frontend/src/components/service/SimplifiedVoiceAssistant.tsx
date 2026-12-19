import React, { useState } from 'react';
import {
  Microphone,
  StopCircle,
  SpeakerHigh,
  SpeakerSlash,
  PaperPlaneRight,
  Lifebuoy,
  CheckCircle,
  WarningCircle,
  ArrowCounterClockwise,
} from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';
import type { ServiceSessionSnapshot, VoiceDraftDto } from '../../types/service';
import { formatFriendlyStageStep } from './ReadinessChecklistPanel';
import { VoiceTranscriptConfirmBar } from './VoiceTranscriptConfirmBar';

interface SimplifiedVoiceAssistantProps {
  session: ServiceSessionSnapshot;
  nextPromptText: string | null;
  isSubmitting: boolean;
  isOnline: boolean;
  micState: string;
  recordingSeconds: number;
  pendingVoiceDraft: VoiceDraftDto | null;
  composerText: string;
  onComposerChange: (val: string) => void;
  onStartVoice: () => void;
  onStopVoice: () => void;
  onDiscardVoiceDraft: () => void;
  onSubmitText: (text: string, opts?: { fromVoiceDraft?: boolean; generateTts?: boolean }) => Promise<boolean>;
  onPatchFacts: (updates: Record<string, string | number | boolean>) => Promise<boolean>;
  onOpenStandardMode: () => void;
  onNeedHelp: () => Promise<boolean>;
}

function speakTextSafely(text: string, lang: string, onEnd: () => void) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onEnd();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'hi' ? 'hi-IN' : lang === 'pa' ? 'pa-IN' : 'en-IN';
    utter.onend = onEnd;
    utter.onerror = onEnd;
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd();
  }
}

export const SimplifiedVoiceAssistant: React.FC<SimplifiedVoiceAssistantProps> = ({
  session,
  nextPromptText,
  isSubmitting,
  isOnline,
  micState,
  recordingSeconds,
  pendingVoiceDraft,
  composerText,
  onComposerChange,
  onStartVoice,
  onStopVoice,
  onDiscardVoiceDraft,
  onSubmitText,
  onPatchFacts,
  onOpenStandardMode,
  onNeedHelp,
}) => {
  const { language } = useLanguage();
  const [isSpeaking, setIsSpeaking] = useState(false);

  const stepNum = formatFriendlyStageStep(session.currentStage);
  const slot = session.nextPromptSlot;
  const checklist = session.readinessSummary.checklist;
  const missingItems = checklist.filter((i) => i.status === 'MISSING' || i.status === 'NEEDS_CLARIFICATION');

  const copy =
    language === 'hi'
      ? {
          stepOf: (n: number) => `चरण ${n} / 5`,
          hearQuestion: 'सवाल सुनें',
          stopAudio: 'आवाज़ रोकें',
          micStart: 'बोलकर जवाब दें',
          micStop: 'रोकें',
          micTranscribing: 'लिखा जा रहा है...',
          hearChecklist: 'दस्तावेज़ सूची सुनें',
          needHelp: 'मदद चाहिए',
          switchStandard: 'पूरा विवरण देखें',
          textPlaceholder: 'या यहाँ लिखें...',
          send: 'भेजें',
          allReady: 'आपके सभी जरूरी विवरण मिल गए हैं। अब पूरा विवरण देखकर सारांश बनाएं।',
          ownLand: 'मेरी अपनी ज़मीन',
          rentedLand: 'किराए / ठेके / बटाई की ज़मीन',
          yes: 'हाँ',
          no: 'नहीं',
          stillNeededTitle: 'बाकी दस्तावेज़:',
          authorityNote: 'यह सहायक मार्गदर्शक है — अंतिम सरकारी निर्णय अधिकारी ही लेते हैं।',
          goReview: 'समीक्षा और सारांश पर जाएं',
        }
      : language === 'pa'
      ? {
          stepOf: (n: number) => `ਪੜਾਅ ${n} / 5`,
          hearQuestion: 'ਸਵਾਲ ਸੁਣੋ',
          stopAudio: 'ਆਵਾਜ਼ ਰੋਕੋ',
          micStart: 'ਬੋਲ ਕੇ ਜਵਾਬ ਦਿਓ',
          micStop: 'ਰੋਕੋ',
          micTranscribing: 'ਲਿਖਿਆ ਜਾ ਰਿਹਾ ਹੈ...',
          hearChecklist: 'ਦਸਤਾਵੇਜ਼ ਸੂਚੀ ਸੁਣੋ',
          needHelp: 'ਮਦਦ ਚਾਹੀਦੀ ਹੈ',
          switchStandard: 'ਪੂਰਾ ਵੇਰਵਾ ਵੇਖੋ',
          textPlaceholder: 'ਜਾਂ ਇੱਥੇ ਲਿਖੋ...',
          send: 'ਭੇਜੋ',
          allReady: 'ਸਾਰੇ ਲੋੜੀਂਦੇ ਵੇਰਵੇ ਮਿਲ ਗਏ ਹਨ। ਹੁਣ ਸਮੀਖਿਆ ਕਰਕੇ ਸਾਰ ਬਣਾਓ।',
          ownLand: 'ਮੇਰੀ ਆਪਣੀ ਜ਼ਮੀਨ',
          rentedLand: 'ਠੇਕੇ / ਕਿਰਾਏ ਦੀ ਜ਼ਮੀਨ',
          yes: 'ਹਾਂ',
          no: 'ਨਹੀਂ',
          stillNeededTitle: 'ਬਾਕੀ ਦਸਤਾਵੇਜ਼:',
          authorityNote: 'ਇਹ ਸਹਾਇਕ ਮਾਰਗਦਰਸ਼ਕ ਹੈ — ਅੰਤਿਮ ਫ਼ੈਸਲਾ ਸਰਕਾਰੀ ਅਧਿਕਾਰੀ ਹੀ ਕਰਦੇ ਹਨ।',
          goReview: 'ਸਮੀਖਿਆ ਤੇ ਸਾਰ ਤੇ ਜਾਓ',
        }
      : {
          stepOf: (n: number) => `Step ${n} of 5`,
          hearQuestion: 'Hear Question',
          stopAudio: 'Stop Audio',
          micStart: 'Tap to Speak Answer',
          micStop: 'Stop Recording',
          micTranscribing: 'Writing down your speech...',
          hearChecklist: 'Hear Document List',
          needHelp: 'Need Help',
          switchStandard: 'Full View & Edit',
          textPlaceholder: 'Or type your answer here...',
          send: 'Send',
          allReady: 'You have shared all required details. Open full view to review and prepare your summary.',
          ownLand: 'My own land',
          rentedLand: 'Rented / leased / sharecropped land',
          yes: 'Yes',
          no: 'No',
          stillNeededTitle: 'Still needed:',
          authorityNote: 'Independent preparation helper — not an official government approval.',
          goReview: 'Review & Prepare Summary',
        };

  const toggleSpeak = (text: string) => {
    if (isSpeaking) {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // Ignore
      }
      setIsSpeaking(false);
      return;
    }
    setIsSpeaking(true);
    speakTextSafely(text, language, () => setIsSpeaking(false));
  };

  const checklistSpeechText =
    missingItems.length > 0
      ? `${copy.stillNeededTitle} ${missingItems
          .map((i) => (language === 'hi' ? i.titleHi : language === 'pa' && i.titlePa ? i.titlePa : i.titleEn))
          .join('. ')}`
      : copy.allReady;

  return (
    <section
      data-testid="simplified-voice-mode"
      className="max-w-2xl mx-auto rounded-2xl border border-line bg-surface p-5 sm:p-7 space-y-5 shadow-card"
    >
      {/* Simple Progress Indicator */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm font-semibold text-ink">
          <span className="font-mono tnum">{copy.stepOf(stepNum)}</span>
          <button
            type="button"
            data-testid="switch-standard-mode-btn"
            onClick={onOpenStandardMode}
            className="min-h-[40px] px-3 rounded-lg border border-line text-xs font-medium text-ink-muted hover:text-ink inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowCounterClockwise className="w-4 h-4" />
            <span>{copy.switchStandard}</span>
          </button>
        </div>
        <div className="h-2.5 w-full rounded-full bg-surface-subtle overflow-hidden">
          <div
            className="h-full bg-canopy transition-all duration-300"
            style={{ width: `${Math.min(100, stepNum * 20)}%` }}
          />
        </div>
      </div>

      {/* Active Single Question */}
      <div className="rounded-2xl border-2 border-canopy/25 bg-canopy-soft/45 p-5 space-y-3">
        <p
          data-testid="simplified-active-question"
          className="text-lg sm:text-xl font-semibold text-ink leading-snug"
          aria-live="polite"
        >
          {nextPromptText || copy.allReady}
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="simplified-speak-question-btn"
            onClick={() => toggleSpeak(nextPromptText || copy.allReady)}
            className="min-h-[44px] px-4 rounded-xl border border-canopy/35 bg-surface text-canopy dark:text-canopy-bright text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            {isSpeaking ? <SpeakerSlash className="w-5 h-5" /> : <SpeakerHigh className="w-5 h-5" />}
            <span>{isSpeaking ? copy.stopAudio : copy.hearQuestion}</span>
          </button>

          <button
            type="button"
            data-testid="simplified-speak-checklist-btn"
            onClick={() => toggleSpeak(checklistSpeechText)}
            className="min-h-[44px] px-4 rounded-xl border border-line-strong bg-surface text-ink text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <CheckCircle className="w-5 h-5 text-canopy" />
            <span>{copy.hearChecklist}</span>
          </button>
        </div>
      </div>

      {/* Big Friendly Quick Choices when next slot is boolean or enum */}
      {slot?.valueType === 'boolean' && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={!isOnline || isSubmitting}
            onClick={() => void onPatchFacts({ [slot.slotKey]: true })}
            className="min-h-[56px] rounded-xl border-2 border-canopy bg-canopy-soft text-canopy dark:text-canopy-bright text-base font-semibold cursor-pointer disabled:opacity-50"
          >
            {copy.yes}
          </button>
          <button
            type="button"
            disabled={!isOnline || isSubmitting}
            onClick={() => void onPatchFacts({ [slot.slotKey]: false })}
            className="min-h-[56px] rounded-xl border-2 border-line-strong bg-surface text-ink text-base font-semibold cursor-pointer disabled:opacity-50"
          >
            {copy.no}
          </button>
        </div>
      )}

      {slot?.valueType === 'enum' && Array.isArray(slot.enumValues) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {slot.enumValues.map((val) => {
            const label =
              val === 'OWNER'
                ? copy.ownLand
                : val === 'TENANT_LEASE'
                ? copy.rentedLand
                : val.replace(/[_-]+/g, ' ');
            return (
              <button
                key={val}
                type="button"
                disabled={!isOnline || isSubmitting}
                onClick={() => void onPatchFacts({ [slot.slotKey]: val })}
                className="min-h-[56px] px-4 rounded-xl border-2 border-canopy/40 bg-surface hover:bg-canopy-soft text-ink text-base font-semibold cursor-pointer disabled:opacity-50"
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Mandatory Voice Transcript Review */}
      {pendingVoiceDraft && (
        <VoiceTranscriptConfirmBar
          draft={pendingVoiceDraft}
          isSubmitting={isSubmitting}
          isOnline={isOnline}
          onConfirmAndSend={async (edited) => {
            await onSubmitText(edited, { fromVoiceDraft: true, generateTts: true });
          }}
          onDiscard={onDiscardVoiceDraft}
        />
      )}

      {/* Extra-Large Prominent Microphone */}
      {micState === 'recording' ? (
        <button
          type="button"
          data-testid="simplified-mic-stop-btn"
          onClick={onStopVoice}
          className="w-full min-h-[68px] rounded-2xl bg-danger text-white text-lg font-bold inline-flex items-center justify-center gap-3 cursor-pointer shadow-card"
        >
          <StopCircle weight="fill" className="w-7 h-7" />
          <span className="tnum">
            {copy.micStop} ({recordingSeconds}s)
          </span>
        </button>
      ) : (
        <button
          type="button"
          data-testid="simplified-mic-start-btn"
          disabled={!isOnline || isSubmitting || micState === 'transcribing'}
          onClick={onStartVoice}
          className="w-full min-h-[68px] rounded-2xl bg-canopy hover:brightness-110 text-white text-lg font-bold inline-flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 shadow-card"
        >
          <Microphone weight="fill" className="w-7 h-7" />
          <span>{micState === 'transcribing' ? copy.micTranscribing : copy.micStart}</span>
        </button>
      )}

      {/* Optional Text Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmitText(composerText);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={composerText}
          onChange={(e) => onComposerChange(e.target.value)}
          placeholder={copy.textPlaceholder}
          disabled={isSubmitting}
          className="flex-1 min-w-0 min-h-[48px] rounded-xl border border-line-strong bg-canvas px-4 text-base text-ink"
        />
        <button
          type="submit"
          disabled={!isOnline || isSubmitting || !composerText.trim()}
          className="min-h-[48px] px-5 rounded-xl border border-canopy bg-canopy-soft text-canopy dark:text-canopy-bright text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <span>{copy.send}</span>
          <PaperPlaneRight weight="bold" className="w-4 h-4" />
        </button>
      </form>

      {/* Summary Action + Missing Items */}
      {missingItems.length > 0 && (
        <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-1.5 text-sm">
          <div className="font-semibold text-ink inline-flex items-center gap-1.5">
            <WarningCircle className="w-4 h-4 text-saffron-text" />
            <span>{copy.stillNeededTitle}</span>
          </div>
          <ul className="list-disc pl-5 text-ink-muted space-y-1">
            {missingItems.slice(0, 4).map((item) => (
              <li key={item.docCode}>
                {language === 'hi' ? item.titleHi : language === 'pa' && item.titlePa ? item.titlePa : item.titleEn}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
        <button
          type="button"
          onClick={() => void onNeedHelp()}
          disabled={!isOnline || isSubmitting}
          className="min-h-[44px] px-4 rounded-xl border border-line-strong bg-surface text-ink text-sm font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Lifebuoy className="w-4 h-4" />
          <span>{copy.needHelp}</span>
        </button>

        {!nextPromptText && (
          <button
            type="button"
            onClick={onOpenStandardMode}
            className="min-h-[44px] px-5 rounded-xl bg-canopy text-white text-sm font-semibold cursor-pointer"
          >
            {copy.goReview}
          </button>
        )}
      </div>

      {/* Persistent Authority Disclosure */}
      <p className="text-xs text-ink-muted text-center">{copy.authorityNote}</p>
    </section>
  );
};
