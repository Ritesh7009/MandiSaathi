import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  Microphone,
  Stop,
  PaperPlaneRight,
  Tag,
  CheckCircle,
  Play,
  Pause,
  Repeat,
  MapPin,
  Clock,
  ArrowRight,
  MagnifyingGlass,
  TerminalWindow,
  Scales,
  Bank,
  Waveform,
  Plant,
  X,
  ArrowCounterClockwise,
  WarningCircle,
  ClipboardText,
} from '@phosphor-icons/react';

import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/apiClient';
import {
  isDateTodayIst,
  formatFarmerRelativeDate,
  formatPriceUnit,
  getLiveTodayLabel,
  localizeStateName,
} from '../utils/format';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant';
import { useWebCmdPage } from '../services/webcmdBridge';
const ThreeTerrainBackdrop = lazy(() =>
  import('../components/ui/ThreeTerrainBackdrop').then((m) => ({
    default: m.ThreeTerrainBackdrop,
  }))
);
import { VoiceWaveVisualizer } from '../components/ui/VoiceWaveVisualizer';
import { PriceSpreadBar } from '../components/ui/PriceSpreadBar';
import { PromptChip } from '../components/ui/PromptChip';
import { WatchlistBar } from '../components/ui/WatchlistBar';
import { AgriWeatherCalendar } from '../components/ui/AgriWeatherCalendar';
import { ScrollableChipRow } from '../components/ui/ScrollableChipRow';
import {
  TextEffect,
  SlidingNumber,
  BorderTrailCard,
  GsapStaggerGrid,
} from '../components/ui/MotionPrimitives';
import { Mandi, PriceRecord } from '../types';

