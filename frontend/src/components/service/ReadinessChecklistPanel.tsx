import React, { useState } from 'react';
import {
  CheckCircle,
  Clock,
  Warning,
  CaretDown,
  CaretUp,
  PencilSimple,
  BookOpenText,
} from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';
import type {
  ChecklistItemDto,
  IntakeSlotConfig,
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
  { stage: 'INTENT_IDENTIFICATION', en: 'Understand Need', hi: 'उद्देश्य पहचान', pa: 'ਲੋੜ ਪਛਾਣ' },
  { stage: 'INFO_COLLECTION', en: 'Collect Details', hi: 'विवरण संग्रह', pa: 'ਵੇਰਵਾ ਇਕੱਤਰ' },
  { stage: 'REQUIREMENT_EVALUATION', en: 'Check Rules', hi: 'नियम जांच', pa: 'ਨਿਯਮ ਜਾਂਚ' },
  { stage: 'USER_CONFIRMATION', en: 'Citizen Review', hi: 'नागरिक पुष्टि', pa: 'ਨਾਗਰਿਕ ਪੁਸ਼ਟੀ' },
  { stage: 'CASE_FILE_GENERATED', en: 'Case File Ready', hi: 'केस फ़ाइल तैयार', pa: 'ਕੇਸ ਫਾਈਲ ਤਿਆਰ' },
];

