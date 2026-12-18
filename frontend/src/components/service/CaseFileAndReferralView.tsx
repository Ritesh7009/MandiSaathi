import React, { useState } from 'react';
import {
  FileText,
  Printer,
  HandPalm,
  ShieldWarning,
  Trash,
  FloppyDisk,
  ArrowClockwise,
} from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';
import { serviceApi } from '../../services/serviceApi';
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
  onRevokeSession: () => Promise<void>;
  onDeleteSession: () => Promise<void>;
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
  onRevokeSession,
  onDeleteSession,
  onSaveOfflineDraft,
  onApplyOfflineDraft,
  onDiscardOfflineDraft,
}) => {
  const { language } = useLanguage();
  const [escalationOpen, setEscalationOpen] = useState(false);
  const [escReason, setEscReason] = useState('');
  const [escNote, setEscNote] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const copy =
    language === 'hi'
      ? {
          caseTitle: 'सेवा तैयारी केस फ़ाइल और अगला कदम',
          generateBtn: 'मेरी तैयारी केस फ़ाइल बनाएं',
          regenerateBtn: 'केस फ़ाइल अपडेट करें',
          escalateBtn: 'मानव सहायता / CSC रेफ़रल सारांश बनाएं',
          printBtn: 'प्रिंट करने योग्य डोज़ियर खोलें',
          pinnedLabel: 'लॉक किए गए संस्करण',
          referralSummaryTitle: 'नागरिक रेफ़रल सारांश (स्वयं ले जाने हेतु)',
          externalStatus: 'आधिकारिक पोर्टल पर लाइव सबमिशन नहीं — यह केवल तैयारी सारांश है',
          escReasonLabel: 'सहायता का कारण',
          escReasonPlaceholder: 'जैसे: खसरा नंबर मिलान या दस्तावेज़ स्पष्ट नहीं हैं',
          escNoteLabel: 'आपका संक्षिप्त नोट (वैकल्पिक)',
          escSubmit: 'रेफ़रल सारांश तैयार करें',
          escCancel: 'बंद करें',
          draftTitle: 'ऑफ़लाइन स्थानीय नोट (ड्राफ़्ट)',
          draftSaveBtn: 'वर्तमान संदेश ड्राफ़्ट के रूप में सहेजें',
          draftApplyBtn: 'ड्राफ़्ट बॉक्स में भरें',
          draftClearBtn: 'ड्राफ़्ट हटाएं',
          draftConflict: 'सावधान: सर्वर पर नया सत्र अपडेट हुआ है; इस ड्राफ़्ट को भेजने से पहले सामग्री जांच लें।',
          privacyTitle: 'सत्र नियंत्रण और डेटा गोपनीयता',
          revokeBtn: 'सत्र टोकन निष्क्रिय करें',
          deleteBtn: 'सत्र और सारा इतिहास हटाएं',
          deleteConfirmAsk: 'क्या आप वाकई यह सत्र, चैट इतिहास और केस फ़ाइल स्थायी रूप से हटाना चाहते हैं?',
          deleteConfirmYes: 'हाँ, स्थायी रूप से हटाएं',
          cancelBtn: 'नहीं, रहने दें',
        }
      : language === 'pa'
      ? {
          caseTitle: 'ਸੇਵਾ ਤਿਆਰੀ ਕੇਸ ਫਾਈਲ ਅਤੇ ਅਗਲਾ ਕਦਮ',
          generateBtn: 'ਮੇਰੀ ਤਿਆਰੀ ਕੇਸ ਫਾਈਲ ਬਣਾਓ',
          regenerateBtn: 'ਕੇਸ ਫਾਈਲ ਅੱਪਡੇਟ ਕਰੋ',
          escalateBtn: 'ਮਨੁੱਖੀ ਸਹਾਇਤਾ / CSC ਰੈਫਰਲ ਸਾਰ ਬਣਾਓ',
          printBtn: 'ਪ੍ਰਿੰਟਯੋਗ ਡੋਜ਼ੀਅਰ ਖੋਲ੍ਹੋ',
          pinnedLabel: 'ਲਾਕ ਕੀਤੇ ਸੰਸਕਰਣ',
          referralSummaryTitle: 'ਨਾਗਰਿਕ ਰੈਫਰਲ ਸਾਰ',
          externalStatus: 'ਸਰਕਾਰੀ ਪੋਰਟਲ ਤੇ ਲਾਈਵ ਸਬਮਿਸ਼ਨ ਨਹੀਂ — ਇਹ ਸਿਰਫ਼ ਤਿਆਰੀ ਸਾਰ ਹੈ',
          escReasonLabel: 'ਮਦਦ ਦਾ ਕਾਰਨ',
          escReasonPlaceholder: 'ਜਿਵੇਂ: ਦਸਤਾਵੇਜ਼ ਜਾਂ ਜ਼ਮੀਨੀ ਵੇਰਵੇ ਸਪਸ਼ਟ ਨਹੀਂ ਹਨ',
          escNoteLabel: 'ਤੁਹਾਡਾ ਨੋਟ (ਵਿਕਲਪਿਕ)',
          escSubmit: 'ਰੈਫਰਲ ਸਾਰ ਤਿਆਰ ਕਰੋ',
          escCancel: 'ਬੰਦ ਕਰੋ',
          draftTitle: 'ਆਫ਼ਲਾਈਨ ਲੋਕਲ ਨੋਟ (ਡਰਾਫਟ)',
          draftSaveBtn: 'ਮੌਜੂਦਾ ਸੁਨੇਹਾ ਡਰਾਫਟ ਵਜੋਂ ਸੰਭਾਲੋ',
          draftApplyBtn: 'ਡਰਾਫਟ ਬਾਕਸ ਵਿੱਚ ਭਰੋ',
          draftClearBtn: 'ਡਰਾਫਟ ਮਿਟਾਓ',
          draftConflict: 'ਚੇਤਾਵਨੀ: ਸਰਵਰ ਤੇ ਸੈਸ਼ਨ ਅੱਪਡੇਟ ਹੋਇਆ ਹੈ; ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਜਾਂਚੋ।',
          privacyTitle: 'ਸੈਸ਼ਨ ਕੰਟਰੋਲ ਅਤੇ ਗੋਪਨੀਯਤਾ',
          revokeBtn: 'ਸੈਸ਼ਨ ਟੋਕਨ ਰੱਦ ਕਰੋ',
          deleteBtn: 'ਸੈਸ਼ਨ ਅਤੇ ਸਾਰਾ ਇਤਿਹਾਸ ਮਿਟਾਓ',
          deleteConfirmAsk: 'ਕੀ ਤੁਸੀਂ ਪੱਕੇ ਤੌਰ ਤੇ ਇਹ ਸੈਸ਼ਨ ਅਤੇ ਕੇਸ ਫਾਈਲ ਮਿਟਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ?',
          deleteConfirmYes: 'ਹਾਂ, ਪੱਕੇ ਤੌਰ ਤੇ ਮਿਟਾਓ',
          cancelBtn: 'ਨਹੀਂ',
        }
      : {
          caseTitle: 'Prepared Case File & Next Steps',
          generateBtn: 'Confirm & Generate Case File',
          regenerateBtn: 'Update Case File',
          escalateBtn: 'Prepare CSC / Human Referral Summary',
          printBtn: 'Open Printable Dossier',
          pinnedLabel: 'Pinned Versions',
          referralSummaryTitle: 'Citizen-Ready Referral Summary',
          externalStatus: 'Not submitted externally (externalSubmissionVerified: false)',
          escReasonLabel: 'Reason for human review',
          escReasonPlaceholder: 'e.g., Land record discrepancy or unclear eligibility clause',
          escNoteLabel: 'Optional citizen note',
          escSubmit: 'Prepare Referral Summary',
          escCancel: 'Cancel',
          draftTitle: 'Local Offline Draft',
          draftSaveBtn: 'Save Composer Text Locally',
          draftApplyBtn: 'Load Into Input',
          draftClearBtn: 'Clear Draft',
          draftConflict:
            'Draft conflict detected: server session progressed past this draft’s base version. Inspect carefully before sending.',
          privacyTitle: 'Session Access & Data Deletion',
          revokeBtn: 'Revoke Session Token',
          deleteBtn: 'Delete My Session & Data',
          deleteConfirmAsk:
            'Permanently delete this service session, conversation turns, and generated case file?',
          deleteConfirmYes: 'Confirm Permanent Delete',
          cancelBtn: 'Cancel',
        };

  return (
    <div className="space-y-4">
      {/* Actions & Case File Dossier */}
      <section
        data-testid="case-file-panel"
        className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4 shadow-subtle"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="font-display font-semibold text-base text-ink inline-flex items-center gap-2">
            <FileText weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright shrink-0" />
            <span>{copy.caseTitle}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="generate-case-file-btn"
              disabled={isSubmitting || !isOnline}
              onClick={() => void onGenerateCaseFile()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-canopy hover:brightness-110 text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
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
                className="w-full min-h-[42px] rounded-xl border border-line-strong bg-surface px-3 text-xs sm:text-sm text-ink"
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
                className="min-h-[40px] px-3 rounded-lg border border-line bg-surface text-xs text-ink cursor-pointer"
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
                className="min-h-[40px] px-4 rounded-lg bg-saffron text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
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
                <div className="text-xs text-saffron-text font-medium">
                  {caseFile.readinessStatus} · {caseFile.packScope}
                </div>
              </div>
              <a
                href={serviceApi.getPrintableCaseUrl(caseFile.caseReference)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="printable-case-link"
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-line-strong bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer weight="duotone" className="w-4 h-4" />
                <span>{copy.printBtn}</span>
              </a>
            </div>

            <p className="text-xs text-ink-muted leading-relaxed">
              {language === 'hi' ? caseFile.readinessScopeNoteHi : caseFile.readinessScopeNoteEn}
            </p>

            <div className="text-[11px] font-mono text-ink-subtle space-y-0.5">
              <div>
                {copy.pinnedLabel}: journey {caseFile.pinnedMetadata.journeyVersion} · pack{' '}
                {caseFile.pinnedMetadata.knowledgePackVersion} · rules {caseFile.pinnedMetadata.ruleVersion}
              </div>
              <div>{caseFile.referralGuidance.referralType} · {copy.externalStatus}</div>
            </div>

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
            className="min-h-[38px] px-3 rounded-lg border border-line-strong bg-surface-subtle hover:bg-canvas text-xs font-medium text-ink cursor-pointer disabled:opacity-40 whitespace-nowrap"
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
            <div className="text-[11px] font-mono text-ink-muted">
              base v{localDraft.baseSessionVersion} · server v{session.version}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="apply-offline-draft-btn"
                onClick={onApplyOfflineDraft}
                className="min-h-[36px] px-3 rounded-lg bg-canopy text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowClockwise weight="bold" className="w-3.5 h-3.5" />
                <span>{copy.draftApplyBtn}</span>
              </button>
              <button
                type="button"
                data-testid="discard-offline-draft-btn"
                onClick={onDiscardOfflineDraft}
                className="min-h-[36px] px-3 rounded-lg border border-line bg-surface text-xs text-ink-muted hover:text-danger cursor-pointer"
              >
                {copy.draftClearBtn}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Session Credential & Permanent Privacy Erasure */}
      <section className="rounded-2xl border border-line bg-surface p-4 space-y-3 shadow-subtle">
        <h3 className="text-sm font-semibold text-ink inline-flex items-center gap-1.5">
          <ShieldWarning weight="duotone" className="w-4 h-4 text-ink-muted" />
          <span>{copy.privacyTitle}</span>
        </h3>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="revoke-session-btn"
            disabled={isSubmitting || !isOnline}
            onClick={() => void onRevokeSession()}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-line-strong bg-surface-subtle text-xs font-semibold text-ink cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {copy.revokeBtn}
          </button>

          <button
            type="button"
            data-testid="delete-session-btn"
            disabled={isSubmitting || !isOnline}
            onClick={() => setConfirmDeleteOpen(true)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-danger/35 bg-danger-soft text-xs font-semibold text-danger inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Trash weight="duotone" className="w-4 h-4" />
            <span>{copy.deleteBtn}</span>
          </button>
        </div>

        {confirmDeleteOpen && (
          <div className="rounded-xl border border-danger/35 bg-danger-soft p-3 space-y-2 text-xs">
            <p className="text-danger font-medium">{copy.deleteConfirmAsk}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="confirm-delete-session-btn"
                onClick={async () => {
                  setConfirmDeleteOpen(false);
                  await onDeleteSession();
                }}
                className="min-h-[38px] px-3.5 rounded-lg bg-danger text-white font-semibold cursor-pointer"
              >
                {copy.deleteConfirmYes}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="min-h-[38px] px-3 rounded-lg border border-line bg-surface text-ink cursor-pointer"
              >
                {copy.cancelBtn}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
