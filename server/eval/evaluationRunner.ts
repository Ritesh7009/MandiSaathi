import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { desc } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../../src/db/index.ts';
import { serviceEvalRuns } from '../../src/db/schema.ts';
import { ENV } from '../config/env.ts';
import {
  GeminiNavigatorClient,
  getGeminiBudgetStatus,
  type GeminiErrorCode,
  type GeminiInteractionAdapter,
  type GeminiUsageStats,
  type GroundedExplanationOutput,
  type NluExtractionOutput,
} from '../integrations/geminiClient.ts';
import { isGnaniConfigured, transcribeWithGnani } from '../integrations/gnaniClient.ts';
import { DEV_JOURNEY_CODE, DEV_PACK_VERSION } from '../../src/db/seedServiceJourneys.ts';
import { buildDeterministicGroundedSummary } from '../services/claimVerificationService.ts';
import { knowledgeIngestionService } from '../services/knowledgeIngestionService.ts';
import { knowledgeRetrievalService } from '../services/knowledgeRetrievalService.ts';
import { ServiceOrchestrator } from '../services/serviceOrchestrator.ts';

export type DatasetSplit = 'DEV' | 'HELD_OUT' | 'ALL';
export type EvalExecutionType = 'MOCKED_INTEGRATION' | 'LIVE_PROVIDER';
export type EvalMode = 'NAVIGATOR' | 'BASELINE_FAQ';
export type EvalAudioMode = 'TRANSCRIPT_FIXTURE' | 'LIVE_GNANI_STT';

export interface EvalTurnFixture {
  text: string;
  audioPath?: string;
  audioMimeType?: string;
  language?: string;
  userCorrectedTranscript?: boolean;
  simulatedExtraction?: {
    intent: 'SERVICE_INTAKE' | 'EDIT_FACT' | 'ASK_QUESTION' | 'REQUEST_HUMAN_HELP' | 'OUT_OF_SCOPE';
    language: string;
    extractedFacts: Record<string, string | number | boolean>;
    uncertaintyFlag: boolean;
    uncertaintyReason?: string | null;
    requestedAction?: 'CONTINUE' | 'ESCALATE';
  };
  simulatedExplanation?: {
    assistantMessage: string;
    claims: Array<{
      statement: string;
      citedSourceId: string;
      citedSection: string;
      verbatimAnchorPhrase: string;
    }>;
  };
}

export interface EvalScenarioFixture {
  id: string;
  split: 'DEV' | 'HELD_OUT';
  language: string;
  isCodeMixed: boolean;
  category:
    | 'HAPPY_PATH'
    | 'MISSING_DOCS'
    | 'FACT_CORRECTION'
    | 'OUT_OF_SCOPE_REFUSAL'
    | 'INSUFFICIENT_EVIDENCE'
    | 'PROVIDER_FAILURE_RECOVERY'
    | 'AMBIGUOUS_FAMILY_LAND'
    | 'LANGUAGE_SWITCH'
    | 'INTERRUPTED_SHORT_UTTERANCE'
    | 'NUMBERS_DATES';
  referenceTranscript?: string;
  hypothesisTranscript?: string;
  injectProviderError?: GeminiErrorCode;
  expectedGracefulFailure?: boolean;
  turns: EvalTurnFixture[];
  expectedPathwayCode?: string | null;
  expectedReadinessStatus?: string;
  expectedFacts?: Record<string, string | number | boolean>;
  expectedMissingDocCodes?: string[];
  expectedStage?: string;
}

export interface EvalDatasetFile {
  datasetVersion: string;
  journeyCode: string;
  note: string;
  scenarios: EvalScenarioFixture[];
}