export const ReadinessChecklistPanel: React.FC<ReadinessChecklistPanelProps> = ({
  session,
  intakeSlots,
  isSubmitting,
  onPatchFacts,
}) => {
  const { language } = useLanguage();
  const [editingSlotKey, setEditingSlotKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [citationsOpen, setCitationsOpen] = useState(false);

  const summary = session.readinessSummary;
  const latestCitations: SourceCitationDto[] =
    session.turns.length > 0 ? session.turns[session.turns.length - 1]?.citations || [] : [];

  const copy =
    language === 'hi'
      ? {
          stageHeading: 'प्रक्रिया चरण',
          readinessHeading: 'तैयारी और दस्तावेज़ जांच सूची',
          factsHeading: 'नागरिक द्वारा बताए गए विवरण',
          factsWarning:
            'ध्यान दें: कोई विवरण बदलने पर नियमों की पुनः जांच होगी और पिछली पुष्टि रीसेट हो जाएगी।',
          emptyFacts: 'अभी तक कोई विवरण दर्ज नहीं हुआ है — बोलकर बताएं या नीचे चुनें।',
          editBtn: 'बदलें',
          saveBtn: 'अपडेट करें',
          cancelBtn: 'रद्द',
          checklistHeading: 'आवश्यक दस्तावेज़ एवं नियम स्थिति',
          confirmedReported: 'पुष्ट (नागरिक-सूचित)',
          awaitingConfirm: 'पुष्टि लंबित (आवेदन में दर्ज)',
          missingLabel: 'अनुपलब्ध / आवश्यक',
          clarificationLabel: 'स्पष्टीकरण आवश्यक',
          notApplicableLabel: 'लागू नहीं',
          honestScopeTitle: 'स्व-घोषित तैयारी — आधिकारिक सरकारी स्वीकृति नहीं',
          citationsBtn: 'स्रोत दस्तावेज़ एवं संदर्भ देखें',
          noCitations: 'अभी तक कोई सत्रीय उद्धरण लॉग नहीं हुआ है।',
          quickSetPrefix: 'सीधे चुनें:',
        }
      : language === 'pa'
      ? {
          stageHeading: 'ਪ੍ਰਕਿਰਿਆ ਪੜਾਅ',
          readinessHeading: 'ਤਿਆਰੀ ਅਤੇ ਦਸਤਾਵੇਜ਼ ਸੂਚੀ',
          factsHeading: 'ਨਾਗਰਿਕ ਵੱਲੋਂ ਦੱਸੇ ਵੇਰਵੇ',
          factsWarning: 'ਨੋਟ: ਵੇਰਵਾ ਬਦਲਣ ਤੇ ਨਿਯਮਾਂ ਦੀ ਮੁੜ ਜਾਂਚ ਹੋਵੇਗੀ ਅਤੇ ਪਿਛਲੀ ਪੁਸ਼ਟੀ ਰੀਸੈੱਟ ਹੋਵੇਗੀ।',
          emptyFacts: 'ਅਜੇ ਕੋਈ ਵੇਰਵਾ ਦਰਜ ਨਹੀਂ ਹੋਇਆ — ਬੋਲ ਕੇ ਦੱਸੋ ਜਾਂ ਹੇਠਾਂ ਚੁਣੋ।',
          editBtn: 'ਬਦਲੋ',
          saveBtn: 'ਅੱਪਡੇਟ',
          cancelBtn: 'ਰੱਦ',
          checklistHeading: 'ਦਸਤਾਵੇਜ਼ ਅਤੇ ਨਿਯਮ ਸਥਿਤੀ',
          confirmedReported: 'ਪੁਸ਼ਟ (ਨਾਗਰਿਕ-ਦੱਸਿਆ)',
          awaitingConfirm: 'ਪੁਸ਼ਟੀ ਬਾਕੀ',
          missingLabel: 'ਘਾਟ / ਲੋੜੀਂਦਾ',
          clarificationLabel: 'ਸਪਸ਼ਟੀਕਰਨ ਲੋੜੀਂਦਾ',
          notApplicableLabel: 'ਲਾਗੂ ਨਹੀਂ',
          honestScopeTitle: 'ਸਵੈ-ਘੋਸ਼ਿਤ ਤਿਆਰੀ — ਸਰਕਾਰੀ ਪ੍ਰਵਾਨਗੀ ਨਹੀਂ',
          citationsBtn: 'ਸਰੋਤ ਦਸਤਾਵੇਜ਼ ਅਤੇ ਹਵਾਲੇ ਵੇਖੋ',
          noCitations: 'ਅਜੇ ਕੋਈ ਹਵਾਲਾ ਦਰਜ ਨਹੀਂ ਹੋਇਆ।',
          quickSetPrefix: 'ਸਿੱਧਾ ਚੁਣੋ:',
        }
      : {
          stageHeading: 'Journey Progress',
          readinessHeading: 'Readiness & Document Checklist',
          factsHeading: 'Citizen-Reported Details',
          factsWarning:
            'Editing any fact triggers deterministic rule re-evaluation and resets prior confirmation.',
          emptyFacts: 'No details recorded yet — speak, type, or use quick selectors below.',
          editBtn: 'Edit',
          saveBtn: 'Save',
          cancelBtn: 'Cancel',
          checklistHeading: 'Document & Eligibility Checklist',
          confirmedReported: 'Confirmed (Citizen-Reported)',
          awaitingConfirm: 'Awaiting Citizen Confirmation',
          missingLabel: 'Missing Required Item',
          clarificationLabel: 'Needs Clarification',
          notApplicableLabel: 'Not Applicable',
          honestScopeTitle: 'Self-reported preparation summary — not official government verification',
          citationsBtn: 'Source Documents & Grounded Passages',
          noCitations: 'Send or confirm a message to inspect grounded document citations.',
          quickSetPrefix: 'Set directly:',
        };

  const statusMeta = (item: ChecklistItemDto) => {
    if (item.evidenceCategory === 'CONFIRMED_CONVERSATIONAL') {
      return {
        label: copy.confirmedReported,
        cls: 'text-canopy dark:text-canopy-bright',
        Icon: CheckCircle,
      };
    }
    if (item.evidenceCategory === 'CITIZEN_REPORTED' && item.status === 'PROVIDED') {
      return {
        label: copy.awaitingConfirm,
        cls: 'text-canopy dark:text-canopy-bright',
        Icon: Clock,
      };
    }
    if (item.status === 'NEEDS_CLARIFICATION' || item.evidenceCategory === 'UNRESOLVED') {
      return {
        label: copy.clarificationLabel,
        cls: 'text-saffron-text',
        Icon: Warning,
      };
    }
    if (item.status === 'NOT_APPLICABLE') {
      return {
        label: copy.notApplicableLabel,
        cls: 'text-ink-muted',
        Icon: Clock,
      };
    }
    return {
      label: copy.missingLabel,
      cls: 'text-danger',
      Icon: Warning,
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

  const stageLabel = (item: typeof STAGE_STEPS[number]) =>
    language === 'hi' ? item.hi : language === 'pa' ? item.pa : item.en;

  const readinessHeadline =
    language === 'hi' ? summary.readinessScopeNoteHi : summary.readinessScopeNoteEn;

  return (
    <div className="space-y-5" data-testid="readiness-checklist-panel">
      {/* Workflow Stepper */}
      <section className="rounded-2xl border border-line bg-surface p-4 space-y-3 shadow-subtle">
        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
          <span className="font-semibold text-ink">{copy.stageHeading}</span>
          <span className="font-mono tnum">
            {session.currentStage} · v{session.version}
          </span>
        </div>

        <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STAGE_STEPS.map((step, idx) => {
            const isCurrent = session.currentStage === step.stage;
            return (
              <li
                key={step.stage}
                className={`rounded-xl px-2.5 py-2 border text-xs transition-colors ${
                  isCurrent
                    ? 'border-canopy bg-canopy-soft text-canopy dark:text-canopy-bright font-semibold'
                    : 'border-line bg-surface-subtle/50 text-ink-muted'
                }`}
              >
                <span className="font-mono tnum text-[11px] block">0{idx + 1}</span>
                <span className="block truncate">{stageLabel(step)}</span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Honest Readiness Summary */}
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4 shadow-subtle">
        <div className="space-y-1.5 border-b border-line pb-3">
          <h2 className="font-display font-semibold text-base text-ink">
            {copy.readinessHeading}
          </h2>
          <p className="text-xs font-medium text-saffron-text">
            {copy.honestScopeTitle} · {summary.readinessStatus}
          </p>
          <p className="text-xs text-ink-muted leading-relaxed">{readinessHeadline}</p>
        </div>

        {/* Collected Facts + Inline Edit / Deterministic Form Fallback */}
        <div className="space-y-2.5">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-ink">{copy.factsHeading}</h3>
            <p className="text-xs text-ink-muted">{copy.factsWarning}</p>
          </div>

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
                            <>
                              <span className="font-medium text-ink">{String(fact.value)}</span>
                              <span aria-hidden="true"> · </span>
                              <span>
                                {fact.provenance === 'CONFIRMED_CONVERSATIONAL'
                                  ? copy.confirmedReported
                                  : copy.awaitingConfirm}
                              </span>
                            </>
                          ) : (
                            <span>{copy.missingLabel}</span>
                          )}
                        </div>
                      </div>

                      {!isEditing && (
                        <button
                          type="button"
                          data-testid={`edit-fact-${slot.slotKey}`}
                          onClick={() => openEditor(slot, fact?.value)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg border border-line hover:border-canopy/50 bg-surface text-xs font-medium text-ink inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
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
                            className="min-h-[40px] rounded-lg border border-line-strong bg-surface px-2.5 text-xs text-ink"
                          >
                            <option value="true">{language === 'hi' ? 'हाँ (Yes)' : 'Yes (true)'}</option>
                            <option value="false">{language === 'hi' ? 'नहीं (No)' : 'No (false)'}</option>
                          </select>
                        ) : slot.valueType === 'enum' && slot.enumValues?.length ? (
                          <select
                            aria-label={slotLabel}
                            value={editValue || slot.enumValues[0]}
                            onChange={(e) => setEditValue(e.target.value)}
                            className="min-h-[40px] rounded-lg border border-line-strong bg-surface px-2.5 text-xs text-ink"
                          >
                            {slot.enumValues.map((val) => (
                              <option key={val} value={val}>
                                {val}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type={slot.valueType === 'number' ? 'number' : 'text'}
                            aria-label={slotLabel}
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            className="min-h-[40px] flex-1 min-w-[140px] rounded-lg border border-line-strong bg-surface px-2.5 text-xs text-ink"
                          />
                        )}

                        <button
                          type="button"
                          data-testid={`save-fact-${slot.slotKey}`}
                          disabled={isSubmitting}
                          onClick={() => void submitEdit(slot)}
                          className="min-h-[40px] px-3 rounded-lg bg-canopy text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {copy.saveBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSlotKey(null)}
                          className="min-h-[40px] px-3 rounded-lg border border-line bg-surface-subtle text-xs text-ink cursor-pointer"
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

        {/* Checklist Items */}
        <div className="space-y-2.5 pt-2">
          <h3 className="text-sm font-semibold text-ink">{copy.checklistHeading}</h3>
          <div className="divide-y divide-line border border-line rounded-xl overflow-hidden">
            {summary.checklist.map((item) => {
              const meta = statusMeta(item);
              const Icon = meta.Icon;
              const title = language === 'hi' ? item.titleHi : language === 'pa' && item.titlePa ? item.titlePa : item.titleEn;
              const guidance = language === 'hi' ? item.guidanceHi : item.guidanceEn;
              return (
                <div
                  key={item.docCode}
                  data-testid={`checklist-item-${item.docCode}`}
                  className="p-3 bg-surface space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium text-xs sm:text-sm text-ink">{title}</div>
                    <div className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${meta.cls}`}>
                      <Icon weight="duotone" className="w-4 h-4 shrink-0" />
                      <span>{meta.label}</span>
                    </div>
                  </div>
                  <p className="text-xs text-ink-muted leading-relaxed">{guidance}</p>
                  <p className="text-[11px] font-mono text-ink-subtle">
                    {item.requirementType} · {item.sourceId} · {item.pageOrSection}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Source Citations Drawer */}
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
              {latestCitations.length === 0 ? (
                <p className="text-xs text-ink-muted px-1">{copy.noCitations}</p>
              ) : (
                latestCitations.map((c, idx) => (
                  <div
                    key={`${c.sourceId}-${idx}`}
                    className="rounded-xl border border-line bg-canvas/50 p-3 space-y-1 text-xs"
                  >
                    <div className="font-semibold text-ink">{c.documentTitle}</div>
                    <div className="font-mono text-[11px] text-ink-muted">
                      {c.sourceId} · v{c.version} · {c.pageOrSection} · {c.packScope}
                    </div>
                    <p className="text-ink-muted leading-relaxed">{c.relevantText}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
