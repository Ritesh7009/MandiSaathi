import React, { useState, useEffect } from 'react';
import { Check, X, WarningCircle, ShieldCheck } from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';
import type { VoiceDraftDto } from '../../types/service';

interface VoiceTranscriptConfirmBarProps {
  draft: VoiceDraftDto;
  isSubmitting: boolean;
  isOnline: boolean;
  onConfirmAndSend: (editedText: string) => Promise<void>;
  onDiscard: () => void;
}

export const VoiceTranscriptConfirmBar: React.FC<VoiceTranscriptConfirmBarProps> = ({
  draft,
  isSubmitting,
  isOnline,
  onConfirmAndSend,
  onDiscard,
}) => {
  const { language } = useLanguage();
  const [editedText, setEditedText] = useState(draft.transcript);

  useEffect(() => {
    setEditedText(draft.transcript);
  }, [draft.transcript]);

  const copy =
    language === 'hi'
      ? {
          title: 'आवाज़ से लिखा गया पाठ — भेजने से पहले जांचें और पुष्टि करें',
          subtitle: 'जब तक आप पुष्टि नहीं करेंगे, कोई भी जानकारी सेव नहीं होगी।',
          confidenceLabel: 'स्पीच पहचान भरोसा',
          piiWarning: 'गोपनीय जानकारी (जैसे आधार/खाता/फ़ोन संख्या) स्वतः हटा दी गई है।',
          ambiguityTitle: 'ध्वनि स्पष्ट नहीं थी — कृपया नीचे पाठ सुधारें:',
          inputLabel: 'संपादित करने योग्य प्रतिलेख (Transcript)',
          confirmBtn: 'पुष्टि करें और भेजें',
          discardBtn: 'रद्द करें',
          offlineDisabled: 'ऑफ़लाइन होने के कारण लाइव सबमिट रुका है — ड्राफ़्ट नीचे सहेजें।',
        }
      : language === 'pa'
      ? {
          title: 'ਬੋਲ ਕੇ ਲਿਖਿਆ ਟੈਕਸਟ — ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਜਾਂਚੋ ਅਤੇ ਪੁਸ਼ਟੀ ਕਰੋ',
          subtitle: 'ਤੁਹਾਡੀ ਪੁਸ਼ਟੀ ਤੋਂ ਬਿਨਾਂ ਕੋਈ ਵੀ ਜਾਣਕਾਰੀ ਸੇਵ ਨਹੀਂ ਹੋਵੇਗੀ।',
          confidenceLabel: 'ਆਵਾਜ਼ ਪਛਾਣ ਭਰੋਸਾ',
          piiWarning: 'ਨਿੱਜੀ ਨੰਬਰ (ਆਧਾਰ/ਖਾਤਾ/ਫ਼ੋਨ) ਆਪਣੇ ਆਪ ਹਟਾ ਦਿੱਤੇ ਗਏ ਹਨ।',
          ambiguityTitle: 'ਆਵਾਜ਼ ਸਪਸ਼ਟ ਨਹੀਂ ਸੀ — ਕਿਰਪਾ ਕਰਕੇ ਹੇਠਾਂ ਸੁਧਾਰੋ:',
          inputLabel: 'ਸੋਧਣਯੋਗ ਟੈਕਸਟ',
          confirmBtn: 'ਪੁਸ਼ਟੀ ਕਰੋ ਅਤੇ ਭੇਜੋ',
          discardBtn: 'ਰੱਦ ਕਰੋ',
          offlineDisabled: 'ਆਫ਼ਲਾਈਨ ਹੋਣ ਕਰਕੇ ਲਾਈਵ ਭੇਜਣਾ ਬੰਦ ਹੈ।',
        }
      : {
          title: 'Review & Confirm Spoken Transcript Before Sending',
          subtitle: 'No details are saved or processed until you confirm this transcript.',
          confidenceLabel: 'STT Provider Confidence',
          piiWarning: 'Sensitive identifiers were automatically redacted from your speech draft.',
          ambiguityTitle: 'Speech appeared unclear — please verify or edit the text below:',
          inputLabel: 'Editable transcript draft',
          confirmBtn: 'Confirm & Send',
          discardBtn: 'Discard Draft',
          offlineDisabled: 'Offline — reconnect to send or copy text to Local Draft below.',
        };

  return (
    <section
      data-testid="voice-transcript-confirm-bar"
      aria-label={copy.title}
      className="rounded-2xl border border-line-strong bg-surface p-4 sm:p-5 space-y-3 shadow-card"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 border-b border-line pb-3">
        <div className="space-y-1">
          <h3 className="font-display font-semibold text-sm sm:text-base text-ink">
            {copy.title}
          </h3>
          <p className="text-xs text-ink-muted">{copy.subtitle}</p>
        </div>

        <div className="text-xs text-ink-muted font-mono tnum flex flex-wrap items-center gap-2 shrink-0">
          <span>{draft.detectedLanguage}</span>
          <span aria-hidden="true">·</span>
          <span>{draft.sttLatencyMs} ms</span>
          {typeof draft.providerConfidence === 'number' && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {copy.confidenceLabel}: {Math.round(draft.providerConfidence * 100)}%
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2 text-xs text-canopy dark:text-canopy-bright bg-canopy-soft/70 rounded-xl px-3 py-2 border border-line">
        <ShieldCheck weight="duotone" className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{draft.privacyNotice}</span>
      </div>

      {draft.hadPiiRedactions && (
        <div className="flex items-start gap-2 text-xs text-saffron-text bg-saffron-soft rounded-xl px-3 py-2 border border-saffron/25">
          <WarningCircle weight="duotone" className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {copy.piiWarning} ({draft.redactionCategories.join(', ')})
          </span>
        </div>
      )}

      {draft.ambiguityDetected && (
        <div className="flex items-start gap-2 text-xs text-saffron-text bg-saffron-soft rounded-xl px-3 py-2 border border-saffron/25">
          <WarningCircle weight="duotone" className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {copy.ambiguityTitle} {draft.ambiguityReason || ''}
          </span>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="voice-draft-textarea" className="block text-xs font-semibold text-ink">
          {copy.inputLabel}
        </label>
        <textarea
          id="voice-draft-textarea"
          data-testid="voice-draft-textarea"
          rows={3}
          value={editedText}
          onChange={(e) => setEditedText(e.target.value)}
          className="w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2.5 text-sm sm:text-base text-ink focus:outline-none focus:ring-2 focus:ring-canopy-bright"
        />
      </div>

      {!isOnline && (
        <p className="text-xs font-medium text-danger">{copy.offlineDisabled}</p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          data-testid="discard-voice-draft-btn"
          onClick={onDiscard}
          disabled={isSubmitting}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-line-strong bg-surface-subtle hover:bg-canvas text-xs sm:text-sm font-semibold text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <X weight="bold" className="w-4 h-4" />
          <span>{copy.discardBtn}</span>
        </button>

        <button
          type="button"
          data-testid="confirm-voice-draft-btn"
          disabled={isSubmitting || !isOnline || !editedText.trim()}
          onClick={() => void onConfirmAndSend(editedText)}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-canopy hover:brightness-110 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <Check weight="bold" className="w-4 h-4" />
          <span>{copy.confirmBtn}</span>
        </button>
      </div>
    </section>
  );
};