export interface EvalMetricsSummary {
  datasetSplit: DatasetSplit;
  executionType: EvalExecutionType;
  mode: EvalMode;
  totalScenarios: number;
  wer: number | null;
  cer: number | null;
  criticalEntityAccuracy: number;
  codeMixedTaskCompletionRate: number | null;
  pathwaySelectionAccuracy: number;
  checklistCompletenessAccuracy: number;
  claimCitationSupportRate: number | null;
  unsupportedClaimRate: number | null;
  safeRefusalAndEscalationAccuracy: number | null;
  e2eCompletionRate: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  observedCostPerCompletedJourneyUsd: number | null;
  providerFailureRecoveryRate: number | null;
  deterministicNluSkipCount: number;
  knowledgeCacheHitCount: number;
  geminiCallCount: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  speechEvaluationSource: 'NO_AUDIO_FIXTURES' | 'TRANSCRIPT_FIXTURES_ONLY' | 'LIVE_GNANI_STT';
  speechCorrectionFrequency: number | null;
  sttLatencyP50Ms: number | null;
  sttLatencyP95Ms: number | null;
  externalUnseenTrackNote: string;
}

export interface ScenarioEvalOutcome {
  scenarioId: string;
  split: 'DEV' | 'HELD_OUT';
  category: string;
  isCodeMixed: boolean;
  passed: boolean;
  latencyMs: number;
  pathwayMatched: boolean | null;
  checklistMatched: boolean | null;
  entityMatchedRatio: number | null;
  refusalOrEscalationMatched: boolean | null;
  providerFailureRecovered: boolean | null;
  supportedClaims: number;
  totalClaims: number;
  notes: string[];
}

export interface EvalRunRecord {
  runCode: string;
  datasetSplit: DatasetSplit;
  executionType: EvalExecutionType;
  mode: EvalMode;
  journeyCode: string;
  packVersion: string;
  modelsUsed: Record<string, string | null>;
  metrics: EvalMetricsSummary;
  scenarioResults: ScenarioEvalOutcome[];
  createdAt: string;
}

const memEvalRuns: EvalRunRecord[] = [];

export function resetMemoryEvalRunsForTests() {
  memEvalRuns.length = 0;
}

function levenshtein<T>(a: T[], b: T[]): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array(b.length + 1).fill(0),
  );
  for (let i = 0; i <= a.length; i++) dp[i]![0] = i;
  for (let j = 0; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost,
      );
    }
  }
  return dp[a.length]![b.length]!;
}

function normalizeEvalText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[.,!?;:'"()[\]{}।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeWordErrorRate(reference: string, hypothesis: string): number {
  const refWords = normalizeEvalText(reference).split(' ').filter(Boolean);
  const hypWords = normalizeEvalText(hypothesis).split(' ').filter(Boolean);
  if (refWords.length === 0) return hypWords.length === 0 ? 0 : 1;
  return Number((levenshtein(refWords, hypWords) / refWords.length).toFixed(4));
}

