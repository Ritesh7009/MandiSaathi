import React, { useState } from 'react';
import {
  CheckCircle,
  Clock,
  Warning,
  CaretDown,
  CaretUp,
  PencilSimple,
  BookOpenText,
  MinusCircle,
} from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';
import type {
  ChecklistItemDto,
  IntakeSlotConfig,
  ReadinessStatus,
  ServiceSessionSnapshot,
  SourceCitationDto,
  WorkflowStage,
} from '../../types/service';

interface ReadinessChecklistPanelProps {
  session: ServiceSessionSnapshot;
  intakeSlots: IntakeSlotConfig[];
  isSubmitting: boolean;
  onPatchFacts: (updates: Record<string, unknown>) => Promise<boolean>;
}

const STAGE_STEPS: Array<{ stage: WorkflowStage; en: string; hi: string; pa: string }> = [
  { stage: 'INTENT_IDENTIFICATION', en: 'Your Need', hi: 'आपकी ज़रूरत', pa: 'ਤੁਹਾਡੀ ਲੋੜ' },
  { stage: 'INFO_COLLECTION', en: 'Your Details', hi: 'आपके विवरण', pa: 'ਤੁਹਾਡੇ ਵੇਰਵੇ' },
  { stage: 'REQUIREMENT_EVALUATION', en: 'Documents', hi: 'दस्तावेज़', pa: 'ਦਸਤਾਵੇਜ਼' },
  { stage: 'USER_CONFIRMATION', en: 'Review', hi: 'समीक्षा', pa: 'ਸਮੀਖਿਆ' },
  { stage: 'CASE_FILE_GENERATED', en: 'Summary', hi: 'सारांश', pa: 'ਸਾਰ' },
];

export function formatFriendlyReadinessLabel(status: ReadinessStatus, lang: string): string {
  const short = lang.slice(0, 2).toLowerCase();
  if (status === 'SELF_REPORTED_READY_FOR_SUBMISSION') {
    return short === 'hi'
      ? 'केंद्र पर जाने के लिए तैयार (स्व-सूचित)'
      : short === 'pa'
      ? 'ਕੇਂਦਰ ਜਾਣ ਲਈ ਤਿਆਰ (ਸਵੈ-ਦੱਸਿਆ)'
      : 'Ready for center visit (based on your answers)';
  }
  if (status === 'ESCALATED_FOR_HUMAN_ASSISTANCE') {
    return short === 'hi'
      ? 'मानव सहायता रेफ़रल तैयार'
      : short === 'pa'
      ? 'ਮਨੁੱਖੀ ਸਹਾਇਤਾ ਰੈਫਰਲ ਤਿਆਰ'
      : 'Human helpdesk referral prepared';
  }
  if (status === 'REQUIRES_CLARIFICATION_OR_REVIEW') {
    return short === 'hi'
      ? 'कुछ जानकारी स्पष्ट करनी आवश्यक है'
      : short === 'pa'
      ? 'ਕੁਝ ਜਾਣਕਾਰੀ ਸਪਸ਼ਟ ਕਰਨੀ ਲੋੜੀਂਦੀ ਹੈ'
      : 'Needs quick clarification';
  }
  return short === 'hi'
    ? 'कुछ विवरण या दस्तावेज़ अभी बाकी हैं'
    : short === 'pa'
    ? 'ਕੁਝ ਵੇਰਵੇ ਜਾਂ ਦਸਤਾਵੇਜ਼ ਹਾਲੇ ਬਾਕੀ ਹਨ'
    : 'Details or documents still needed';
}

export function formatFriendlyStageStep(stage: WorkflowStage): number {
  if (stage === 'INTENT_IDENTIFICATION' || stage === 'PATHWAY_SELECTION') return 1;
  if (stage === 'INFO_COLLECTION') return 2;
  if (stage === 'REQUIREMENT_EVALUATION' || stage === 'CHECKLIST_GENERATION' || stage === 'MISSING_INFO_RESOLUTION') return 3;
  if (stage === 'USER_CONFIRMATION' || stage === 'MOCK_REFERRAL_PREP') return 4;
  return 5;
}