export const Home: React.FC = () => {
  const { language, t, getCommodityName, getMandiName } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [textInput, setTextInput] = useState<string>('');
  const [inspectedMandi, setInspectedMandi] = useState<Mandi | null>(null);
  const [mandiSearch, setMandiSearch] = useState<string>(() => searchParams.get('mandiSearch') || '');
  const [mandiStateFilter, setMandiStateFilter] = useState<string>(() => searchParams.get('state') || 'ALL');
  const [showAllMandis, setShowAllMandis] = useState<boolean>(false);
  const lastExecutedQueryRef = React.useRef<string | null>(null);

  const {
    state,
    transcription,
    response,
    errorMessage,
    isPlayingAudio,
    audioLevel,
    recordingSeconds,
    isRequestInFlight,
    lastAudioDuration,
    lastAudioSize,
    clientRoundtripMs,
    recentQueries,
    startAudioRecording,
    stopAudioRecording,
    cancelActiveRequest,
    executeTextQuery,
    playAudioResponse,
    toggleAudioPlayback,
    clearRecentQueries,
    clearError,
  } = useVoiceAssistant();

  useEffect(() => {
    const q = searchParams.get('q');
    if (q && lastExecutedQueryRef.current !== q) {
      lastExecutedQueryRef.current = q;
      setTextInput(q);
      executeTextQuery(q);
    }
  }, [searchParams, executeTextQuery]);

  const suggestedQueries = useMemo(() => {
    switch (language) {
      case 'mr':
        return [
          { text: 'आज लासलगावमध्ये कांद्याचा भाव काय आहे?', langTag: 'MR' },
          { text: 'नाशिक बाजारात सोयाबीनचे दर काय आहेत?', langTag: 'MR' },
          { text: 'पुणे मंडईत गव्हाचा मॉडेल भाव काय आहे?', langTag: 'MR' },
          { text: 'पीएम-किसान योजनेसाठी कागदपत्रे कोणती लागतात?', langTag: 'MR' },
        ];
      case 'gu':
        return [
          { text: 'આજે રાજકોટમાં કપાસનો ભાવ શું છે?', langTag: 'GU' },
          { text: 'ઊંઝા માર્કેટમાં જીરુંના તાજા ભાવ જણાવો', langTag: 'GU' },
          { text: 'ગોંડલ મંડીમાં મગફળીનો મોડલ ભાવ શું છે?', langTag: 'GU' },
          { text: 'પીએમ કિસાન યોજનાની વિગત આપો', langTag: 'GU' },
        ];
      case 'bn':
        return [
          { text: 'আজ বর্ধমানে ধানের সরকারি দর কত চলছে?', langTag: 'BN' },
          { text: 'শিলিগুড়ি বাজারে গমের দাম কত?', langTag: 'BN' },
          { text: 'আলুর আজকের পাইকারি নিলাম দর কত?', langTag: 'BN' },
          { text: 'পিএম-কিসান প্রকল্পে কি কি নথি লাগে?', langTag: 'BN' },
        ];
      case 'te':
        return [
          { text: 'ఈరోజు గుంటూరులో మిర్చి ధర ఎంత ఉంది?', langTag: 'TE' },
          { text: 'వరంగల్ మార్కెట్లో పత్తి ధర చెప్పండి', langTag: 'TE' },
          { text: 'వరి ధాన్యం ప్రభుత్వ మద్దతు ధర ఎంత?', langTag: 'TE' },
          { text: 'పీఎం-కిసాన్ పథకానికి దరఖాస్తు ఎలా చేయాలి?', langTag: 'TE' },
        ];
      case 'ta':
        return [
          { text: 'இன்று ஈரோட்டில் மஞ்சள் விலை என்ன?', langTag: 'TA' },
          { text: 'மதுரை மார்க்கெட்டில் நெல் விலை என்ன?', langTag: 'TA' },
          { text: 'பருத்தி இன்றைய மாடல் விலை என்ன?', langTag: 'TA' },
          { text: 'பிஎம் கிசான் திட்டத்திற்கு என்ன ஆவணங்கள் தேவை?', langTag: 'TA' },
        ];
      case 'kn':
        return [
          { text: 'ಇಂದು ಹುಬ್ಬಳ್ಳಿಯಲ್ಲಿ ಹತ್ತಿ ಬೆಲೆ ಎಷ್ಟಿದೆ?', langTag: 'KN' },
          { text: 'ಮೈಸೂರು ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ಭತ್ತದ ದರ ತಿಳಿಸಿ', langTag: 'KN' },
          { text: 'ರಾಗಿಯ ಇಂದಿನ ಮಾಡಲ್ ದರ ಎಷ್ಟು?', langTag: 'KN' },
          { text: 'ಪಿಎಂ ಕಿಸಾನ್ ಯೋಜನೆಗೆ ಬೇಕಾದ ದಾಖಲೆಗಳು ಯಾವುವು?', langTag: 'KN' },
        ];
      case 'ml':
        return [
          { text: 'ഇന്ന് കൊച്ചിയിൽ ഏലക്കായുടെ വില എത്രയാണ്?', langTag: 'ML' },
          { text: 'വയനാട് വിപണിയിൽ കുരുമുളകിന്റെ നിരക്ക് പറയൂ', langTag: 'ML' },
          { text: 'നെല്ലിന്റെ ഇന്നത്തെ വിപണി വില എത്രയാണ്?', langTag: 'ML' },
          { text: 'പിഎം-കിസാൻ പദ്ധതിക്ക് ആവശ്യമായ രേഖകൾ എന്തൊക്കെ?', langTag: 'ML' },
        ];
      case 'pa':
        return [
          { text: 'ਜੋਧਪੁਰ ਜੀਰਾ ਮੰਡੀ ਵਿੱਚ ਜ਼ੀਰੇ ਦਾ ਕੀ ਭਾਅ ਹੈ?', langTag: 'PA' },
          { text: 'ਕਣਕ ਵਿੱਚ ਪੀਲੀ ਕੁੰਗੀ ਦੀ ਰੋਕਥਾਮ ਕਿਵੇਂ ਕਰੀਏ?', langTag: 'PA' },
          { text: 'ਕਣਕ ਨੂੰ ਪਹਿਲਾ ਪਾਣੀ ਕਦੋਂ ਲਾਈਏ?', langTag: 'PA' },
          { text: 'ਖੰਨਾ ਮੰਡੀ ਵਿੱਚ ਬਾਸਮਤੀ ਦਾ ਰੇਟ ਕੀ ਚੱਲ ਰਿਹਾ ਹੈ?', langTag: 'PA' },
          { text: 'ਪੀਐਮ-ਕਿਸਾਨ ਸਕੀਮ ਲਈ ਕਿਹੜੇ ਕਾਗਜ਼ ਚਾਹੀਦੇ ਹਨ?', langTag: 'PA' },
        ];
      case 'en':
        return [
          { text: 'What is the price of jeera in Jeera Mandi Jodhpur?', langTag: 'EN' },
          { text: 'How to control yellow rust in wheat?', langTag: 'EN' },
          { text: 'When should I irrigate wheat crop?', langTag: 'EN' },
          { text: 'What is the safe moisture limit for wheat storage?', langTag: 'EN' },
          { text: 'Compare cotton rates between Sirsa and Khanna mandis', langTag: 'EN' },
        ];
      default:
        return [
          { text: 'जोधपुर जीरा मंडी में जीरे का भाव क्या है?', langTag: 'HI' },
          { text: 'गेहूं में पीला रतुआ कैसे रोकें?', langTag: 'HI' },
          { text: 'गेहूं में पहली सिंचाई कब करें?', langTag: 'HI' },
          { text: 'आज पंजाब में गेहूं का भाव क्या चल रहा है?', langTag: 'HI' },
          { text: 'पीएम-किसान सम्मान निधि के लिए क्या दस्तावेज चाहिए?', langTag: 'HI' },
        ];
    }
  }, [language]);

  const {
    data: mandis = [],
    isLoading: loadingMandis,
    isError: errorMandis,
    refetch: refetchMandis,
  } = useQuery({
    queryKey: ['mandisSummaryHome'],
    queryFn: () => api.getMandis(),
    staleTime: 60000,
  });

  const {
    data: commodities = [],
    isLoading: loadingCommodities,
  } = useQuery({
    queryKey: ['commoditiesSummaryHome'],
    queryFn: () => api.getCommodities(),
    staleTime: 120000,
  });

  const {
    data: priceRecords = [],
    isLoading: loadingPrices,
  } = useQuery({
    queryKey: ['featuredPricesHome'],
    queryFn: () => api.getPrices(undefined, undefined, { size: 500 }),
    staleTime: 60000,
  });

  const { data: inspectedMandiRates = [] } = useQuery({
    queryKey: ['inspectedMandiPrices', inspectedMandi?.code],
    queryFn: () => (inspectedMandi ? api.getPrices(undefined, inspectedMandi.code, { size: 10 }) : Promise.resolve([])),
    enabled: !!inspectedMandi,
    staleTime: 60000,
  });

  const liveFilingsCount = useMemo(
    () =>
      priceRecords.filter(
        (r) => r.provenanceType === 'OFFICIAL_INGESTION' && isDateTodayIst(r.priceDate),
      ).length,
    [priceRecords],
  );

  const liveMandiCodeSet = useMemo(() => {
    const set = new Set<string>();
    for (const r of priceRecords) {
      if (r.provenanceType === 'OFFICIAL_INGESTION' && isDateTodayIst(r.priceDate)) {
        set.add(r.mandiCode);
      }
    }
    return set;
  }, [priceRecords]);

  // Select 6 distinct flagship commodities for Benchmark Market Pulse, preferring live Agmarknet filings
  const benchmarkPulseRecords = useMemo(() => {
    const priorityCodes = ['WHEAT', 'PADDY', 'CUMIN', 'MUSTARD', 'COTTON', 'ONION', 'MAIZE', 'BAJRA', 'TOMATO', 'POTATO', 'CHILLI'];
    const picked: PriceRecord[] = [];
    const seen = new Set<string>();

    for (const code of priorityCodes) {
      if (picked.length >= 6) break;
      const liveMatch = priceRecords.find(
        (r) => r.commodityCode === code && r.provenanceType === 'OFFICIAL_INGESTION',
      );
      if (liveMatch) {
        picked.push(liveMatch);
        seen.add(code);
      }
    }
    for (const rec of priceRecords) {
      if (picked.length >= 6) break;
      if (rec.provenanceType === 'OFFICIAL_INGESTION' && !seen.has(rec.commodityCode)) {
        picked.push(rec);
        seen.add(rec.commodityCode);
      }
    }
    for (const code of priorityCodes) {
      if (picked.length >= 6) break;
      if (seen.has(code)) continue;
      const match = priceRecords.find((r) => r.commodityCode === code);
      if (match) {
        picked.push(match);
        seen.add(code);
      }
    }
    for (const rec of priceRecords) {
      if (picked.length >= 6) break;
      if (!seen.has(rec.commodityCode)) {
        picked.push(rec);
        seen.add(rec.commodityCode);
      }
    }
    return picked;
  }, [priceRecords]);

  const latestPulseDate = useMemo(
    () => benchmarkPulseRecords.reduce((acc, r) => (r.priceDate > acc ? r.priceDate : acc), ''),
    [benchmarkPulseRecords],
  );

  // Map each mandiCode -> its top latest price record for rich APMC cards (preferring live Agmarknet filings)
  const topPriceByMandi = useMemo(() => {
    const map = new Map<string, PriceRecord>();
    for (const rec of priceRecords) {
      const existing = map.get(rec.mandiCode);
      if (!existing || (existing.provenanceType !== 'OFFICIAL_INGESTION' && rec.provenanceType === 'OFFICIAL_INGESTION')) {
        map.set(rec.mandiCode, rec);
      }
    }
    return map;
  }, [priceRecords]);

  const allMandiStateCount = useMemo(() => {
    const set = new Set<string>();
    for (const m of mandis) {
      if (m.state) set.add(m.state);
    }
    return set.size;
  }, [mandis]);

  const mandisMatchingSearch = useMemo(() => {
    const q = mandiSearch.trim().toLowerCase();
    if (!q) return mandis;
    return mandis.filter(
      (m) =>
        m.nameEn.toLowerCase().includes(q) ||
        (m.nameHi || '').toLowerCase().includes(q) ||
        (m.namePa || '').toLowerCase().includes(q) ||
        m.district.toLowerCase().includes(q) ||
        m.state.toLowerCase().includes(q) ||
        localizeStateName(m.state, language).toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q),
    );
  }, [mandis, mandiSearch, language]);

  const mandiStateCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of mandisMatchingSearch) {
      if (m.state) counts.set(m.state, (counts.get(m.state) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [mandisMatchingSearch]);

  const matchingLiveCount = useMemo(() => {
    let count = 0;
    for (const m of mandisMatchingSearch) {
      if (liveMandiCodeSet.has(m.code)) count += 1;
    }
    return count;
  }, [mandisMatchingSearch, liveMandiCodeSet]);

  const filteredMandis = useMemo(() => {
    const matched = mandisMatchingSearch.filter((m) => {
      if (mandiStateFilter === 'LIVE') {
        return liveMandiCodeSet.has(m.code);
      }
      if (mandiStateFilter !== 'ALL' && m.state !== mandiStateFilter) {
        return false;
      }
      return true;
    });
    return [...matched].sort((a, b) => {
      const aLive = liveMandiCodeSet.has(a.code) ? 1 : 0;
      const bLive = liveMandiCodeSet.has(b.code) ? 1 : 0;
      if (aLive !== bLive) return bLive - aLive;
      const aHasRate = topPriceByMandi.has(a.code) ? 1 : 0;
      const bHasRate = topPriceByMandi.has(b.code) ? 1 : 0;
      return bHasRate - aHasRate;
    });
  }, [mandisMatchingSearch, mandiStateFilter, liveMandiCodeSet, topPriceByMandi]);

  const visibleMandis = showAllMandis ? filteredMandis : filteredMandis.slice(0, 8);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t('greetingMorning');
    if (hour < 17) return t('greetingAfternoon');
    return t('greetingEvening');
  };

  const getRecordCommodityName = (r: PriceRecord) =>
    getCommodityName(r.commodityCode, r.commodityNameHi || r.commodityNameEn);

  const getRecordMandiName = (r: PriceRecord) =>
    getMandiName(r.mandiCode, r.mandiNameHi || r.mandiNameEn);

  const isVoiceActive = state === 'recording' || state === 'transcribing' || state === 'processing';

  useWebCmdPage({
    page: 'home',
    path: '/',
    title: 'MandiSaathi Voice Studio & Market Pulse',
    state: {
      language,
      mandiCount: mandis.length,
      commodityCount: commodities.length,
      mandiStateFilter,
      mandiSearch,
      filteredMandisCount: filteredMandis.length,
      voiceState: state,
      inspectedMandiCode: inspectedMandi?.code || null,
    },
    selectors: {
      queryForm: '[data-testid="home-query-form"]',
      queryInput: '[data-testid="home-query-input"]',
      querySubmit: '[data-testid="home-query-submit"]',
      micButton: '[data-testid="home-mic-button"]',
      mandiSearch: '[data-testid="home-mandi-search"]',
      toggleAllMandis: '[data-testid="home-mandi-toggle-all"]',
    },
    tools: [
      {
        name: 'ask_mandisaathi_query',
        description:
          'Submit a natural-language agricultural market or agronomy query on the Home Voice Studio and return the answer and matching APMC price records.',
        inputSchema: {
          type: 'object',
          properties: {
            queryText: { type: 'string', description: 'Question in English or any supported Indian language.' },
          },
          required: ['queryText'],
        },
        execute: async ({ queryText }) => {
          const text = String(queryText || '').trim();
          if (!text) return { error: 'queryText is required' };
          setTextInput(text);
          const result = await api.sendVoiceQuery(text, language);
          executeTextQuery(text);
          return {
            transcript: result.transcript,
            intent: result.intent,
            responseText: result.responseText,
            priceRecords: (result.priceRecords ?? []).slice(0, 10),
          };
        },
      },
      {
        name: 'filter_monitored_mandis',
        description: 'Filter the Monitored APMC Mandis directory on Home by search text or state name.',
        inputSchema: {
          type: 'object',
          properties: {
            search: { type: 'string', description: 'Mandi name, district, state, or code.' },
            state: { type: 'string', description: 'Exact state name or ALL.' },
            showAll: { type: 'boolean', description: 'Whether to expand all matching mandis.' },
          },
        },
        execute: ({ search, state: stateFilter, showAll }) => {
          if (typeof search === 'string') setMandiSearch(search);
          if (typeof stateFilter === 'string') setMandiStateFilter(stateFilter || 'ALL');
          if (typeof showAll === 'boolean') setShowAllMandis(showAll);
          return {
            search: typeof search === 'string' ? search : mandiSearch,
            state: typeof stateFilter === 'string' ? stateFilter : mandiStateFilter,
            totalMandis: mandis.length,
          };
        },
      },
      {
        name: 'inspect_mandi_rates',
        description: 'Open or inspect live rates for a specific APMC mandi by mandi code or name.',
        inputSchema: {
          type: 'object',
          properties: {
            mandiCodeOrName: { type: 'string', description: 'e.g. KHANNA_PB, AZADPUR_DL, or Jodhpur' },
          },
          required: ['mandiCodeOrName'],
        },
        execute: async ({ mandiCodeOrName }) => {
          const term = String(mandiCodeOrName || '').trim().toLowerCase();
          const matched = mandis.find(
            (m) =>
              m.code.toLowerCase() === term ||
              m.nameEn.toLowerCase().includes(term) ||
              m.district.toLowerCase() === term
          );
          if (!matched) return { error: `No mandi matching "${mandiCodeOrName}"` };
          setInspectedMandi(matched);
          const rates = await api.getPrices(undefined, matched.code, { size: 10 });
          return { mandi: matched, rates };
        },
      },
    ],
  });

  return (
    <div className="space-y-5">
      {/* Asymmetric Flagship Hero + Command Studio Stage over Voice-Reactive Three.js Shader Terrain */}
      <section className="relative overflow-hidden rounded-3xl border border-line ms-hero-surface p-4 sm:p-6 lg:p-7">
        <ErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            <ThreeTerrainBackdrop audioLevel={audioLevel} isActive={isVoiceActive} />
          </Suspense>
        </ErrorBoundary>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch">
          {/* Left 7 Cols: Editorial Voice Command Deck */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              {/* Quiet unboxed editorial eyebrow */}
              <p className="text-xs font-semibold text-canopy dark:text-canopy-bright tracking-wide">
                {getGreeting()} · {t('benchmarkTitle')}
              </p>

              <TextEffect
                text={t('heroHeadline')}
                as="h1"
                className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold text-ink tracking-tight leading-[1.15] max-w-2xl"
              />

              <p className="text-sm sm:text-base text-ink-muted leading-relaxed max-w-[58ch]">
                {t('heroSubtitle')}
              </p>

              {/* Clean unboxed inline trust metadata */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-ink-muted pt-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <Microphone weight="duotone" className="w-3.5 h-3.5 text-canopy dark:text-canopy-bright shrink-0" />
                  <span>{language === 'hi' ? '10 भारतीय भाषाएं' : language === 'pa' ? '10 ਭਾਰਤੀ ਭਾਸ਼ਾਵਾਂ' : '10 Indian Languages'}</span>
                </span>
                <span aria-hidden="true" className="text-ink-subtle">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle weight="duotone" className="w-3.5 h-3.5 text-canopy dark:text-canopy-bright shrink-0" />
                  <span>{language === 'hi' ? 'सत्यापित APMC रिकॉर्ड' : language === 'pa' ? 'ਪ੍ਰਮਾਣਿਤ APMC ਰਿਕਾਰਡ' : 'Verified APMC Ledger'}</span>
                </span>
                <span aria-hidden="true" className="text-ink-subtle">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Plant weight="duotone" className="w-3.5 h-3.5 text-saffron shrink-0" />
                  <span>{language === 'hi' ? 'ICAR · PAU · IMD सलाह' : language === 'pa' ? 'ICAR · PAU · IMD ਸਲਾਹ' : 'ICAR · PAU · IMD Advisory'}</span>
                </span>
              </div>
            </div>

            {/* Voice Action Studio Container */}
            <BorderTrailCard active={isVoiceActive}>
              <div className="p-4 sm:p-6 space-y-4">
                {/* Pre-permission clear Hindi-first explanation */}
                <p className="text-xs sm:text-sm font-medium text-ink-muted leading-relaxed">
                  {language === 'hi'
                    ? 'नीचे दिया बटन दबाकर अपनी भाषा में बोलें — आगे बढ़ने पर ब्राउज़र माइक की अनुमति पूछेगा।'
                    : language === 'pa'
                    ? 'ਹੇਠਾਂ ਦਿੱਤਾ ਬਟਨ ਦਬਾ ਕੇ ਆਪਣੀ ਬੋਲੀ ਵਿੱਚ ਬੋਲੋ — ਅੱਗੇ ਵਧਣ ਤੇ ਬ੍ਰਾਊਜ਼ਰ ਮਾਈਕ ਦੀ ਆਗਿਆ ਪੁੱਛੇਗਾ।'
                    : 'Tap the button below and speak in your language — your browser will ask for microphone access.'}
                </p>

                {/* Single Dominant >=64px Primary Voice CTA */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  {state === 'recording' ? (
                    <>
                      <button
                        type="button"
                        onClick={stopAudioRecording}
                        aria-label={t('stopAndProcessVoice')}
                        className="min-h-[64px] w-full sm:flex-1 inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-display font-bold text-base shadow-lg transition-transform active:scale-[0.99] cursor-pointer"
                      >
                        <Stop weight="fill" className="w-6 h-6 shrink-0" />
                        <span>
                          {`${t('stopAndProcessVoice')} (00:${recordingSeconds < 10 ? `0${recordingSeconds}` : recordingSeconds})`}
                        </span>
                      </button>
                      <button
                        type="button"
                        data-testid="home-voice-cancel"
                        onClick={cancelActiveRequest}
                        className="min-h-[48px] sm:min-h-[64px] inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-2xl bg-surface-subtle hover:bg-red-500/10 border border-line text-sm font-semibold text-ink-muted hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <X weight="bold" className="w-4 h-4" />
                        <span>{language === 'hi' ? 'रद्द करें' : language === 'pa' ? 'ਰੱਦ ਕਰੋ' : 'Cancel'}</span>
                      </button>
                    </>
                  ) : state === 'transcribing' || state === 'processing' ? (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full">
                      <div className="min-h-[64px] flex-1 inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-2xl bg-canopy-soft border border-canopy/30 text-canopy dark:text-canopy-bright font-display font-bold text-base">
                        <Waveform weight="duotone" className="w-6 h-6 animate-pulse shrink-0" />
                        <span>{state === 'transcribing' ? t('micTranscribing') : t('micProcessing')}</span>
                      </div>
                      <button
                        type="button"
                        data-testid="home-voice-cancel"
                        onClick={cancelActiveRequest}
                        className="min-h-[48px] sm:min-h-[64px] inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-2xl bg-surface-subtle hover:bg-red-500/10 border border-line text-sm font-semibold text-red-600 dark:text-red-400 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <X weight="bold" className="w-4 h-4" />
                        <span>{language === 'hi' ? 'रद्द करें' : language === 'pa' ? 'ਰੱਦ ਕਰੋ' : 'Cancel'}</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={startAudioRecording}
                      disabled={isRequestInFlight || isVoiceActive}
                      data-testid="home-mic-button"
                      aria-label={t('micIdle')}
                      className="min-h-[68px] w-full inline-flex items-center justify-between gap-4 px-5 sm:px-6 py-3.5 rounded-2xl bg-canopy hover:brightness-110 text-white shadow-emeraldGlow transition-all active:scale-[0.99] disabled:opacity-50 cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-3.5 min-w-0">
                        <span className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                          <Microphone weight="fill" className="w-6 h-6 text-white" />
                        </span>
                        <span className="min-w-0">
                          <span className="font-display font-bold text-base sm:text-lg block leading-snug">
                            {state === 'answered' ? t('tryAgain') : t('micIdle')}
                          </span>
                          <span className="text-xs text-white/90 block leading-snug">
                            {t('gnaniVoicePowered')}
                          </span>
                        </span>
                      </span>
                      <ArrowRight weight="bold" className="w-5 h-5 text-white/90 shrink-0" />
                    </button>
                  )}
                </div>

                {/* Inline Permission Denied / Voice Error Recovery right next to mic */}
                {state === 'permission_denied' && (
                  <div
                    role="alert"
                    data-testid="inline-voice-permission-error"
                    className="rounded-2xl border border-saffron/40 bg-saffron-soft p-3.5 space-y-2.5 text-sm text-saffron-ink dark:text-saffron"
                  >
                    <div className="flex items-start gap-2.5">
                      <WarningCircle weight="fill" className="w-5 h-5 shrink-0 mt-0.5" />
                      <div className="space-y-1 min-w-0">
                        <p className="font-bold">{t('permissionDeniedTitle')}</p>
                        <p className="text-xs sm:text-sm leading-relaxed">{t('permissionDeniedGuide')}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={startAudioRecording}
                        className="min-h-[40px] px-4 py-1.5 rounded-full bg-canopy text-white text-xs font-semibold cursor-pointer hover:brightness-110"
                      >
                        {t('retry')}
                      </button>
                      {suggestedQueries[0] && (() => {
                        const firstPrompt = suggestedQueries[0]!.text;
                        return (
                          <button
                            type="button"
                            onClick={() => executeTextQuery(firstPrompt)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-surface border border-line text-ink text-xs font-semibold cursor-pointer hover:border-canopy/50"
                          >
                            {language === 'hi'
                              ? `लिखकर पूछें: "${firstPrompt}"`
                              : language === 'pa'
                              ? `ਲਿਖ ਕੇ ਪੁੱਛੋ: "${firstPrompt}"`
                              : `Try text: "${firstPrompt}"`}
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {errorMessage && state === 'error' && (
                  <div
                    role="alert"
                    data-testid="inline-voice-error"
                    className="rounded-2xl border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 p-3.5 space-y-2 text-sm text-red-900 dark:text-red-200"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <WarningCircle weight="fill" className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">{t('error')}</p>
                          <p className="text-xs sm:text-sm leading-relaxed">{errorMessage}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={clearError}
                        aria-label={t('dismiss')}
                        className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer shrink-0"
                      >
                        <X weight="bold" className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={startAudioRecording}
                        className="min-h-[38px] px-3.5 py-1 rounded-full bg-red-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t('retry')}
                      </button>
                    </div>
                  </div>
                )}

                {/* Live 60fps Acoustic Waveform when active */}
                {(state === 'recording' || state === 'transcribing' || state === 'processing') && (
                  <VoiceWaveVisualizer
                    isRecording={state === 'recording'}
                    isProcessing={state === 'transcribing' || state === 'processing'}
                    audioLevel={audioLevel}
                  />
                )}

                {/* Text Query Composer */}
                <form
                  data-testid="home-query-form"
                  toolname="ask_mandisaathi"
                  tooldescription="Ask MandiSaathi a question in 10 Indian languages about APMC mandi commodity prices, crop care, or government schemes."
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (textInput.trim()) {
                      executeTextQuery(textInput);
                      setTextInput('');
                    }
                  }}
                  className="flex items-center bg-surface-subtle border border-line focus-within:border-canopy-bright focus-within:ring-2 focus-within:ring-canopy-bright/20 rounded-full pl-3.5 pr-1.5 py-1 transition-all"
                >
                  <MagnifyingGlass weight="bold" className="w-4 h-4 text-ink-muted mr-2 shrink-0" />
                  <input
                    type="text"
                    name="q"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={t('typeQueryPlaceholder')}
                    aria-label={t('typeQueryPlaceholder')}
                    data-testid="home-query-input"
                    toolparamdescription="Natural language query about Indian APMC prices, crops, or welfare schemes."
                    className="w-full min-h-[44px] bg-transparent text-xs sm:text-sm text-ink placeholder-ink-subtle focus:outline-none py-2"
                  />
                  <button
                    type="submit"
                    disabled={!textInput.trim() || isVoiceActive}
                    data-testid="home-query-submit"
                    className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-canopy hover:brightness-110 text-white transition-all disabled:opacity-40 cursor-pointer shrink-0 ml-2 shadow-subtle flex items-center justify-center"
                    aria-label={t('sendTextQuery')}
                  >
                    <PaperPlaneRight weight="fill" className="w-4 h-4 text-white" />
                  </button>
                </form>

                {/* Suggested Query Chips (clean, zero HI/EN badge clutter) */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {suggestedQueries.map((q, idx) => (
                    <PromptChip
                      key={idx}
                      text={q.text}
                      onClick={(queryText) => {
                        setTextInput('');
                        executeTextQuery(queryText);
                      }}
                    />
                  ))}
                </div>
              </div>
            </BorderTrailCard>
          </div>

          {/* Right 5 Cols: Single Authoritative Benchmark Market Pulse */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="flex-1 rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-subtle flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-line gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-sm sm:text-base text-ink truncate">
                      {t('benchmarkTitle')}
                    </h2>
                    {!loadingPrices && (liveFilingsCount > 0 || latestPulseDate) && (
                      <p className="text-xs font-medium text-canopy dark:text-canopy-bright mt-0.5">
                        {liveFilingsCount > 0
                          ? `${liveFilingsCount.toLocaleString('en-IN')} · ${getLiveTodayLabel(language)}`
                          : formatFarmerRelativeDate(latestPulseDate, language, { withRatesSuffix: true })}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/prices')}
                    className="min-h-[40px] px-2 -mr-2 text-xs font-semibold text-canopy dark:text-canopy-bright hover:underline inline-flex items-center space-x-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>{t('viewAllRates')}</span>
                    <ArrowRight weight="bold" className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Height-reserved pulse body so loading/empty/data never flashes or jumps */}
                <div className="min-h-[348px] flex flex-col justify-center">
                  {loadingPrices ? (
                    <div
                      data-testid="hero-prices-skeleton"
                      aria-label={t('loading')}
                      className="divide-y divide-line"
                    >
                      {Array.from({ length: 6 }).map((_, idx) => (
                        <div key={idx} className="h-[58px] py-2.5 flex items-center justify-between gap-3">
                          <div className="space-y-1.5 flex-1">
                            <div className="h-4 w-32 rounded ms-shimmer" />
                            <div className="h-3 w-44 rounded ms-shimmer" />
                          </div>
                          <div className="space-y-1.5 text-right">
                            <div className="h-4 w-16 rounded ms-shimmer ml-auto" />
                            <div className="h-3 w-12 rounded ms-shimmer ml-auto" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : benchmarkPulseRecords.length === 0 ? (
                    <div className="py-6 px-3 rounded-2xl border border-dashed border-line bg-surface-subtle/50 text-center space-y-2.5">
                      <p className="text-sm font-semibold text-ink">
                        {language === 'hi'
                          ? 'अभी सत्यापित एपीएमसी मंडी भाव उपलब्ध नहीं हैं।'
                          : language === 'pa'
                          ? 'ਇਸ ਵੇਲੇ ਪ੍ਰਮਾਣਿਤ ਏ.ਪੀ.ਐਮ.ਸੀ. ਮੰਡੀ ਭਾਅ ਉਪਲਬਧ ਨਹੀਂ ਹਨ।'
                          : 'No verified official mandi filings are available right now.'}
                      </p>
                      <p className="text-xs text-ink-muted leading-relaxed">
                        {t('noPriceNotice')}
                      </p>
                      <div className="flex items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => navigate('/prices')}
                          className="px-3.5 py-2 rounded-full bg-canopy text-white text-xs font-semibold cursor-pointer"
                        >
                          {t('navPrices')}
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('/crops')}
                          className="px-3.5 py-2 rounded-full border border-line bg-surface text-xs font-semibold text-ink cursor-pointer"
                        >
                          {language === 'hi' ? 'फ़सल ज्ञानकोश' : language === 'pa' ? 'ਫ਼ਸਲ ਗਿਆਨਕੋਸ਼' : 'Crop Guide'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="divide-y divide-line">
                      {benchmarkPulseRecords.map((record) => (
                        <button
                          key={record.id}
                          type="button"
                          onClick={() => navigate(`/prices?mandi=${encodeURIComponent(record.mandiCode)}`)}
                          className="w-full min-h-[58px] py-2.5 flex items-center justify-between text-left hover:bg-surface-subtle/60 px-2 -mx-2 rounded-xl transition-colors cursor-pointer group"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="font-semibold text-sm text-ink group-hover:text-canopy dark:group-hover:text-canopy-bright truncate">
                              {getRecordCommodityName(record)}
                            </div>
                            <div className="text-xs text-ink-muted flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{getRecordMandiName(record)}</span>
                              <span aria-hidden="true" className="shrink-0">·</span>
                              <span className="shrink-0 whitespace-nowrap">
                                {formatFarmerRelativeDate(record.priceDate, language)}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <SlidingNumber
                              value={record.modalPrice}
                              prefix="₹"
                              className="text-sm sm:text-base font-bold text-canopy dark:text-canopy-bright"
                            />
                            <div className="text-xs font-medium text-ink-muted">
                              {formatPriceUnit(record.unit, language)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {benchmarkPulseRecords.some((row) => row.provenanceType === 'HISTORICAL_VERIFIED') && (
                  <p className="text-xs text-ink-muted pt-1">{t('baselinePriceNotice')}</p>
                )}
                {!loadingPrices && benchmarkPulseRecords.length > 0 && (
                  <p className="text-xs text-ink-muted pt-0.5">
                    {language === 'hi'
                      ? 'स्रोत: Agmarknet (data.gov.in) · राज्य कृषि विपणन बोर्ड'
                      : language === 'pa'
                      ? 'ਸਰੋਤ: Agmarknet (data.gov.in) · ਰਾਜ ਖੇਤੀਬਾੜੀ ਮੰਡੀ ਬੋਰਡ'
                      : 'Source: Agmarknet (data.gov.in) · State APMC Boards'}
                  </p>
                )}
              </div>

              {/* Clean unboxed tabular national coverage & quick links footer (no fallback flashes or 0 counts while loading) */}
              <div className="pt-3 border-t border-line space-y-3">
                <div className="grid grid-cols-3 divide-x divide-line text-center">
                  <button
                    type="button"
                    onClick={() => navigate('/crops')}
                    className="px-2 py-1 hover:text-canopy dark:hover:text-canopy-bright transition-colors cursor-pointer"
                  >
                    <div className="font-display font-extrabold text-base text-ink tnum min-h-[24px] flex items-center justify-center">
                      {loadingCommodities ? (
                        <span className="h-5 w-10 rounded ms-shimmer inline-block" />
                      ) : (
                        commodities.length.toLocaleString('en-IN')
                      )}
                    </div>
                    <div className="text-xs font-medium text-ink-muted">
                      {language === 'hi' ? 'फ़सलें' : language === 'pa' ? 'ਫ਼ਸਲਾਂ' : 'Crops'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/prices')}
                    className="px-2 py-1 hover:text-canopy dark:hover:text-canopy-bright transition-colors cursor-pointer"
                  >
                    <div className="font-display font-extrabold text-base text-ink tnum min-h-[24px] flex items-center justify-center">
                      {loadingMandis ? (
                        <span className="h-5 w-10 rounded ms-shimmer inline-block" />
                      ) : (
                        mandis.length.toLocaleString('en-IN')
                      )}
                    </div>
                    <div className="text-xs font-medium text-ink-muted">
                      {language === 'hi' ? 'मंडियाँ' : language === 'pa' ? 'ਮੰਡੀਆਂ' : 'APMCs'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/compare')}
                    className="px-2 py-1 hover:text-canopy dark:hover:text-canopy-bright transition-colors cursor-pointer"
                  >
                    <div className="font-display font-extrabold text-base text-ink tnum min-h-[24px] flex items-center justify-center">
                      {loadingMandis ? (
                        <span className="h-5 w-10 rounded ms-shimmer inline-block" />
                      ) : (
                        allMandiStateCount.toLocaleString('en-IN')
                      )}
                    </div>
                    <div className="text-xs font-medium text-ink-muted">
                      {language === 'hi' ? 'राज्य / UT' : language === 'pa' ? 'ਰਾਜ / UT' : 'States'}
                    </div>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-line text-xs">
                  <button
                    type="button"
                    onClick={() => navigate('/compare')}
                    className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-canopy dark:hover:text-canopy-bright transition-colors cursor-pointer"
                  >
                    <Scales weight="duotone" className="w-4 h-4 text-saffron shrink-0" />
                    <span>{t('compareMarketsCardTitle')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/schemes')}
                    className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-canopy dark:hover:text-canopy-bright transition-colors cursor-pointer"
                  >
                    <Bank weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
                    <span>{t('navSchemes')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Voice-First Public Service Navigator Entry Banner */}
      <section
        data-testid="home-service-navigator-entry"
        className="rounded-3xl border border-canopy/30 bg-surface p-4 sm:p-5 shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5 max-w-3xl">
          <div className="w-11 h-11 rounded-2xl bg-canopy-soft border border-canopy/20 flex items-center justify-center shrink-0">
            <ClipboardText weight="duotone" className="w-6 h-6 text-canopy dark:text-canopy-bright" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-bold text-base sm:text-lg text-ink leading-snug">
              {language === 'hi'
                ? 'सरकारी सेवा व दस्तावेज़ तैयारी मार्गदर्शक (बोलकर पूछें)'
                : language === 'pa'
                ? 'ਸਰਕਾਰੀ ਸੇਵਾ ਅਤੇ ਦਸਤਾਵੇਜ਼ ਤਿਆਰੀ ਮਾਰਗਦਰਸ਼ਕ'
                : 'Voice-First Citizen Service & Document Navigator'}
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
              {language === 'hi'
                ? 'अपनी भाषा में बोलकर जानें कि किस दस्तावेज़ की आवश्यकता है, क्या अधूरा है, और अधिकृत केंद्र के लिए तैयारी फ़ाइल तैयार करें।'
                : language === 'pa'
                ? 'ਆਪਣੀ ਬੋਲੀ ਵਿੱਚ ਬੋਲ ਕੇ ਜਾਣੋ ਕਿ ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ, ਕੀ ਬਾਕੀ ਹੈ, ਅਤੇ ਕੇਂਦਰ ਲਈ ਤਿਆਰੀ ਫਾਈਲ ਬਣਾਓ।'
                : 'Speak or type your need in Hindi, Punjabi, or English to get a personalized document checklist, gap review, and printable center-ready summary.'}
            </p>
          </div>
        </div>

        <Link
          to="/service"
          data-testid="home-open-service-navigator-link"
          className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-canopy hover:brightness-110 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-all"
        >
          <Microphone weight="fill" className="w-4 h-4 shrink-0" />
          <span>
            {language === 'hi'
              ? 'सेवा मार्गदर्शक शुरू करें'
              : language === 'pa'
              ? 'ਸੇਵਾ ਮਾਰਗਦਰਸ਼ਕ ਖੋਲ੍ਹੋ'
              : 'Open Service Navigator'}
          </span>
          <ArrowRight weight="bold" className="w-4 h-4 shrink-0" />
        </Link>
      </section>

      {/* Transcription & Verified Voice Response Deck */}
      {(transcription || (response && state === 'answered')) && (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-4"
        >
          {transcription && (
            <div
              data-testid="raw-transcript-box"
              className="p-4 sm:p-5 bg-surface rounded-2xl border border-line shadow-subtle space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink-muted">
                  {t('transcriptionLabel')}
                </span>
                {response?.detectedLanguage && (
                  <span className="font-mono text-canopy dark:text-canopy-bright">
                    {response.detectedLanguage}
                  </span>
                )}
              </div>
              <p className="text-sm sm:text-base font-semibold text-ink leading-relaxed">
                &ldquo;{transcription}&rdquo;
              </p>
            </div>
          )}

          {response && state === 'answered' && (
            <div className="p-5 sm:p-6 bg-surface rounded-2xl border border-canopy/25 shadow-card space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3 flex-wrap gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <CheckCircle weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright shrink-0" />
                  <span className="font-display text-sm font-bold text-canopy dark:text-canopy-bright">
                    {t('responseLabel')}
                  </span>
                  {response.intent && response.intent !== 'UNKNOWN' && (
                    <>
                      <span className="text-ink-subtle">·</span>
                      <span className="text-xs font-mono text-ink-muted">
                        {response.intent}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  <span className="text-xs font-mono text-ink-muted">
                    {response.audioBase64
                      ? response.isLiveGnaniConnected
                        ? t('audioSourceGnani')
                        : t('audioSourceSandbox')
                      : t('audioSourceBrowser')}
                  </span>

                  <button
                    type="button"
                    onClick={toggleAudioPlayback}
                    className={`min-h-[40px] inline-flex items-center space-x-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                      isPlayingAudio
                        ? 'bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200 border border-red-300 dark:border-red-700'
                        : 'bg-canopy text-white hover:brightness-110 shadow-subtle'
                    }`}
                  >
                    {isPlayingAudio ? <Pause weight="fill" className="w-3.5 h-3.5" /> : <Play weight="fill" className="w-3.5 h-3.5" />}
                    <span>{isPlayingAudio ? t('stopAudio') : t('listenAudio')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => playAudioResponse(response)}
                    title="Replay"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-ink-muted hover:text-ink bg-surface-subtle border border-line rounded-full cursor-pointer"
                  >
                    <Repeat weight="bold" className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {response.extractedEntities && Object.keys(response.extractedEntities).length > 0 && (
                <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                  {Object.entries(response.extractedEntities).map(([key, val]) => (
                    <span key={key} className="inline-flex items-center gap-1.5">
                      <Tag weight="duotone" className="w-3.5 h-3.5 text-canopy dark:text-canopy-bright shrink-0" />
                      <span>
                        {key}: <strong className="text-ink">{val}</strong>
                      </span>
                    </span>
                  ))}
                </div>
              )}

              <p className="text-sm sm:text-base leading-relaxed text-ink font-medium max-w-[70ch]">
                {response.responseText}
              </p>

              {response.clarificationNeeded && (
                <Banner
                  status="info"
                  collapsible={false}
                  title={
                    language === 'hi'
                      ? 'कृपया फसल या मंडी स्पष्ट करें'
                      : language === 'pa'
                      ? 'ਕਿਰਪਾ ਕਰਕੇ ਫ਼ਸਲ ਜਾਂ ਮੰਡੀ ਸਪਸ਼ਟ ਕਰੋ'
                      : 'Clarification Requested'
                  }
                  description={response.clarificationReason || response.responseText}
                />
              )}

              {response.priceRecords && response.priceRecords.length > 0 && (
                <div className="pt-3 border-t border-line space-y-3">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-display font-bold text-ink">{t('mandiRateCardTitle')}</span>
                    {response.source && (
                      <span className="font-mono text-ink-muted">
                        {response.source}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-line border-t border-line pt-3 gap-4">
                    {response.priceRecords.map((rec) => (
                      <div key={rec.id} className="space-y-2.5 pt-2 sm:pt-0 sm:px-2 first:pt-0 first:px-0">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-display font-bold text-ink text-sm">
                            {getRecordCommodityName(rec)}
                            {rec.variety && (
                              <span className="ml-1.5 text-xs font-normal text-ink-muted">
                                · {rec.variety}
                              </span>
                            )}
                          </span>
                          <span className="text-xs font-medium text-ink-muted shrink-0">
                            {formatFarmerRelativeDate(rec.priceDate, language)}
                          </span>
                        </div>
                        <div className="text-xs text-ink-muted flex items-center justify-between gap-2">
                          <span>{getRecordMandiName(rec)}, {localizeStateName(rec.state, language)}</span>
                          {rec.dataSource && (
                            <span className="text-xs font-mono text-ink-muted shrink-0">
                              {rec.dataSource}
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between pt-1">
                          <SlidingNumber
                            value={rec.modalPrice}
                            prefix="₹"
                            suffix={` ${formatPriceUnit(rec.unit, language)}`}
                            className="text-lg font-bold text-canopy dark:text-canopy-bright"
                          />
                        </div>
                        <PriceSpreadBar
                          minPrice={rec.minPrice}
                          modalPrice={rec.modalPrice}
                          maxPrice={rec.maxPrice}
                          unit={formatPriceUnit(rec.unit, language)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2.5 border-t border-line flex items-center justify-between text-xs text-ink-muted flex-wrap gap-2">
                <span className="font-mono text-xs">{response.engineNotice}</span>
                <span className="inline-flex items-center gap-1.5 text-canopy dark:text-canopy-bright font-semibold">
                  <CheckCircle weight="fill" className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('queryVerifiedStatus')}</span>
                </span>
              </div>

              {response.relatedQueries && response.relatedQueries.length > 0 && (
                <div className="pt-2 border-t border-line flex flex-wrap gap-2">
                  {response.relatedQueries.map((rq, i) => (
                    <PromptChip key={i} text={rq} onClick={executeTextQuery} />
                  ))}
                </div>
              )}
            </div>
          )}
        </motion.section>
      )}

      {/* Optional Debug Diagnostics Drawer (?debug=1) */}
      {searchParams.get('debug') === '1' && (
        <details className="border border-line rounded-2xl bg-surface text-xs overflow-hidden">
          <summary className="px-4 py-3 cursor-pointer font-mono text-ink-muted hover:text-ink flex items-center justify-between">
            <span className="flex items-center space-x-2">
              <TerminalWindow weight="duotone" className="w-4 h-4 text-canopy" />
              <span>Voice Gateway Diagnostics</span>
            </span>
            <span>{response?.backendLatencyMs ? `${response.backendLatencyMs}ms` : 'ready'}</span>
          </summary>
          <div className="p-4 border-t border-line font-mono grid grid-cols-1 sm:grid-cols-3 gap-3 text-ink">
            <div>Backend: {response?.backendLatencyMs ?? 'N/A'}ms</div>
            <div>STT: {response?.sttLatencyMs ?? 'N/A'}ms</div>
            <div>Roundtrip: {clientRoundtripMs ?? 'N/A'}ms</div>
            <div>Duration: {lastAudioDuration ? `${lastAudioDuration.toFixed(2)}s` : 'N/A'}</div>
            <div>Bytes: {lastAudioSize ? `${(lastAudioSize / 1024).toFixed(1)} KB` : 'N/A'}</div>
            <div>Status: {response?.statusCode ?? 'OK'}</div>
          </div>
        </details>
      )}

      {/* Farmer Watchlist & Opt-In Price Alerts */}
      <WatchlistBar
        priceRecords={priceRecords}
        onSelectCommodity={(comm) => navigate(`/prices?commodity=${comm}`)}
        onSelectMandi={(mandi) => navigate(`/prices?mandi=${mandi}`)}
      />

      {/* Local Weather & Crop Stage Sowing Calendar */}
      <AgriWeatherCalendar />

      {/* Product Pillars Showcase (Editorial 3-Column Feature Strip) */}
      <GsapStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          data-testid="home-pillar-voice"
          onClick={() => {
            const target = document.querySelector<HTMLElement>('[data-testid="home-query-input"]');
            if (target) {
              target.scrollIntoView({ behavior: 'smooth', block: 'center' });
              window.setTimeout(() => target.focus(), 250);
            } else {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className="gs-stagger-item text-left rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-subtle ms-card-interactive space-y-2.5 cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-canopy dark:text-canopy-bright">
              01 · {language === 'hi' ? 'वॉइस असिस्टेंट' : language === 'pa' ? 'ਵਾਇਸ ਅਸਿਸਟੈਂਟ' : 'Voice Studio'}
            </span>
            <Microphone weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright" />
          </div>
          <h3 className="font-display font-bold text-sm sm:text-base text-ink group-hover:text-canopy dark:group-hover:text-canopy-bright transition-colors">
            {language === 'hi'
              ? 'अपनी भाषा में बोलें, तुरंत उत्तर पाएं'
              : language === 'pa'
              ? 'ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਬੋਲੋ, ਤੁਰੰਤ ਜਵਾਬ ਪਾਓ'
              : 'Speak Naturally in Your Dialect'}
          </h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            {language === 'hi'
              ? 'हिन्दी, पंजाबी, मराठी और 10 भारतीय भाषाओं में सटीक आवाज़ पहचान एवं मंडी भाव।'
              : language === 'pa'
              ? 'ਪੰਜਾਬੀ, ਹਿੰਦੀ ਅਤੇ 10 ਭਾਰਤੀ ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ ਤੁਰੰਤ ਬੋਲ ਕੇ ਮੰਡੀ ਭਾਅ ਜਾਣੋ।'
              : 'Multilingual speech recognition and spoken replies across 10 Indian agricultural languages.'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/compare')}
          className="gs-stagger-item text-left rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-subtle ms-card-interactive space-y-2.5 cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-saffron-text">
              02 · {language === 'hi' ? 'एपीएमसी तुलना' : language === 'pa' ? 'ਏ.ਪੀ.ਐਮ.ਸੀ. ਤੁਲਨਾ' : 'APMC Ledger'}
            </span>
            <Scales weight="duotone" className="w-5 h-5 text-saffron" />
          </div>
          <h3 className="font-display font-bold text-sm sm:text-base text-ink group-hover:text-canopy dark:group-hover:text-canopy-bright transition-colors">
            {language === 'hi'
              ? 'परिवहन के बाद शुद्ध मुनाफे की तुलना'
              : language === 'pa'
              ? 'ਢੋਆ-ਢੁਆਈ ਤੋਂ ਬਾਅਦ ਸ਼ੁੱਧ ਮੁਨਾਫੇ ਦੀ ਤੁਲਨਾ'
              : 'Net Realization After Transport'}
          </h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            {language === 'hi'
              ? 'आस-पास की मंडियों में न्यूनतम, अधिकतम व मॉडल भाव और भाड़े के बाद शुद्ध लाभ देखें।'
              : language === 'pa'
              ? 'ਨੇੜਲੀਆਂ ਮੰਡੀਆਂ ਦੇ ਭਾਅ ਅਤੇ ਕਿਰਾਏ ਤੋਂ ਬਾਅਦ ਅਸਲ ਬਚਤ ਦੀ ਤੁਲਨਾ ਕਰੋ।'
              : 'Compare modal rates, auction spread, and transport-adjusted earnings across yards.'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/crops')}
          className="gs-stagger-item text-left rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-subtle ms-card-interactive space-y-2.5 cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-canopy dark:text-canopy-bright">
              03 · {language === 'hi' ? 'फ़सल ज्ञानकोश' : language === 'pa' ? 'ਫ਼ਸਲ ਗਿਆਨਕੋਸ਼' : 'All-India Crops'}
            </span>
            <Plant weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright" />
          </div>
          <h3 className="font-display font-bold text-sm sm:text-base text-ink group-hover:text-canopy dark:group-hover:text-canopy-bright transition-colors">
            {language === 'hi'
              ? 'भारत की सभी प्रमुख फसलों का ज्ञानकोश'
              : language === 'pa'
              ? 'ਭਾਰਤ ਦੀਆਂ ਸਾਰੀਆਂ ਫ਼ਸਲਾਂ ਦਾ ਗਿਆਨਕੋਸ਼'
              : 'All-India Crop Encyclopedia'}
          </h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            {language === 'hi'
              ? 'अनाज, श्री अन्न, दलहन, तिलहन, मसाले, सब्ज़ियाँ और फलों की किस्में, सिंचाई और रोग सलाह।'
              : language === 'pa'
              ? 'ਅਨਾਜ, ਮੋਟੇ ਅਨਾਜ, ਦਾਲਾਂ, ਤੇਲ ਬੀਜ, ਮਸਾਲੇ ਅਤੇ ਬਾਗਬਾਨੀ ਫ਼ਸਲਾਂ ਦੀ ਪੂਰੀ ਜਾਣਕਾਰੀ।'
              : 'Cereals, Millets, Pulses, Oilseeds, Spices, Vegetables & Fruits — varieties, NPK, irrigation & storage.'}
          </p>
        </button>
      </GsapStaggerGrid>

      {/* Monitored APMCs Directory & Recent Queries Grid */}
      <GsapStaggerGrid
        depKey={`${mandis.length}-${mandiStateFilter}-${showAllMandis}`}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
      >
        <div className="gs-stagger-item lg:col-span-8 border border-line rounded-3xl bg-surface p-4 sm:p-5 shadow-subtle flex flex-col justify-between gap-3.5 min-w-0">
          <div className="space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-line">
              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                <MapPin weight="duotone" className="w-4 h-4 text-saffron shrink-0" />
                <h3 className="font-display font-bold text-sm sm:text-base text-ink">
                  {t('nearbyMandisTitle')}
                </h3>
                {!loadingMandis && (
                  <span className="text-xs font-mono tnum text-ink-muted">
                    · {mandis.length.toLocaleString('en-IN')} APMCs · {allMandiStateCount.toLocaleString('en-IN')} {language === 'hi' ? 'राज्य' : language === 'pa' ? 'ਰਾਜ' : 'States'}
                  </span>
                )}
              </div>

              <div className="relative w-full sm:w-56">
                <MagnifyingGlass
                  weight="bold"
                  className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={mandiSearch}
                  onChange={(e) => {
                    setMandiSearch(e.target.value);
                    setShowAllMandis(false);
                  }}
                  placeholder={
                    language === 'hi'
                      ? 'मंडी, जिला या राज्य खोजें...'
                      : language === 'pa'
                      ? 'ਮੰਡੀ, ਜ਼ਿਲ੍ਹਾ ਜਾਂ ਰਾਜ ਖੋਜੋ...'
                      : 'Search mandi, district, state...'
                  }
                  aria-label="Filter monitored APMC mandis"
                  data-testid="home-mandi-search"
                  className="w-full min-h-[36px] pl-8 pr-7 py-1.5 rounded-full bg-surface-subtle border border-line text-xs text-ink placeholder-ink-subtle focus:outline-none focus:border-canopy-bright"
                />
                {mandiSearch && (
                  <button
                    type="button"
                    onClick={() => setMandiSearch('')}
                    aria-label="Clear mandi search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X weight="bold" className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* State Quick-Filter Chips with Scroll Buttons */}
            {mandis.length > 0 && (
              <ScrollableChipRow
                ariaLabel={language === 'hi' ? 'राज्य अनुसार मंडी फ़िल्टर' : language === 'pa' ? 'ਰਾਜ ਅਨੁਸਾਰ ਮੰਡੀ ਫ਼ਿਲਟਰ' : 'Filter APMCs by state'}
                prevAriaLabel={language === 'hi' ? 'बाएं राज्य देखें' : language === 'pa' ? 'ਖੱਬੇ ਰਾਜ ਵੇਖੋ' : 'Previous states'}
                nextAriaLabel={language === 'hi' ? 'दाएं और राज्य देखें' : language === 'pa' ? 'ਸੱਜੇ ਹੋਰ ਰਾਜ ਵੇਖੋ' : 'More states'}
              >
                <button
                  type="button"
                  data-testid="home-mandi-state-ALL"
                  onClick={() => {
                    setMandiStateFilter('ALL');
                    setShowAllMandis(false);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                    mandiStateFilter === 'ALL'
                      ? 'bg-canopy text-white border-canopy'
                      : 'bg-surface-subtle text-ink-muted border-line hover:text-ink'
                  }`}
                >
                  {language === 'hi' ? 'सभी राज्य' : language === 'pa' ? 'ਸਾਰੇ ਰਾਜ' : 'All States'} ({mandisMatchingSearch.length.toLocaleString('en-IN')})
                </button>
                {matchingLiveCount > 0 && (
                  <button
                    type="button"
                    data-testid="home-mandi-state-LIVE"
                    onClick={() => {
                      setMandiStateFilter('LIVE');
                      setShowAllMandis(false);
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                      mandiStateFilter === 'LIVE'
                        ? 'bg-canopy text-white border-canopy'
                        : 'bg-surface-subtle text-canopy dark:text-canopy-bright border-canopy/30 hover:bg-canopy-soft'
                    }`}
                  >
                    {getLiveTodayLabel(language)} ({matchingLiveCount.toLocaleString('en-IN')})
                  </button>
                )}
                {mandiStateCounts.slice(0, 14).map(([st, count]) => (
                  <button
                    key={st}
                    type="button"
                    data-testid={`home-mandi-state-${st}`}
                    onClick={() => {
                      setMandiStateFilter(st);
                      setShowAllMandis(false);
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                      mandiStateFilter === st
                        ? 'bg-canopy text-white border-canopy font-semibold'
                        : 'bg-surface-subtle text-ink-muted border-line hover:text-ink'
                    }`}
                  >
                    {localizeStateName(st, language)} ({count.toLocaleString('en-IN')})
                  </button>
                ))}
              </ScrollableChipRow>
            )}

            {loadingMandis ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-[62px] rounded-xl border border-line ms-shimmer" />
                ))}
              </div>
            ) : errorMandis ? (
              <div className="py-5 px-4 rounded-2xl bg-surface-subtle/60 border border-line text-center space-y-2">
                <p className="text-xs text-ink-muted">{t('error')}</p>
                <button
                  type="button"
                  onClick={() => refetchMandis()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-canopy text-white text-xs font-semibold cursor-pointer"
                >
                  <ArrowCounterClockwise weight="bold" className="w-3.5 h-3.5" />
                  <span>{t('retry')}</span>
                </button>
              </div>
            ) : visibleMandis.length === 0 ? (
              <div
                data-testid="home-mandi-empty-state"
                className="py-5 px-4 rounded-2xl bg-surface-subtle/60 border border-line text-center space-y-3"
              >
                <p className="text-xs sm:text-sm font-medium text-ink">
                  {language === 'hi'
                    ? 'इस खोज के लिए कोई एपीएमसी मंडी नहीं मिली।'
                    : language === 'pa'
                    ? 'ਇਸ ਖੋਜ ਲਈ ਕੋਈ ਏ.ਪੀ.ਐਮ.ਸੀ. ਮੰਡੀ ਨਹੀਂ ਮਿਲੀ।'
                    : 'No APMC mandis match your filter.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="text-xs text-ink-muted">
                    {language === 'hi' ? 'इन्हें आज़माएं:' : language === 'pa' ? 'ਇਹ ਖੋਜ ਕੇ ਵੇਖੋ:' : 'Try:'}
                  </span>
                  {(language === 'hi'
                    ? ['खन्ना', 'कोटा', 'जोधपुर', 'आज़ादपुर']
                    : language === 'pa'
                    ? ['ਖੰਨਾ', 'ਲੁਧਿਆਣਾ', 'ਅੰਮ੍ਰਿਤਸਰ', 'ਕੋਟਾ']
                    : ['Khanna', 'Kota', 'Jodhpur', 'Azadpur']
                  ).map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        setMandiStateFilter('ALL');
                        setMandiSearch(suggestion);
                        setShowAllMandis(false);
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-full bg-surface border border-line hover:border-canopy/50 text-xs font-medium text-ink cursor-pointer"
                    >
                      {suggestion}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setMandiSearch('');
                      setMandiStateFilter('ALL');
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-full bg-canopy text-white text-xs font-semibold cursor-pointer"
                  >
                    {t('filterReset')}
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-x-4 divide-y divide-line ${
                  showAllMandis ? 'max-h-[420px] overflow-y-auto pr-1' : ''
                }`}
              >
                {visibleMandis.map((mandi) => {
                  const topRate = topPriceByMandi.get(mandi.code);
                  return (
                    <button
                      key={mandi.id}
                      type="button"
                      data-testid={`home-mandi-row-${mandi.code}`}
                      onClick={() => setInspectedMandi(mandi)}
                      className="min-h-[68px] px-2.5 py-2.5 rounded-xl hover:bg-surface-subtle/75 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-semibold text-xs sm:text-sm text-ink group-hover:text-canopy dark:group-hover:text-canopy-bright truncate">
                          {getMandiName(mandi.code, mandi.nameHi || mandi.nameEn)}
                        </div>
                        <div className="text-xs text-ink-muted truncate">
                          {mandi.district}, {localizeStateName(mandi.state, language)}
                        </div>
                        {topRate && (
                          <div className="text-xs text-ink-muted flex items-center gap-1.5 min-w-0 pt-0.5">
                            <span className="font-medium text-ink truncate">
                              {getRecordCommodityName(topRate)}
                            </span>
                            <span aria-hidden="true" className="shrink-0">·</span>
                            <span className="shrink-0 whitespace-nowrap">
                              {formatFarmerRelativeDate(topRate.priceDate, language)}
                            </span>
                          </div>
                        )}
                      </div>
                      {topRate ? (
                        <div className="text-right shrink-0">
                          <div className="text-sm sm:text-base font-mono font-bold tnum text-canopy dark:text-canopy-bright">
                            ₹{topRate.modalPrice.toLocaleString('en-IN')}
                          </div>
                          <div className="text-xs text-ink-muted whitespace-nowrap">
                            {formatPriceUnit(topRate.unit, language)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-ink-muted shrink-0">
                          {language === 'hi'
                            ? 'ताज़ा भाव प्रतीक्षित'
                            : language === 'pa'
                            ? 'ਤਾਜ਼ਾ ਭਾਅ ਉਡੀਕ ਵਿੱਚ'
                            : 'No recent rate'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {!loadingMandis && !errorMandis && visibleMandis.length > 0 && (
            <div className="space-y-1.5 pt-2.5 border-t border-line text-xs">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-ink-muted font-mono text-xs tnum">
                  {language === 'hi'
                    ? `${filteredMandis.length.toLocaleString('en-IN')} में से ${visibleMandis.length.toLocaleString('en-IN')} मंडियाँ दिखाई जा रही हैं`
                    : language === 'pa'
                    ? `${filteredMandis.length.toLocaleString('en-IN')} ਵਿੱਚੋਂ ${visibleMandis.length.toLocaleString('en-IN')} ਮੰਡੀਆਂ ਦਿਖਾਈਆਂ ਜਾ ਰਹੀਆਂ ਹਨ`
                    : `Showing ${visibleMandis.length.toLocaleString('en-IN')} of ${filteredMandis.length.toLocaleString('en-IN')} APMC yards`}
                </span>
                <div className="flex items-center gap-3">
                  {filteredMandis.length > 8 && (
                    <button
                      type="button"
                      data-testid="home-mandi-toggle-all"
                      onClick={() => setShowAllMandis((prev) => !prev)}
                      className="font-semibold text-canopy dark:text-canopy-bright hover:underline cursor-pointer"
                    >
                      {showAllMandis
                        ? language === 'hi'
                          ? 'कम दिखाएं'
                          : language === 'pa'
                          ? 'ਘੱਟ ਵੇਖੋ'
                          : 'Show less'
                        : language === 'hi'
                        ? `सभी ${filteredMandis.length.toLocaleString('en-IN')} मंडियाँ देखें`
                        : language === 'pa'
                        ? `ਸਾਰੀਆਂ ${filteredMandis.length.toLocaleString('en-IN')} ਮੰਡੀਆਂ ਵੇਖੋ`
                        : `View all ${filteredMandis.length.toLocaleString('en-IN')} APMCs`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/prices')}
                    className="font-semibold text-ink-muted hover:text-canopy dark:hover:text-canopy-bright inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{t('viewAllRates')}</span>
                    <ArrowRight weight="bold" className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-ink-muted">
                {language === 'hi'
                  ? 'स्रोत: Agmarknet (data.gov.in) · राज्य कृषि विपणन बोर्ड'
                  : language === 'pa'
                  ? 'ਸਰੋਤ: Agmarknet (data.gov.in) · ਰਾਜ ਖੇਤੀਬਾੜੀ ਮੰਡੀ ਬੋਰਡ'
                  : 'Source: Agmarknet (data.gov.in) · State APMC Boards'}
              </p>
            </div>
          )}
        </div>

        <div className="gs-stagger-item lg:col-span-4 border border-line rounded-3xl bg-surface p-4 sm:p-5 shadow-subtle flex flex-col justify-between gap-3.5 min-w-0">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-line">
              <div className="flex items-center space-x-2">
                <Clock weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
                <h3 className="font-display font-bold text-sm text-ink">
                  {recentQueries.length > 0 ? t('recentQueriesTitle') : t('popularQueriesTitle')}
                </h3>
              </div>
              {recentQueries.length > 0 && (
                <button
                  type="button"
                  onClick={clearRecentQueries}
                  className="text-xs text-ink-muted hover:text-red-600 transition-colors cursor-pointer"
                >
                  {t('clearRecent')}
                </button>
              )}
            </div>

            {recentQueries.length === 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-ink-muted leading-relaxed">
                  {language === 'hi'
                    ? 'तुरंत भाव या कृषि सलाह जानने के लिए किसी प्रश्न पर टैप करें:'
                    : language === 'pa'
                    ? 'ਤੁਰੰਤ ਭਾਅ ਜਾਂ ਖੇਤੀ ਸਲਾਹ ਜਾਣਨ ਲਈ ਕਿਸੇ ਸਵਾਲ ਤੇ ਟੈਪ ਕਰੋ:'
                    : 'Tap a popular question to check verified mandi rates or crop guidance:'}
                </p>
                {suggestedQueries.slice(0, 5).map((q, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => executeTextQuery(q.text)}
                    className="w-full text-left p-2.5 rounded-xl border border-line bg-surface-subtle/50 hover:border-canopy/40 hover:bg-canopy-soft/35 transition-all cursor-pointer flex items-center justify-between gap-2 group"
                  >
                    <span className="text-xs text-ink group-hover:text-canopy dark:group-hover:text-canopy-bright line-clamp-2">
                      &ldquo;{q.text}&rdquo;
                    </span>
                    <ArrowRight weight="bold" className="w-3.5 h-3.5 text-ink-muted group-hover:text-canopy shrink-0" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {recentQueries.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => executeTextQuery(item.query)}
                    className="w-full text-left p-3 rounded-xl border border-line bg-surface-subtle/50 hover:border-canopy/35 transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs font-mono text-ink-muted mb-0.5 gap-2">
                      <span className="font-semibold text-canopy dark:text-canopy-bright truncate">
                        &ldquo;{item.query}&rdquo;
                      </span>
                      <span className="text-xs shrink-0">
                        {new Date(item.timestamp).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-ink line-clamp-2 leading-relaxed">{item.response}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2.5 border-t border-line flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => navigate('/crops')}
              className="font-semibold text-canopy dark:text-canopy-bright hover:underline cursor-pointer"
            >
              {language === 'hi'
                ? `${commodities.length || 45} फ़सलें देखें`
                : language === 'pa'
                ? `${commodities.length || 45} ਫ਼ਸਲਾਂ ਵੇਖੋ`
                : `Explore ${commodities.length || 45} Crops`}
            </button>
            <button
              type="button"
              onClick={() => navigate('/compare')}
              className="font-semibold text-ink-muted hover:text-canopy dark:hover:text-canopy-bright inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{t('navCompare')}</span>
              <ArrowRight weight="bold" className="w-3 h-3" />
            </button>
          </div>
        </div>
      </GsapStaggerGrid>

      {/* Astryx Native Top-Layer APMC Quick-Inspect Dialog */}
      <Dialog
        isOpen={inspectedMandi !== null}
        onOpenChange={(open) => {
          if (!open) setInspectedMandi(null);
        }}
        purpose="info"
        width={540}
      >
        {inspectedMandi && (() => {
          const mandiRates = inspectedMandiRates;
          return (
            <div className="space-y-4">
              <DialogHeader
                title={getMandiName(inspectedMandi.code, inspectedMandi.nameHi || inspectedMandi.nameEn)}
                subtitle={`${inspectedMandi.district}, ${localizeStateName(inspectedMandi.state, language)}`}
                onOpenChange={(open) => {
                  if (!open) setInspectedMandi(null);
                }}
              />

              {mandiRates.length === 0 ? (
                <p className="text-xs text-ink-muted py-4 text-center">{t('noPriceData')}</p>
              ) : (
                <div className="divide-y divide-line">
                  {mandiRates.slice(0, 4).map((rec) => (
                    <div
                      key={rec.id}
                      className="py-3 first:pt-0 last:pb-0 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="min-w-0">
                          <span className="font-display font-bold text-ink">
                            {getRecordCommodityName(rec)}
                          </span>
                          {rec.variety && (
                            <span className="ml-1.5 text-ink-muted">· {rec.variety}</span>
                          )}
                        </div>
                        <span className="text-xs font-medium text-ink-muted shrink-0">
                          {formatFarmerRelativeDate(rec.priceDate, language)}
                        </span>
                      </div>
                      <PriceSpreadBar
                        minPrice={rec.minPrice}
                        modalPrice={rec.modalPrice}
                        maxPrice={rec.maxPrice}
                        unit={formatPriceUnit(rec.unit, language)}
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-line">
                <div className="flex-1">
                  <Button
                    label={t('viewAllRates')}
                    variant="primary"
                    size="lg"
                    width="100%"
                    endContent={<ArrowRight weight="bold" className="w-3.5 h-3.5" />}
                    onClick={() => {
                      const code = inspectedMandi.code;
                      setInspectedMandi(null);
                      navigate(`/prices?mandi=${encodeURIComponent(code)}`);
                    }}
                  />
                </div>
                <Button
                  label={t('navCompare')}
                  variant="secondary"
                  size="lg"
                  icon={<Scales weight="duotone" className="w-4 h-4 text-saffron-text" />}
                  onClick={() => {
                    setInspectedMandi(null);
                    navigate('/compare');
                  }}
                />
              </div>
            </div>
          );
        })()}
      </Dialog>
    </div>
  );
};
