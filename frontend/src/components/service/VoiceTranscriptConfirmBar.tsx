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

function formatRedactionCategory(cat: string, lang: string): string {
  const short = lang.slice(0, 2).toLowerCase();
  const key = cat.toUpperCase();
  if (key.includes('AADHAAR') || key.includes('ID_12DIGIT')) {
    return short === 'hi' ? 'आधार संख्या' : short === 'pa' ? 'ਆਧਾਰ ਨੰਬਰ' : 'Aadhaar / ID number';
  }
  if (key.includes('BANK') || key.includes('ACCOUNT') || key.includes('IFSC')) {
    return short === 'hi' ? 'बैंक विवरण' : short === 'pa' ? 'ਬੈਂਕ ਵੇਰਵਾ' : 'Bank account details';
  }
  if (key.includes('PHONE') || key.includes('MOBILE')) {
    return short === 'hi' ? 'फ़ोन नंबर' : short === 'pa' ? 'ਫ਼ੋਨ ਨੰਬਰ' : 'Phone number';
  }
  if (key.includes('PAN')) {
    return short === 'hi' ? 'पैन कार्ड नंबर' : short === 'pa' ? 'ਪੈਨ ਨੰਬਰ' : 'PAN number';
  }
  return short === 'hi' ? 'निजी संख्या' : short === 'pa' ? 'ਨਿੱਜੀ ਨੰਬਰ' : 'Private identifier';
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
          title: 'आपने जो बोला, उसे भेजने से पहले जांच लें',
          subtitle: 'जब तक आप पुष्टि नहीं करेंगे, यह विवरण आगे नहीं भेजा जाएगा।',
          piiWarning: 'सुरक्षा के लिए संवेदनशील संख्या स्वतः हटा दी गई है:',
          ambiguityTitle: 'आवाज़ पूरी तरह स्पष्ट नहीं थी — कृपया नीचे पाठ सुधारें:',
          inputLabel: 'अपना उत्तर जांचें या सुधारें',
          confirmBtn: 'पुष्टि करें और भेजें',
          discardBtn: 'रद्द करें',
          offlineDisabled: 'ऑफ़लाइन होने के कारण अभी भेजना रुका है — आप नीचे नोट के रूप में सहेज सकते हैं।',
          privacyFallback: 'आपकी आवाज़ केवल पाठ बनाने के लिए उपयोग हुई और सर्वर पर रिकॉर्डिंग सेव नहीं होती।',
        }
      : language === 'pa'
      ? {
          title: 'ਤੁਹਾਡੇ ਬੋਲੇ ਸ਼ਬਦ — ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਜਾਂਚ ਕਰੋ',
          subtitle: 'ਤੁਹਾਡੀ ਪੁਸ਼ਟੀ ਤੋਂ ਬਿਨਾਂ ਇਹ ਵੇਰਵਾ ਅੱਗੇ ਨਹੀਂ ਭੇਜਿਆ ਜਾਵੇਗਾ।',
          piiWarning: 'ਸੁਰੱਖਿਆ ਲਈ ਨਿੱਜੀ ਨੰਬਰ ਆਪਣੇ ਆਪ ਹਟਾ ਦਿੱਤੇ ਗਏ ਹਨ:',
          ambiguityTitle: 'ਆਵਾਜ਼ ਸਪਸ਼ਟ ਨਹੀਂ ਸੀ — ਕਿਰਪਾ ਕਰਕੇ ਹੇਠਾਂ ਸੁਧਾਰੋ:',
          inputLabel: 'ਆਪਣਾ ਜਵਾਬ ਜਾਂਚੋ ਜਾਂ ਸੁਧਾਰੋ',
          confirmBtn: 'ਪੁਸ਼ਟੀ ਕਰੋ ਅਤੇ ਭੇਜੋ',
          discardBtn: 'ਰੱਦ ਕਰੋ',
          offlineDisabled: 'ਆਫ਼ਲਾਈਨ ਹੋਣ ਕਰਕੇ ਭੇਜਣਾ ਰੁਕਿਆ ਹੈ।',
          privacyFallback: 'ਤੁਹਾਡੀ ਆਵਾਜ਼ ਦੀ ਰਿਕਾਰਡਿੰਗ ਸਰਵਰ ਤੇ ਸੇਵ ਨਹੀਂ ਕੀਤੀ ਜਾਂਦੀ।',
        }
      : {
          title: 'Check what we heard before sending',
          subtitle: 'Nothing is saved or processed until you tap Confirm & Send.',
          piiWarning: 'For your safety, sensitive numbers were removed automatically:',
          ambiguityTitle: 'Your voice sounded slightly unclear — please review or edit below:',
          inputLabel: 'Review or edit your answer',
          confirmBtn: 'Confirm & Send',
          discardBtn: 'Discard',
          offlineDisabled: 'You are offline — reconnect to send or save as a local note below.',
          privacyFallback: 'Voice audio is transcribed in memory and never saved on the server.',
        };

  const friendlyCategories = Array.from(
    new Set(draft.redactionCategories.map((c) => formatRedactionCategory(c, language))),
  ).join(', ');

  return (
    <section
      data-testid="voice-transcript-confirm-bar"
      aria-label={copy.title}
      className="rounded-2xl border-2 border-canopy/40 bg-surface p-4 sm:p-5 space-y-3 shadow-card"
    >
      <div className="space-y-1 border-b border-line pb-2.5">
        <h3 className="font-display font-semibold text-sm sm:text-base text-ink">{copy.title}</h3>
        <p className="text-xs text-ink-muted">{copy.subtitle}</p>
      </div>

      <div className="flex items-start gap-2 text-xs text-canopy dark:text-canopy-bright bg-canopy-soft/70 rounded-xl px-3 py-2 border border-line">
        <ShieldCheck weight="duotone" className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{draft.privacyNotice || copy.privacyFallback}</span>
      </div>

      {draft.hadPiiRedactions && (
        <div className="flex items-start gap-2 text-xs text-saffron-text bg-saffron-soft rounded-xl px-3 py-2 border border-saffron/25">
          <WarningCircle weight="duotone" className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {copy.piiWarning} <strong>{friendlyCategories}</strong>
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

      {!isOnline && <p className="text-xs font-medium text-danger">{copy.offlineDisabled}</p>}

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
