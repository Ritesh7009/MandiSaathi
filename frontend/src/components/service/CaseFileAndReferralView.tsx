import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Printer,
  HandPalm,
  FloppyDisk,
  ArrowClockwise,
  ShieldCheck,
} from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';
import { serviceApi } from '../../services/serviceApi';
import { formatFriendlyReadinessLabel } from './ReadinessChecklistPanel';
import type { LocalServiceDraft } from '../../utils/serviceOfflineDrafts';
import type {
  CaseFileDto,
  CitizenReferralDto,
  ServiceSessionSnapshot,
} from '../../types/service';

interface CaseFileAndReferralViewProps {
  session: ServiceSessionSnapshot;
  caseFile: CaseFileDto | null;
  referral: CitizenReferralDto | null;
  isSubmitting: boolean;
  isOnline: boolean;
  localDraft: LocalServiceDraft | null;
  draftHasConflict: boolean;
  composerText: string;
  onGenerateCaseFile: () => Promise<CaseFileDto | null>;
  onEscalate: (reason: string, note: string) => Promise<CitizenReferralDto | null>;
  onSaveOfflineDraft: (noteText: string) => void;
  onApplyOfflineDraft: () => void;
  onDiscardOfflineDraft: () => void;
}

export const CaseFileAndReferralView: React.FC<CaseFileAndReferralViewProps> = ({
  session,
  caseFile,
  referral,
  isSubmitting,
  isOnline,
  localDraft,
  draftHasConflict,
  composerText,
  onGenerateCaseFile,
  onEscalate,
  onSaveOfflineDraft,
  onApplyOfflineDraft,
  onDiscardOfflineDraft,
}) => {
  const { language } = useLanguage();
  const [escalationOpen, setEscalationOpen] = useState(false);
  const [escReason, setEscReason] = useState('');
  const [escNote, setEscNote] = useState('');

  const copy =
    language === 'hi'
      ? {
          caseTitle: 'तैयारी केस फ़ाइल और अगला कदम',
          generateBtn: 'मेरी तैयारी केस फ़ाइल बनाएं',
          regenerateBtn: 'केस फ़ाइल अपडेट करें',
          escalateBtn: 'मानव सहायता / CSC केंद्र सारांश',
          printBtn: 'प्रिंट करने योग्य फ़ाइल खोलें',
          referralSummaryTitle: 'केंद्र पर ले जाने हेतु सहायता सारांश',
          externalStatus: 'यह केवल आपकी तैयारी के लिए है — किसी सरकारी पोर्टल पर ऑनलाइन जमा नहीं किया गया है।',
          escReasonLabel: 'आपको किस विषय में मदद चाहिए?',
          escReasonPlaceholder: 'जैसे: ज़मीन के रिकॉर्ड या दस्तावेज़ से जुड़ा सवाल',
          escNoteLabel: 'आपका संक्षिप्त नोट (वैकल्पिक)',
          escSubmit: 'सहायता सारांश बनाएं',
          escCancel: 'बंद करें',
          draftTitle: 'ऑफ़लाइन स्थानीय नोट',
          draftSaveBtn: 'संदेश ऑफ़लाइन सहेजें',
          draftApplyBtn: 'संदेश बॉक्स में भरें',
          draftClearBtn: 'नोट हटाएं',
          draftConflict: 'ध्यान दें: आपके पिछले नोट के बाद सत्र आगे बढ़ चुका है; भेजने से पहले सामग्री जांच लें।',
          privacyLinkLabel: 'सत्र हटाने या गोपनीयता विकल्प सेटिंग्स में देखें',
        }
      : language === 'pa'
      ? {
          caseTitle: 'ਤਿਆਰੀ ਕੇਸ ਫਾਈਲ ਅਤੇ ਅਗਲਾ ਕਦਮ',
          generateBtn: 'ਮੇਰੀ ਤਿਆਰੀ ਕੇਸ ਫਾਈਲ ਬਣਾਓ',
          regenerateBtn: 'ਕੇਸ ਫਾਈਲ ਅੱਪਡੇਟ ਕਰੋ',
          escalateBtn: 'ਮਨੁੱਖੀ ਸਹਾਇਤਾ / CSC ਕੇਂਦਰ ਸਾਰ',
          printBtn: 'ਪ੍ਰਿੰਟਯੋਗ ਫਾਈਲ ਖੋਲ੍ਹੋ',
          referralSummaryTitle: 'ਕੇਂਦਰ ਲਿਜਾਣ ਲਈ ਸਹਾਇਤਾ ਸਾਰ',
          externalStatus: 'ਇਹ ਸਿਰਫ਼ ਤੁਹਾਡੀ ਤਿਆਰੀ ਲਈ ਹੈ — ਕਿਸੇ ਸਰਕਾਰੀ ਪੋਰਟਲ ਤੇ ਜਮ੍ਹਾਂ ਨਹੀਂ ਹੋਇਆ।',
          escReasonLabel: 'ਤੁਹਾਨੂੰ ਕਿਸ ਮਦਦ ਦੀ ਲੋੜ ਹੈ?',
          escReasonPlaceholder: 'ਜਿਵੇਂ: ਜ਼ਮੀਨ ਦੇ ਕਾਗਜ਼ ਜਾਂ ਦਸਤਾਵੇਜ਼ ਸਬੰਧੀ ਸਵਾਲ',
          escNoteLabel: 'ਤੁਹਾਡਾ ਨੋਟ (ਵਿਕਲਪਿਕ)',
          escSubmit: 'ਸਹਾਇਤਾ ਸਾਰ ਬਣਾਓ',
          escCancel: 'ਬੰਦ ਕਰੋ',
          draftTitle: 'ਆਫ਼ਲਾਈਨ ਲੋਕਲ ਨੋਟ',
          draftSaveBtn: 'ਸੁਨੇਹਾ ਲੋਕਲ ਸੰਭਾਲੋ',
          draftApplyBtn: 'ਬਾਕਸ ਵਿੱਚ ਭਰੋ',
          draftClearBtn: 'ਨੋਟ ਮਿਟਾਓ',
          draftConflict: 'ਧਿਆਨ ਦਿਓ: ਪਿਛਲੇ ਨੋਟ ਤੋਂ ਬਾਅਦ ਸੈਸ਼ਨ ਅੱਗੇ ਵਧਿਆ ਹੈ; ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਜਾਂਚੋ।',
          privacyLinkLabel: 'ਸੈਸ਼ਨ ਮਿਟਾਉਣ ਜਾਂ ਗੋਪਨੀਯਤਾ ਵਿਕਲਪ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਵੇਖੋ',
        }
      : {
          caseTitle: 'Prepared Case Summary & Next Steps',
          generateBtn: 'Prepare My Case Summary',
          regenerateBtn: 'Update Case Summary',
          escalateBtn: 'Prepare Helpdesk / CSC Summary',
          printBtn: 'Open Printable Summary',
          referralSummaryTitle: 'Helpdesk Referral Summary',
          externalStatus: 'Preparation summary only — not submitted automatically to any government portal.',
          escReasonLabel: 'What would you like help with?',
          escReasonPlaceholder: 'e.g., Question about land record extract or eligibility condition',
          escNoteLabel: 'Optional note for the center helper',
          escSubmit: 'Prepare Referral Summary',
          escCancel: 'Cancel',
          draftTitle: 'Saved Offline Note',
          draftSaveBtn: 'Save Unsent Note Locally',
          draftApplyBtn: 'Load Into Answer Box',
          draftClearBtn: 'Clear Note',
          draftConflict:
            'Your session has progressed since this offline note was saved. Please review before sending.',
          privacyLinkLabel: 'Manage session privacy or erase data in Settings',
          missingDetailsNote: (fieldLabel: string) =>
            `Please complete your remaining detail before preparing the summary: ${fieldLabel}. You can also prepare a Helpdesk / CSC summary below.`,
          reviewConfirmLabel: 'I have reviewed my details above and confirm they are accurate to the best of my knowledge.',
        };

  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const missingSlotLabel = session.nextPromptSlot
    ? language === 'hi'
      ? session.nextPromptSlot.labelHi
      : language === 'pa' && session.nextPromptSlot.labelPa
      ? session.nextPromptSlot.labelPa
      : session.nextPromptSlot.labelEn
    : null;
  const isMissingCriticalFacts = Boolean(session.nextPromptSlot);
  const missingDetailsMessage =
    missingSlotLabel && language === 'hi'
      ? `सारांश बनाने से पहले कृपया शेष जानकारी पूरी करें: ${missingSlotLabel}। अधूरी स्थिति में नीचे सहायता केंद्र सारांश उपलब्ध है।`
      : missingSlotLabel && language === 'pa'
      ? `ਸਾਰ ਬਣਾਉਣ ਤੋਂ ਪਹਿਲਾਂ ਕਿਰਪਾ ਕਰਕੇ ਬਾਕੀ ਜਾਣਕਾਰੀ ਭਰੋ: ${missingSlotLabel}।`
      : missingSlotLabel
      ? `Please complete your remaining detail before preparing the summary: ${missingSlotLabel}. You can also prepare a Helpdesk / CSC summary below.`
      : '';
  const confirmCheckboxLabel =
    language === 'hi'
      ? 'मैंने ऊपर दिए गए सभी विवरण जांच लिए हैं और मेरी जानकारी के अनुसार वे सही हैं।'
      : language === 'pa'
      ? 'ਮੈਂ ਉੱਪਰ ਦਿੱਤੇ ਸਾਰੇ ਵੇਰਵੇ ਜਾਂਚ ਲਏ ਹਨ ਅਤੇ ਮੇਰੀ ਜਾਣਕਾਰੀ ਅਨੁਸਾਰ ਇਹ ਸਹੀ ਹਨ।'
      : 'I have reviewed my details above and confirm they are accurate to the best of my knowledge.';

  return (
    <div className="space-y-4">
      {/* Actions & Case File Dossier */}
      <section
        data-testid="case-file-panel"
        className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4 shadow-subtle"
      >
        <div className="space-y-3">
          <h2 className="font-display font-semibold text-base text-ink inline-flex items-center gap-2">
            <FileText weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright shrink-0" />
            <span>{copy.caseTitle}</span>
          </h2>

          {isMissingCriticalFacts ? (
            <p
              data-testid="missing-facts-gate-note"
              className="rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-muted leading-relaxed"
            >
              {missingDetailsMessage}
            </p>
          ) : (
            !caseFile && (
              <label className="flex items-start gap-2.5 rounded-xl border border-canopy/30 bg-canopy-soft/45 px-3.5 py-2.5 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="review-confirm-checkbox"
                  checked={reviewConfirmed}
                  onChange={(e) => setReviewConfirmed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-canopy shrink-0"
                />
                <span className="leading-relaxed">{confirmCheckboxLabel}</span>
              </label>
            )
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="generate-case-file-btn"
              disabled={
                isSubmitting ||
                !isOnline ||
                isMissingCriticalFacts ||
                (!caseFile && !reviewConfirmed)
              }
              onClick={() => void onGenerateCaseFile()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-canopy hover:brightness-110 text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {caseFile ? copy.regenerateBtn : copy.generateBtn}
            </button>

            <button
              type="button"
              data-testid="open-escalation-btn"
              disabled={isSubmitting || !isOnline}
              onClick={() => setEscalationOpen((v) => !v)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-line-strong bg-surface-subtle hover:bg-canvas text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <HandPalm weight="duotone" className="w-4 h-4 text-saffron-text" />
              <span>{copy.escalateBtn}</span>
            </button>
          </div>
        </div>

        {/* Escalation Input Drawer */}
        {escalationOpen && (
          <div
            data-testid="escalation-form"
            className="rounded-xl border border-line-strong bg-canvas/60 p-3.5 space-y-3"
          >
            <div className="space-y-1">
              <label htmlFor="esc-reason" className="block text-xs font-semibold text-ink">
                {copy.escReasonLabel}
              </label>
              <input
                id="esc-reason"
                type="text"
                value={escReason}
                onChange={(e) => setEscReason(e.target.value)}
                placeholder={copy.escReasonPlaceholder}
                className="w-full min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-xs sm:text-sm text-ink"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="esc-note" className="block text-xs font-semibold text-ink">
                {copy.escNoteLabel}
              </label>
              <textarea
                id="esc-note"
                rows={2}
                value={escNote}
                onChange={(e) => setEscNote(e.target.value)}
                className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-xs sm:text-sm text-ink"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEscalationOpen(false)}
                className="min-h-[44px] px-3.5 rounded-lg border border-line bg-surface text-xs text-ink cursor-pointer"
              >
                {copy.escCancel}
              </button>
              <button
                type="button"
                data-testid="submit-escalation-btn"
                disabled={isSubmitting}
                onClick={async () => {
                  const res = await onEscalate(escReason, escNote);
                  if (res) setEscalationOpen(false);
                }}
                className="min-h-[44px] px-4 rounded-lg bg-saffron text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {copy.escSubmit}
              </button>
            </div>
          </div>
        )}

        {/* Active Referral Card */}
        {referral && (
          <div
            data-testid="referral-summary-card"
            className="rounded-xl border border-saffron/35 bg-saffron-soft/70 p-4 space-y-2 text-xs"
          >
            <div className="font-semibold text-ink text-sm">
              {copy.referralSummaryTitle} · <span className="font-mono">{referral.escalationRef}</span>
            </div>
            <p className="text-saffron-text font-medium">{copy.externalStatus}</p>
            <p className="text-ink-muted leading-relaxed">
              {language === 'hi' ? referral.honestyNoticeHi : referral.honestyNoticeEn}
            </p>
            <p className="text-ink leading-relaxed">
              {language === 'hi' ? referral.verifiedCenterGuidanceHi : referral.verifiedCenterGuidanceEn}
            </p>
          </div>
        )}

        {/* Generated Case File View */}
        {caseFile && (
          <div
            data-testid="generated-case-file-card"
            className="rounded-xl border border-line-strong bg-canvas/50 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
              <div>
                <div className="font-mono font-bold text-sm text-ink">{caseFile.caseReference}</div>
                <div className="text-xs text-canopy dark:text-canopy-bright font-medium">
                  {formatFriendlyReadinessLabel(caseFile.readinessStatus, language)}
                </div>
              </div>
              <a
                href={serviceApi.getPrintableCaseUrl(caseFile.caseReference)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="printable-case-link"
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-line-strong bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer weight="duotone" className="w-4 h-4" />
                <span>{copy.printBtn}</span>
              </a>
            </div>

            <p className="text-xs text-saffron-text font-medium">{copy.externalStatus}</p>
            <p className="text-xs text-ink-muted leading-relaxed">
              {language === 'hi' ? caseFile.readinessScopeNoteHi : caseFile.readinessScopeNoteEn}
            </p>

            <ul className="list-disc pl-5 space-y-1 text-xs text-ink">
              {(language === 'hi'
                ? caseFile.referralGuidance.citizenNextStepsHi
                : caseFile.referralGuidance.citizenNextStepsEn
              ).map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Explicit Offline Draft Controls */}
      <section
        data-testid="offline-draft-panel"
        className="rounded-2xl border border-line bg-surface p-4 space-y-3 shadow-subtle"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink inline-flex items-center gap-1.5">
            <FloppyDisk weight="duotone" className="w-4 h-4 text-ink-muted" />
            <span>{copy.draftTitle}</span>
          </h3>
          <button
            type="button"
            data-testid="save-offline-draft-btn"
            disabled={!composerText.trim()}
            onClick={() => onSaveOfflineDraft(composerText)}
            className="min-h-[44px] px-3.5 rounded-lg border border-line-strong bg-surface-subtle hover:bg-canvas text-xs font-medium text-ink cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            {copy.draftSaveBtn}
          </button>
        </div>

        {localDraft && (
          <div className="rounded-xl border border-line bg-canvas/50 p-3 space-y-2 text-xs">
            {draftHasConflict && (
              <p className="text-danger font-medium" data-testid="draft-conflict-warning">
                {copy.draftConflict}
              </p>
            )}
            <p className="text-ink break-words">{localDraft.noteText}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="apply-offline-draft-btn"
                onClick={onApplyOfflineDraft}
                className="min-h-[44px] px-3.5 rounded-lg bg-canopy text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowClockwise weight="bold" className="w-3.5 h-3.5" />
                <span>{copy.draftApplyBtn}</span>
              </button>
              <button
                type="button"
                data-testid="discard-offline-draft-btn"
                onClick={onDiscardOfflineDraft}
                className="min-h-[44px] px-3.5 rounded-lg border border-line bg-surface text-xs text-ink-muted hover:text-danger cursor-pointer"
              >
                {copy.draftClearBtn}
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-line flex items-center gap-1.5 text-xs text-ink-muted">
          <ShieldCheck weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
          <Link
            to="/settings#service-privacy"
            data-testid="manage-privacy-settings-link"
            className="hover:underline text-ink-muted hover:text-ink"
          >
            {copy.privacyLinkLabel} (ref: {session.sessionPublicId.slice(-6)})
          </Link>
        </div>
      </section>
    </div>
  );
};