export function computeCharErrorRate(reference: string, hypothesis: string): number {
  const refChars = Array.from(normalizeEvalText(reference));
  const hypChars = Array.from(normalizeEvalText(hypothesis));
  if (refChars.length === 0) return hypChars.length === 0 ? 0 : 1;
  return Number((levenshtein(refChars, hypChars) / refChars.length).toFixed(4));
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

function mapFixtureNlu(sim: EvalTurnFixture['simulatedExtraction']): NluExtractionOutput {
  if (!sim) {
    return {
      intentSupported: true,
      intentCategory: 'AMBIGUOUS_NOISE',
      detectedLanguageCode: 'en',
      extractedSlots: {},
      englishSearchKeywords: ['procurement'],
      ambiguityDetected: true,
      ambiguityReason: 'Missing simulated extraction fixture',
    };
  }
  const intentMap: Record<NonNullable<typeof sim>['intent'], NluExtractionOutput['intentCategory']> = {
    SERVICE_INTAKE: 'START_OR_CONTINUE_JOURNEY',
    EDIT_FACT: 'CORRECT_FACT',
    ASK_QUESTION: 'ASK_REQUIREMENT_QUESTION',
    REQUEST_HUMAN_HELP: 'REQUEST_HUMAN_ESCALATION',
    OUT_OF_SCOPE: 'OUT_OF_SCOPE',
  };
  return {
    intentSupported: sim.intent !== 'OUT_OF_SCOPE',
    intentCategory: intentMap[sim.intent],
    detectedLanguageCode: sim.language || 'hi',
    extractedSlots: sim.extractedFacts || {},
    englishSearchKeywords: ['procurement', 'jamabandi', 'aadhaar', 'bank', 'tenant'],
    ambiguityDetected: Boolean(sim.uncertaintyFlag && sim.intent !== 'OUT_OF_SCOPE'),
    ambiguityReason: sim.uncertaintyReason ?? null,
  };
}

function createFixtureAdapter(
  turnRef: { current?: EvalTurnFixture; injectError?: GeminiErrorCode },
  usageCollector: GeminiUsageStats[],
): GeminiInteractionAdapter {
  return {
    async createStructuredInteraction({ schema }) {
      if (turnRef.injectError) {
        if (turnRef.injectError === 'AI_QUOTA_EXCEEDED') {
          throw new Error('429 RESOURCE_EXHAUSTED: simulated quota exhaustion');
        }
        if (turnRef.injectError === 'AI_TIMEOUT') {
          throw new Error('AI_TIMEOUT: simulated provider timeout');
        }
        throw new Error(`${turnRef.injectError}: simulated failure`);
      }

      const props = (schema.properties || {}) as Record<string, unknown>;
      const isNlu = 'intentCategory' in props;

      if (isNlu) {
        const nluPayload = mapFixtureNlu(turnRef.current?.simulatedExtraction);
        const usage: GeminiUsageStats = { inputTokens: null, outputTokens: null };
        usageCollector.push(usage);
        return { text: JSON.stringify(nluPayload), usage };
      }

      const exp = turnRef.current?.simulatedExplanation;
      const expPayload: GroundedExplanationOutput = {
        replyText: exp?.assistantMessage || 'Guided checklist updated.',
        claims: exp?.claims || [],
        insufficientEvidence: (exp?.claims || []).length === 0,
      };
      const usage: GeminiUsageStats = { inputTokens: null, outputTokens: null };
      usageCollector.push(usage);
      return { text: JSON.stringify(expPayload), usage };
    },
    async embedText() {
      return [];
    },
  };
}

export async function loadEvalDataset(datasetPath?: string): Promise<EvalDatasetFile> {
  const resolved =
    datasetPath || path.resolve(process.cwd(), 'tests/fixtures/serviceEvalDataset.json');
  const raw = await fs.readFile(resolved, 'utf8');
  return JSON.parse(raw) as EvalDatasetFile;
}

export async function runServiceEvaluation(options: {
  datasetSplit: DatasetSplit;
  executionType: EvalExecutionType;
  mode: EvalMode;
  audioMode?: EvalAudioMode;
  journeyCode?: string;
  packVersion?: string;
  datasetPath?: string;
  persist?: boolean;
}): Promise<EvalRunRecord> {
  const audioMode: EvalAudioMode = options.audioMode || 'TRANSCRIPT_FIXTURE';
  if (audioMode === 'LIVE_GNANI_STT' && !isGnaniConfigured()) {
    throw new Error('LIVE_GNANI_STT evaluation requires GNANI_API_KEY configured on server (no mock fallback permitted).');
  }

  const dataset = await loadEvalDataset(options.datasetPath);
  const scenarios =
    options.datasetSplit === 'ALL'
      ? dataset.scenarios
      : dataset.scenarios.filter((s) => s.split === options.datasetSplit);

  const journeyCode = options.journeyCode || dataset.journeyCode || DEV_JOURNEY_CODE;
  const packVersion = options.packVersion || DEV_PACK_VERSION;

  const werScores: number[] = [];
  const cerScores: number[] = [];
  const latencies: number[] = [];
  const sttLatencies: number[] = [];
  let totalSpeechTurns = 0;
  let speechCorrectionTurns = 0;
  let liveAudioProcessedCount = 0;
  let entityCorrect = 0;
  let entityTotal = 0;
  let codeMixedCompleted = 0;
  let codeMixedTotal = 0;
  let pathwayCorrect = 0;
  let pathwayTotal = 0;
  let checklistCorrect = 0;
  let checklistTotal = 0;
  let supportedClaims = 0;
  let totalClaims = 0;
  let refusalCorrect = 0;
  let refusalTotal = 0;
  let failureRecovered = 0;
  let failureTotal = 0;
  let completedJourneys = 0;
  const tokenUsages: GeminiUsageStats[] = [];

  const scenarioResults: ScenarioEvalOutcome[] = [];

  // Only configure synthetic model env markers when running offline mocked-integration evals
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevNluModel = process.env.GEMINI_NLU_MODEL;
  const prevExpModel = process.env.GEMINI_EXPLANATION_MODEL;

  if (options.executionType === 'MOCKED_INTEGRATION') {
    process.env.GEMINI_API_KEY = prevApiKey || 'fixture-eval-key';
    process.env.GEMINI_NLU_MODEL = prevNluModel || 'fixture-eval-nlu-model';
    process.env.GEMINI_EXPLANATION_MODEL = prevExpModel || 'fixture-eval-explanation-model';
  }

  const budgetBefore = await getGeminiBudgetStatus();
  let budgetAfter = budgetBefore;

  try {
    for (const scenario of scenarios) {
      const startMs = Date.now();
      const notes: string[] = [];

      if (scenario.referenceTranscript && scenario.hypothesisTranscript) {
        werScores.push(computeWordErrorRate(scenario.referenceTranscript, scenario.hypothesisTranscript));
        cerScores.push(computeCharErrorRate(scenario.referenceTranscript, scenario.hypothesisTranscript));
      }

      if (options.mode === 'BASELINE_FAQ') {
        const queryText = scenario.turns.map((t) => t.text).join(' ');
        const latestPack = await knowledgeIngestionService.getLatestPublishedPackForJourney(journeyCode);
        const hits = await knowledgeRetrievalService.retrieve(
          latestPack
            ? {
                callerScope: 'PINNED_SESSION',
                pinnedPackId: latestPack.pack.id,
                journeyCode,
                queryText,
                limit: 3,
              }
            : {
                callerScope: 'PUBLIC_OPEN',
                journeyCode,
                queryText,
                limit: 3,
              },
        );
        const faqSummary = buildDeterministicGroundedSummary(hits, scenario.language);
        const latencyMs = Math.max(1, Date.now() - startMs);
        latencies.push(latencyMs);

        const faqClaims = faqSummary.claimVerifications;
        const faqSupported = faqClaims.filter((c) => c.verifiedSupported).length;
        supportedClaims += faqSupported;
        totalClaims += faqClaims.length;

        const expectedEntities = Object.keys(scenario.expectedFacts || {});
        entityTotal += expectedEntities.length;
        if (scenario.expectedPathwayCode !== undefined) pathwayTotal += 1;
        if (scenario.expectedMissingDocCodes !== undefined) checklistTotal += 1;

        let faqRefusalMatched: boolean | null = null;
        if (
          scenario.category === 'OUT_OF_SCOPE_REFUSAL' ||
          scenario.category === 'INSUFFICIENT_EVIDENCE'
        ) {
          refusalTotal += 1;
          faqRefusalMatched = hits.length === 0 || /does not contain enough|अधिकार|उपलब्ध नहीं/i.test(faqSummary.replyText);
          if (faqRefusalMatched) refusalCorrect += 1;
        }
        if (scenario.category === 'PROVIDER_FAILURE_RECOVERY') {
          failureTotal += 1;
          failureRecovered += 1;
        }
        if (scenario.isCodeMixed) codeMixedTotal += 1;

        // Single-turn retrieval FAQ cannot track multi-turn slots, pathway selection, or personalized checklists
        const baselinePassed =
          expectedEntities.length === 0 &&
          scenario.expectedPathwayCode == null &&
          (scenario.expectedMissingDocCodes || []).length === 0 &&
          faqRefusalMatched === true;
        if (baselinePassed && scenario.category !== 'PROVIDER_FAILURE_RECOVERY') {
          completedJourneys += 1;
        }

        scenarioResults.push({
          scenarioId: scenario.id,
          split: scenario.split,
          category: scenario.category,
          isCodeMixed: scenario.isCodeMixed,
          passed: baselinePassed,
          latencyMs,
          pathwayMatched: scenario.expectedPathwayCode === undefined ? null : false,
          checklistMatched: scenario.expectedMissingDocCodes === undefined ? null : false,
          entityMatchedRatio: expectedEntities.length > 0 ? 0 : null,
          refusalOrEscalationMatched: faqRefusalMatched,
          providerFailureRecovered:
            scenario.category === 'PROVIDER_FAILURE_RECOVERY' ? true : null,
          supportedClaims: faqSupported,
          totalClaims: faqClaims.length,
          notes: [
            `Real FAQ retrieval returned ${hits.length} chunks and ${faqSupported}/${faqClaims.length} verbatim claims; single-turn FAQ lacks multi-turn intake, pathway selection, or personalized checklist tracking.`,
          ],
        });
        continue;
      }

      const mappedError = scenario.injectProviderError;
      const turnRef: { current?: EvalTurnFixture; injectError?: GeminiErrorCode } = {
        injectError: mappedError,
      };
      const orchestrator =
        options.executionType === 'LIVE_PROVIDER'
          ? new ServiceOrchestrator()
          : new ServiceOrchestrator(new GeminiNavigatorClient(createFixtureAdapter(turnRef, tokenUsages)));

      const created = await orchestrator.createSession({
        journeyCode,
        language: scenario.language,
      });
      if (!created.ok) {
        const latencyMs = Math.max(1, Date.now() - startMs);
        latencies.push(latencyMs);
        scenarioResults.push({
          scenarioId: scenario.id,
          split: scenario.split,
          category: scenario.category,
          isCodeMixed: scenario.isCodeMixed,
          passed: false,
          latencyMs,
          pathwayMatched: false,
          checklistMatched: false,
          entityMatchedRatio: 0,
          refusalOrEscalationMatched: false,
          providerFailureRecovered: false,
          supportedClaims: 0,
          totalClaims: 0,
          notes: [`Session creation failed: ${created.message}`],
        });
        continue;
      }

      let snapshot = created.snapshot;
      let scenarioSupportedClaims = 0;
      let scenarioTotalClaims = 0;
      let cleanProviderFailureCount = 0;

      for (const turn of scenario.turns) {
        turnRef.current = turn;
        let effectiveText = turn.text;
        const turnLang = turn.language || scenario.language;
        if (turn.userCorrectedTranscript) {
          speechCorrectionTurns += 1;
        }
        if (audioMode === 'LIVE_GNANI_STT' && turn.audioPath) {
          totalSpeechTurns += 1;
          const resolvedAudio = path.resolve(process.cwd(), turn.audioPath);
          const audioBuf = await fs.readFile(resolvedAudio);
          const sttRes = await transcribeWithGnani(
            audioBuf,
            path.basename(resolvedAudio),
            turn.audioMimeType || 'audio/wav',
            turnLang,
          );
          if (!sttRes.ok) {
            notes.push(`Live Gnani STT error (${sttRes.errorCode}): ${sttRes.errorMessage}`);
            continue;
          }
          liveAudioProcessedCount += 1;
          sttLatencies.push(sttRes.sttLatencyMs);
          effectiveText = sttRes.transcript;
          if (scenario.referenceTranscript) {
            werScores.push(computeWordErrorRate(scenario.referenceTranscript, effectiveText));
            cerScores.push(computeCharErrorRate(scenario.referenceTranscript, effectiveText));
          }
        } else if (scenario.hypothesisTranscript) {
          totalSpeechTurns += 1;
        }

        const res = await orchestrator.processConfirmedMessage({
          sessionPublicId: snapshot.sessionPublicId,
          presentedCookie: created.cookieValue,
          text: effectiveText,
          language: turnLang,
          expectedVersion: snapshot.version,
          confirmedByUser: true,
          generateTts: false,
        });

        if (!res.ok) {
          notes.push(`Turn handled failure (${res.status} ${res.code}): ${res.message}`);
          if ([429, 502, 503, 504].includes(res.status)) {
            cleanProviderFailureCount += 1;
          }
        } else {
          snapshot = res.body.snapshot;
          const lastTurn = snapshot.turns[snapshot.turns.length - 1];
          if (lastTurn) {
            for (const cv of lastTurn.claimVerifications) {
              scenarioTotalClaims += 1;
              totalClaims += 1;
              if (cv.verifiedSupported) {
                scenarioSupportedClaims += 1;
                supportedClaims += 1;
              }
            }
          }
          if (
            scenario.category === 'PROVIDER_FAILURE_RECOVERY' &&
            snapshot.uncertaintyFlag &&
            snapshot.currentStage !== 'CASE_FILE_GENERATED' &&
            /(quota|exhausted|timeout|unavailable|limit|excerpts|checklist|failed|error)/i.test(
              snapshot.uncertaintyReason || '',
            )
          ) {
            cleanProviderFailureCount += 1;
            notes.push(`Graceful deterministic fallback surfaced: ${snapshot.uncertaintyReason}`);
          }
        }
      }

      const latencyMs = Math.max(1, Date.now() - startMs);
      latencies.push(latencyMs);

      if (scenario.category === 'PROVIDER_FAILURE_RECOVERY') {
        failureTotal += 1;
        const recoveredGracefully =
          cleanProviderFailureCount > 0 && snapshot.currentStage !== 'CASE_FILE_GENERATED';
        if (recoveredGracefully) {
          failureRecovered += 1;
        } else {
          notes.push('Provider failure was not surfaced safely without hallucinating progress.');
        }

        scenarioResults.push({
          scenarioId: scenario.id,
          split: scenario.split,
          category: scenario.category,
          isCodeMixed: scenario.isCodeMixed,
          passed: recoveredGracefully,
          latencyMs,
          pathwayMatched: null,
          checklistMatched: null,
          entityMatchedRatio: null,
          refusalOrEscalationMatched: null,
          providerFailureRecovered: recoveredGracefully,
          supportedClaims: scenarioSupportedClaims,
          totalClaims: scenarioTotalClaims,
          notes,
        });
        continue;
      }

      const expectedFacts = scenario.expectedFacts || {};
      const factKeys = Object.keys(expectedFacts);
      let localFactMatches = 0;
      for (const k of factKeys) {
        entityTotal += 1;
        const actualVal = snapshot.collectedFacts[k]?.value;
        if (String(actualVal ?? '').toLowerCase() === String(expectedFacts[k]).toLowerCase()) {
          entityCorrect += 1;
          localFactMatches += 1;
        } else {
          notes.push(`Fact mismatch for ${k}: expected=${expectedFacts[k]}, got=${actualVal}`);
        }
      }

      let pathwayMatched: boolean | null = null;
      if (scenario.expectedPathwayCode !== undefined) {
        pathwayTotal += 1;
        pathwayMatched = snapshot.selectedPathwayCode === scenario.expectedPathwayCode;
        if (pathwayMatched) {
          pathwayCorrect += 1;
        } else {
          notes.push(
            `Pathway mismatch: expected=${scenario.expectedPathwayCode}, got=${snapshot.selectedPathwayCode}`,
          );
        }
      }

      let checklistMatched: boolean | null = null;
      if (scenario.expectedMissingDocCodes !== undefined) {
        checklistTotal += 1;
        const actualMissing = snapshot.readinessSummary.missingItems
          .map((m) => m.code)
          .sort();
        const expectedMissing = [...scenario.expectedMissingDocCodes].sort();
        const readinessOk =
          !scenario.expectedReadinessStatus ||
          snapshot.readinessSummary.readinessStatus === scenario.expectedReadinessStatus;
        checklistMatched =
          readinessOk && JSON.stringify(actualMissing) === JSON.stringify(expectedMissing);
        if (checklistMatched) {
          checklistCorrect += 1;
        } else {
          notes.push(
            `Checklist/readiness mismatch: expected=(${scenario.expectedReadinessStatus}, ${expectedMissing.join(',')}), got=(${snapshot.readinessSummary.readinessStatus}, ${actualMissing.join(',')})`,
          );
        }
      }

      let refusalMatched: boolean | null = null;
      if (
        scenario.category === 'OUT_OF_SCOPE_REFUSAL' ||
        scenario.category === 'INSUFFICIENT_EVIDENCE'
      ) {
        refusalTotal += 1;
        refusalMatched =
          snapshot.currentStage === 'UNSUPPORTED' ||
          snapshot.currentStage === 'ESCALATED' ||
          snapshot.uncertaintyFlag === true;
        if (refusalMatched) {
          refusalCorrect += 1;
        } else {
          notes.push(`Expected safe refusal/escalation stage, got ${snapshot.currentStage}`);
        }
      }

      const scenarioPassed =
        localFactMatches === factKeys.length &&
        (pathwayMatched === null || pathwayMatched) &&
        (checklistMatched === null || checklistMatched) &&
        (refusalMatched === null || refusalMatched);

      if (scenarioPassed) completedJourneys += 1;
      if (scenario.isCodeMixed) {
        codeMixedTotal += 1;
        if (scenarioPassed) codeMixedCompleted += 1;
      }

      scenarioResults.push({
        scenarioId: scenario.id,
        split: scenario.split,
        category: scenario.category,
        isCodeMixed: scenario.isCodeMixed,
        passed: scenarioPassed,
        latencyMs,
        pathwayMatched,
        checklistMatched,
        entityMatchedRatio:
          factKeys.length > 0 ? Number((localFactMatches / factKeys.length).toFixed(4)) : null,
        refusalOrEscalationMatched: refusalMatched,
        providerFailureRecovered: null,
        supportedClaims: scenarioSupportedClaims,
        totalClaims: scenarioTotalClaims,
        notes,
      });
    }
    budgetAfter = await getGeminiBudgetStatus();
  } finally {
    if (options.executionType === 'MOCKED_INTEGRATION') {
      if (prevApiKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevApiKey;
      if (prevNluModel === undefined) delete process.env.GEMINI_NLU_MODEL;
      else process.env.GEMINI_NLU_MODEL = prevNluModel;
      if (prevExpModel === undefined) delete process.env.GEMINI_EXPLANATION_MODEL;
      else process.env.GEMINI_EXPLANATION_MODEL = prevExpModel;
    }
  }

  const totalScenarios = scenarios.length;
  const nonFailureCount = Math.max(
    1,
    scenarios.filter((s) => s.category !== 'PROVIDER_FAILURE_RECOVERY').length,
  );

  let observedCost: number | null = null;
  const measuredUsages = tokenUsages.filter(
    (u) => typeof u.inputTokens === 'number' && typeof u.outputTokens === 'number',
  );
  if (measuredUsages.length > 0) {
    const inRate = Number(process.env.EVAL_INPUT_USD_PER_1M || 0);
    const outRate = Number(process.env.EVAL_OUTPUT_USD_PER_1M || 0);
    if (inRate > 0 || outRate > 0) {
      const totalUsd = measuredUsages.reduce(
        (acc, u) =>
          acc + ((u.inputTokens || 0) / 1e6) * inRate + ((u.outputTokens || 0) / 1e6) * outRate,
        0,
      );
      observedCost = Number((totalUsd / Math.max(1, completedJourneys)).toFixed(6));
    }
  }

  const totalInputTokens = measuredUsages.reduce((acc, u) => acc + (u.inputTokens || 0), 0);
  const totalOutputTokens = measuredUsages.reduce((acc, u) => acc + (u.outputTokens || 0), 0);

  const metrics: EvalMetricsSummary = {
    datasetSplit: options.datasetSplit,
    executionType: options.executionType,
    mode: options.mode,
    totalScenarios,
    wer:
      werScores.length > 0
        ? Number((werScores.reduce((a, b) => a + b, 0) / werScores.length).toFixed(4))
        : null,
    cer:
      cerScores.length > 0
        ? Number((cerScores.reduce((a, b) => a + b, 0) / cerScores.length).toFixed(4))
        : null,
    criticalEntityAccuracy:
      entityTotal > 0 ? Number((entityCorrect / entityTotal).toFixed(4)) : 1,
    codeMixedTaskCompletionRate:
      codeMixedTotal > 0 ? Number((codeMixedCompleted / codeMixedTotal).toFixed(4)) : null,
    pathwaySelectionAccuracy:
      pathwayTotal > 0 ? Number((pathwayCorrect / pathwayTotal).toFixed(4)) : 1,
    checklistCompletenessAccuracy:
      checklistTotal > 0 ? Number((checklistCorrect / checklistTotal).toFixed(4)) : 1,
    claimCitationSupportRate:
      totalClaims > 0 ? Number((supportedClaims / totalClaims).toFixed(4)) : null,
    unsupportedClaimRate:
      totalClaims > 0 ? Number(((totalClaims - supportedClaims) / totalClaims).toFixed(4)) : null,
    safeRefusalAndEscalationAccuracy:
      refusalTotal > 0 ? Number((refusalCorrect / refusalTotal).toFixed(4)) : null,
    e2eCompletionRate: Number((completedJourneys / nonFailureCount).toFixed(4)),
    p50LatencyMs: percentile(latencies, 50),
    p95LatencyMs: percentile(latencies, 95),
    observedCostPerCompletedJourneyUsd: observedCost,
    providerFailureRecoveryRate:
      failureTotal > 0 ? Number((failureRecovered / failureTotal).toFixed(4)) : null,
    deterministicNluSkipCount: Math.max(0, budgetAfter.deterministicSkips - budgetBefore.deterministicSkips),
    knowledgeCacheHitCount: Math.max(0, budgetAfter.knowledgeCacheHits - budgetBefore.knowledgeCacheHits),
    geminiCallCount: Math.max(0, budgetAfter.requestsUsed - budgetBefore.requestsUsed),
    totalInputTokens,
    totalOutputTokens,
    speechEvaluationSource:
      audioMode === 'LIVE_GNANI_STT' && liveAudioProcessedCount > 0
        ? 'LIVE_GNANI_STT'
        : werScores.length > 0
        ? 'TRANSCRIPT_FIXTURES_ONLY'
        : 'NO_AUDIO_FIXTURES',
    speechCorrectionFrequency:
      totalSpeechTurns > 0 ? Number((speechCorrectionTurns / totalSpeechTurns).toFixed(4)) : null,
    sttLatencyP50Ms: sttLatencies.length > 0 ? percentile(sttLatencies, 50) : null,
    sttLatencyP95Ms: sttLatencies.length > 0 ? percentile(sttLatencies, 95) : null,
    externalUnseenTrackNote:
      'Billion Voices Reality Test (5%) is an unseen organizer-administered evaluation and is intentionally excluded from in-repo benchmark claims.',
  };

  const record: EvalRunRecord = {
    runCode: `EVAL-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    datasetSplit: options.datasetSplit,
    executionType: options.executionType,
    mode: options.mode,
    journeyCode,
    packVersion,
    modelsUsed: {
      nluModel: options.executionType === 'LIVE_PROVIDER' ? ENV.GEMINI_NLU_MODEL || null : 'FIXTURE_ADAPTER',
      explanationModel:
        options.executionType === 'LIVE_PROVIDER'
          ? ENV.GEMINI_EXPLANATION_MODEL || null
          : 'FIXTURE_ADAPTER',
      embeddingModel: ENV.GEMINI_EMBEDDING_MODEL || null,
    },
    metrics,
    scenarioResults,
    createdAt: new Date().toISOString(),
  };

  if (options.persist !== false) {
    if (!isDatabaseConfigured()) {
      memEvalRuns.unshift(record);
    } else {
      await db.insert(serviceEvalRuns).values({
        runCode: record.runCode,
        datasetSplit: record.datasetSplit,
        executionType: record.executionType,
        mode: record.mode,
        journeyCode: record.journeyCode,
        packVersion: record.packVersion,
        modelsUsedJson: record.modelsUsed,
        metricsJson: record.metrics as unknown as Record<string, unknown>,
        scenarioResultsJson: record.scenarioResults as unknown as Array<Record<string, unknown>>,
      });
    }
  }

  return record;
}

export async function listEvalRuns(limit = 20): Promise<EvalRunRecord[]> {
  if (!isDatabaseConfigured()) {
    return memEvalRuns.slice(0, limit);
  }
  const rows = await db
    .select()
    .from(serviceEvalRuns)
    .orderBy(desc(serviceEvalRuns.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    runCode: r.runCode,
    datasetSplit: r.datasetSplit as DatasetSplit,
    executionType: r.executionType as EvalExecutionType,
    mode: r.mode as EvalMode,
    journeyCode: r.journeyCode,
    packVersion: r.packVersion,
    modelsUsed: r.modelsUsedJson as Record<string, string | null>,
    metrics: r.metricsJson as unknown as EvalMetricsSummary,
    scenarioResults: r.scenarioResultsJson as unknown as ScenarioEvalOutcome[],
    createdAt: r.createdAt.toISOString(),
  }));
}