export const ReadinessChecklistPanel: React.FC<ReadinessChecklistPanelProps> = ({
  session,
  intakeSlots,
  isSubmitting,
  onPatchFacts,
}) => {
  const { language } = useLanguage();
  const [editingSlotKey, setEditingSlotKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [factsOpen, setFactsOpen] = useState(Object.keys(session.collectedFacts).length > 0);
  const [checklistOpen, setChecklistOpen] = useState(true);
  const [citationsOpen, setCitationsOpen] = useState(false);

  const summary = session.readinessSummary;
  const isDemoPack = session.packScope === 'DEVELOPMENT_DEMO';
  const latestCitations: SourceCitationDto[] =
    session.turns.length > 0 ? session.turns[session.turns.length - 1]?.citations || [] : [];
  const docVersionMap = new Map(
    (session.sourceDocVersions || []).map((d) => [d.sourceId, d.version]),
  );

  const copy =
    language === 'hi'
      ? {
          stageHeading: 'प्रक्रिया की प्रगति',
          stepOf: (n: number) => `चरण ${n} / 5`,
          readinessHeading: 'दस्तावेज़ और तैयारी सूची',
          factsHeading: 'आपकी दी गई जानकारी',
          factsWarning: 'किसी भी जानकारी को बदलने पर दस्तावेज़ सूची अपने-आप अपडेट हो जाएगी।',
          emptyFacts: 'अभी तक कोई जानकारी नहीं जोड़ी गई है — ऊपर बोलें या लिखें।',
          editBtn: 'सुधारें',
          saveBtn: 'सहेजें',
          cancelBtn: 'रद्द',
          checklistHeading: 'जरूरी दस्तावेज़ व कारण',
          availableLabel: 'उपलब्ध, आपके उत्तर के अनुसार',
          stillNeededLabel: 'अभी चाहिए',
          clarificationLabel: 'स्पष्ट करें',
          notRequiredLabel: 'आवश्यक नहीं',
          notRecordedYet: 'अभी बताया नहीं गया',
          honestScopeTitle: 'यह आपकी बताई जानकारी पर आधारित तैयारी सूची है — आधिकारिक सरकारी स्वीकृति नहीं।',
          citationsBtn: isDemoPack ? 'डेमो संदर्भ स्रोत देखें' : 'स्वीकृत संदर्भ स्रोत देखें',
          sourceClassification: isDemoPack ? 'डेमो संदर्भ (गैर-आधिकारिक)' : 'आयोजक-स्वीकृत संदर्भ',
          noCitations: 'सवाल पूछने या उत्तर भेजने पर संबंधित दस्तावेज़ उद्धरण यहाँ दिखेंगे।',
          yesLabel: 'हाँ',
          noLabel: 'नहीं',
        }
      : language === 'pa'
      ? {
          stageHeading: 'ਪ੍ਰਕਿਰਿਆ ਦੀ ਤਰੱਕੀ',
          stepOf: (n: number) => `ਪੜਾਅ ${n} / 5`,
          readinessHeading: 'ਦਸਤਾਵੇਜ਼ ਅਤੇ ਤਿਆਰੀ ਸੂਚੀ',
          factsHeading: 'ਤੁਹਾਡੀ ਦਿੱਤੀ ਜਾਣਕਾਰੀ',
          factsWarning: 'ਕੋਈ ਵੀ ਜਾਣਕਾਰੀ ਬਦਲਣ ਤੇ ਦਸਤਾਵੇਜ਼ ਸੂਚੀ ਆਪਣੇ ਆਪ ਅੱਪਡੇਟ ਹੋਵੇਗੀ।',
          emptyFacts: 'ਅਜੇ ਕੋਈ ਜਾਣਕਾਰੀ ਦਰਜ ਨਹੀਂ ਹੋਈ — ਉੱਪਰ ਬੋਲੋ ਜਾਂ ਲਿਖੋ।',
          editBtn: 'ਸੁਧਾਰੋ',
          saveBtn: 'ਸੰਭਾਲੋ',
          cancelBtn: 'ਰੱਦ',
          checklistHeading: 'ਲੋੜੀਂਦੇ ਦਸਤਾਵੇਜ਼ ਅਤੇ ਕਾਰਨ',
          availableLabel: 'ਉਪਲਬਧ, ਤੁਹਾਡੇ ਜਵਾਬ ਅਨੁਸਾਰ',
          stillNeededLabel: 'ਹਾਲੇ ਚਾਹੀਦਾ ਹੈ',
          clarificationLabel: 'ਸਪਸ਼ਟ ਕਰੋ',
          notRequiredLabel: 'ਲੋੜੀਂਦਾ ਨਹੀਂ',
          notRecordedYet: 'ਹਾਲੇ ਦੱਸਿਆ ਨਹੀਂ ਗਿਆ',
          honestScopeTitle: 'ਇਹ ਤੁਹਾਡੇ ਦੱਸੇ ਵੇਰਵਿਆਂ ਤੇ ਆਧਾਰਿਤ ਤਿਆਰੀ ਸੂਚੀ ਹੈ — ਸਰਕਾਰੀ ਪ੍ਰਵਾਨਗੀ ਨਹੀਂ।',
          citationsBtn: isDemoPack ? 'ਡੈਮੋ ਹਵਾਲਾ ਸਰੋਤ ਵੇਖੋ' : 'ਪ੍ਰਵਾਨਿਤ ਹਵਾਲਾ ਸਰੋਤ ਵੇਖੋ',
          sourceClassification: isDemoPack ? 'ਡੈਮੋ ਹਵਾਲਾ (ਗੈਰ-ਸਰਕਾਰੀ)' : 'ਪ੍ਰਵਾਨਿਤ ਹਵਾਲਾ',
          noCitations: 'ਗੱਲਬਾਤ ਸ਼ੁਰੂ ਕਰਨ ਤੇ ਸਬੰਧਤ ਦਸਤਾਵੇਜ਼ ਹਵਾਲੇ ਇੱਥੇ ਦਿਸਣਗੇ।',
          yesLabel: 'ਹਾਂ',
          noLabel: 'ਨਹੀਂ',
        }
      : {
          stageHeading: 'Your Progress',
          stepOf: (n: number) => `Step ${n} of 5`,
          readinessHeading: 'Document & Readiness Checklist',
          factsHeading: 'Details You Shared',
          factsWarning: 'Updating any detail automatically recalculates what documents you need.',
          emptyFacts: 'No details recorded yet — answer the question on the left by voice or text.',
          editBtn: 'Edit',
          saveBtn: 'Save',
          cancelBtn: 'Cancel',
          checklistHeading: 'Required Documents & Why They Matter',
          availableLabel: 'Available, according to your answer',
          stillNeededLabel: 'Still needed',
          clarificationLabel: 'Needs clarification',
          notRequiredLabel: 'Not required',
          notRecordedYet: 'Not shared yet',
          honestScopeTitle: 'Preparation summary based on your answers — not an official government approval.',
          citationsBtn: isDemoPack ? 'View Demo Reference Sources' : 'View Approved Reference Sources',
          sourceClassification: isDemoPack ? 'Demo Reference (Non-Official)' : 'Organizer-Approved Reference',
          noCitations: 'Send a message or question to view exact reference passages.',
          yesLabel: 'Yes',
          noLabel: 'No',
        };

  const statusMeta = (item: ChecklistItemDto) => {
    if (item.status === 'PROVIDED') {
      return {
        label: copy.availableLabel,
        cls: 'text-canopy dark:text-canopy-bright bg-canopy-soft/80 border-canopy/25',
        Icon: CheckCircle,
      };
    }
    if (item.status === 'NEEDS_CLARIFICATION' || item.evidenceCategory === 'UNRESOLVED') {
      return {
        label: copy.clarificationLabel,
        cls: 'text-saffron-text bg-saffron-soft border-saffron/30',
        Icon: Warning,
      };
    }
    if (item.status === 'NOT_APPLICABLE') {
      return {
        label: copy.notRequiredLabel,
        cls: 'text-ink-muted bg-surface-subtle border-line',
        Icon: MinusCircle,
      };
    }
    return {
      label: copy.stillNeededLabel,
      cls: 'text-danger bg-danger-soft border-danger/25',
      Icon: Clock,
    };
  };

  const openEditor = (slot: IntakeSlotConfig, currentVal: unknown) => {
    setEditingSlotKey(slot.slotKey);
    setEditValue(currentVal !== undefined && currentVal !== null ? String(currentVal) : '');
  };

  const submitEdit = async (slot: IntakeSlotConfig) => {
    let parsed: unknown = editValue.trim();
    if (slot.valueType === 'boolean') {
      parsed = editValue === 'true';
    } else if (slot.valueType === 'number') {
      const n = Number(editValue);
      if (!Number.isFinite(n)) return;
      parsed = n;
    }
    const ok = await onPatchFacts({ [slot.slotKey]: parsed });
    if (ok) {
      setEditingSlotKey(null);
    }
  };

  const formatFactValue = (val: string | number | boolean): string => {
    if (typeof val === 'boolean') return val ? copy.yesLabel : copy.noLabel;
    if (val === 'OWNER') {
      return language === 'hi' ? 'मेरी अपनी ज़मीन' : language === 'pa' ? 'ਮੇਰੀ ਆਪਣੀ ਜ਼ਮੀਨ' : 'My own land';
    }
    if (val === 'TENANT_LEASE') {
      return language === 'hi'
        ? 'किराए / ठेके की ज़मीन'
        : language === 'pa'
        ? 'ਕਿਰਾਏ / ਠੇਕੇ ਦੀ ਜ਼ਮੀਨ'
        : 'Rented / leased land';
    }
    if (val === 'SHARECROPPER') {
      return language === 'hi'
        ? 'बटाई की ज़मीन'
        : language === 'pa'
        ? 'ਬਟਾਈ ਦੀ ਜ਼ਮੀਨ'
        : 'Sharecropped land';
    }
    if (val === 'UNSURE') {
      return language === 'hi' ? 'स्पष्ट नहीं' : language === 'pa' ? 'ਪੱਕਾ ਨਹੀਂ' : "I'm not sure";
    }
    return String(val).replace(/_/g, ' ');
  };

  const stepNumber = formatFriendlyStageStep(session.currentStage);
  const stageLabel = (item: (typeof STAGE_STEPS)[number]) =>
    language === 'hi' ? item.hi : language === 'pa' ? item.pa : item.en;

  const readinessHeadline =
    language === 'hi' ? summary.readinessScopeNoteHi : summary.readinessScopeNoteEn;
  const friendlyStatus = formatFriendlyReadinessLabel(summary.readinessStatus, language);

  return (
    <div className="space-y-4" data-testid="readiness-checklist-panel">
      {/* Friendly Step Progress (Mobile progress bar + non-truncating desktop stepper) */}
      <section className="rounded-2xl border border-line bg-surface p-4 space-y-3 shadow-subtle">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-ink">{copy.stageHeading}</span>
          <span className="font-medium text-canopy dark:text-canopy-bright tnum">
            {copy.stepOf(stepNumber)}
          </span>
        </div>

        {/* Mobile single-step summary + progress bar */}
        <div className="sm:hidden space-y-2" data-testid="mobile-progress-bar">
          <div className="text-sm font-semibold text-ink">
            {stepNumber}. {stageLabel(STAGE_STEPS[Math.min(STAGE_STEPS.length - 1, Math.max(0, stepNumber - 1))]!)}
          </div>
          <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
            <div
              className="h-full rounded-full bg-canopy transition-all duration-300"
              style={{ width: `${Math.round((stepNumber / STAGE_STEPS.length) * 100)}%` }}
            />
          </div>
        </div>

        {/* Tablet/Desktop readable 5-step grid (zero truncation) */}
        <ol className="hidden sm:grid sm:grid-cols-5 gap-2">
          {STAGE_STEPS.map((step, idx) => {
            const isCurrent = stepNumber === idx + 1;
            const isDone = stepNumber > idx + 1;
            return (
              <li
                key={step.stage}
                aria-current={isCurrent ? 'step' : undefined}
                className={`rounded-xl px-2 py-2 border text-xs leading-tight transition-colors ${
                  isCurrent
                    ? 'border-canopy bg-canopy-soft text-canopy dark:text-canopy-bright font-semibold'
                    : isDone
                    ? 'border-canopy/30 bg-surface-subtle text-ink'
                    : 'border-line bg-surface-subtle/50 text-ink-muted'
                }`}
              >
                <span className="font-mono tnum text-[11px] block mb-0.5">{idx + 1}.</span>
                <span className="block break-words">{stageLabel(step)}</span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Honest Readiness & Document Checklist */}
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4 shadow-subtle">
        <div className="space-y-1.5 border-b border-line pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-base text-ink">
              {copy.readinessHeading}
            </h2>
            <span className="text-xs font-semibold text-canopy dark:text-canopy-bright">
              {friendlyStatus}
            </span>
          </div>
          <p className="text-xs text-saffron-text font-medium">{copy.honestScopeTitle}</p>
          <p className="text-xs text-ink-muted leading-relaxed">{readinessHeadline}</p>
        </div>

        {/* Collapsible Details Shared */}
        <div className="space-y-2">
          <button
            type="button"
            aria-expanded={factsOpen}
            onClick={() => setFactsOpen((v) => !v)}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-subtle border border-line text-xs sm:text-sm font-semibold text-ink cursor-pointer"
          >
            <span>{copy.factsHeading}</span>
            {factsOpen ? <CaretUp weight="bold" className="w-4 h-4" /> : <CaretDown weight="bold" className="w-4 h-4" />}
          </button>

          {factsOpen && (
            <div className="space-y-2 pt-1">
              <p className="text-xs text-ink-muted">{copy.factsWarning}</p>
              {intakeSlots.length === 0 ? (
                <p className="text-xs text-ink-muted">{copy.emptyFacts}</p>
              ) : (
                <div className="divide-y divide-line border border-line rounded-xl overflow-hidden bg-canvas/40">
                  {intakeSlots.map((slot) => {
                    const fact = session.collectedFacts[slot.slotKey];
                    const isEditing = editingSlotKey === slot.slotKey;
                    const slotLabel =
                      language === 'hi'
                        ? slot.labelHi
                        : language === 'pa' && slot.labelPa
                        ? slot.labelPa
                        : slot.labelEn;

                    return (
                      <div key={slot.slotKey} className="p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ink">{slotLabel}</div>
                            <div className="text-xs text-ink-muted mt-0.5">
                              {fact ? (
                                <span className="font-semibold text-ink">{formatFactValue(fact.value)}</span>
                              ) : (
                                <span>{copy.notRecordedYet}</span>
                              )}
                            </div>
                          </div>

                          {!isEditing && (
                            <button
                              type="button"
                              data-testid={`edit-fact-${slot.slotKey}`}
                              onClick={() => openEditor(slot, fact?.value)}
                              className="min-h-[44px] px-3 py-1 rounded-lg border border-line hover:border-canopy/50 bg-surface text-xs font-medium text-ink inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              <PencilSimple weight="bold" className="w-3.5 h-3.5" />
                              <span>{copy.editBtn}</span>
                            </button>
                          )}
                        </div>

                        {isEditing && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {slot.valueType === 'boolean' ? (
                              <select
                                aria-label={slotLabel}
                                value={editValue || 'true'}
                                onChange={(e) => setEditValue(e.target.value)}
                                className="min-h-[44px] rounded-lg border border-line-strong bg-surface px-3 text-xs text-ink"
                              >
                                <option value="true">{copy.yesLabel}</option>
                                <option value="false">{copy.noLabel}</option>
                              </select>
                            ) : slot.valueType === 'enum' && slot.enumValues?.length ? (
                              <select
                                aria-label={slotLabel}
                                value={editValue || slot.enumValues[0]}
                                onChange={(e) => setEditValue(e.target.value)}
                                className="min-h-[44px] rounded-lg border border-line-strong bg-surface px-3 text-xs text-ink"
                              >
                                {slot.enumValues.map((val) => (
                                  <option key={val} value={val}>
                                    {formatFactValue(val)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={slot.valueType === 'number' ? 'number' : 'text'}
                                aria-label={slotLabel}
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                className="min-h-[44px] flex-1 min-w-[140px] rounded-lg border border-line-strong bg-surface px-3 text-xs text-ink"
                              />
                            )}

                            <button
                              type="button"
                              data-testid={`save-fact-${slot.slotKey}`}
                              disabled={isSubmitting}
                              onClick={() => void submitEdit(slot)}
                              className="min-h-[44px] px-4 rounded-lg bg-canopy text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {copy.saveBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSlotKey(null)}
                              className="min-h-[44px] px-3 rounded-lg border border-line bg-surface-subtle text-xs text-ink cursor-pointer"
                            >
                              {copy.cancelBtn}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Collapsible Checklist Items with Plain-Language Explanation */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            data-testid="toggle-checklist-section"
            aria-expanded={checklistOpen}
            onClick={() => setChecklistOpen((v) => !v)}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-subtle border border-line text-xs sm:text-sm font-semibold text-ink cursor-pointer"
          >
            <span>
              {copy.checklistHeading} ({summary.checklist.length})
            </span>
            {checklistOpen ? <CaretUp weight="bold" className="w-4 h-4" /> : <CaretDown weight="bold" className="w-4 h-4" />}
          </button>

          {checklistOpen && (
            <div className="divide-y divide-line border border-line rounded-xl overflow-hidden">
              {summary.checklist.map((item) => {
                const meta = statusMeta(item);
                const Icon = meta.Icon;
                const title =
                  language === 'hi' ? item.titleHi : language === 'pa' && item.titlePa ? item.titlePa : item.titleEn;
                const guidance = language === 'hi' ? item.guidanceHi : item.guidanceEn;
                return (
                  <div
                    key={item.docCode}
                    data-testid={`checklist-item-${item.docCode}`}
                    className="p-3 bg-surface space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-medium text-xs sm:text-sm text-ink">{title}</div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-xs font-semibold shrink-0 ${meta.cls}`}
                      >
                        <Icon weight="duotone" className="w-3.5 h-3.5 shrink-0" />
                        <span>{meta.label}</span>
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted leading-relaxed">{guidance}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Collapsible Source Citations Drawer */}
        <div className="border-t border-line pt-3">
          <button
            type="button"
            data-testid="toggle-citations-drawer"
            aria-expanded={citationsOpen}
            onClick={() => setCitationsOpen((o) => !o)}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-subtle hover:bg-canvas border border-line text-xs font-semibold text-ink cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpenText weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
              <span>
                {copy.citationsBtn} ({latestCitations.length})
              </span>
            </span>
            {citationsOpen ? (
              <CaretUp weight="bold" className="w-4 h-4" />
            ) : (
              <CaretDown weight="bold" className="w-4 h-4" />
            )}
          </button>

          {citationsOpen && (
            <div data-testid="citations-drawer-content" className="mt-2.5 space-y-2">
              <div className="text-[11px] font-medium text-saffron-text px-1">
                {copy.sourceClassification} · {session.knowledgePackVersion}
              </div>
              {latestCitations.length === 0 ? (
                <p className="text-xs text-ink-muted px-1">{copy.noCitations}</p>
              ) : (
                latestCitations.map((c, idx) => {
                  const docVer = docVersionMap.get(c.sourceId) || session.knowledgePackVersion;
                  return (
                    <div
                      key={`${c.sourceId}-${idx}`}
                      className="rounded-xl border border-line bg-canvas/50 p-3 space-y-1 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-semibold text-ink">{c.documentTitle}</span>
                        <span className="text-[11px] text-ink-muted font-mono">v{docVer}</span>
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {c.sourceId} · {c.pageOrSection} · {copy.sourceClassification}
                      </div>
                      <p className="text-ink-muted leading-relaxed">{c.relevantText}</p>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
