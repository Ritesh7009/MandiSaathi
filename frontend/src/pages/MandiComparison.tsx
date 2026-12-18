import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Table, proportional, type TableColumn } from '@astryxdesign/core/Table';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/apiClient';
import { useWebCmdPage } from '../services/webcmdBridge';
import { MetricTile } from '../components/ui/MetricTile';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { GsapStaggerGrid } from '../components/ui/MotionPrimitives';
import { LottieBadge } from '../components/ui/LottieBadge';
import { MandiCorridorViz } from '../components/ui/MandiCorridorViz';
import { ScrollableChipRow } from '../components/ui/ScrollableChipRow';
import { renderProvenanceBadge } from './PriceIntelligence';
import {
  formatFarmerRelativeDate,
  formatPriceUnit,
  localizeStateName,
} from '../utils/format';
import {
  Scales,
  Grains,
  Trophy,
  ArrowsLeftRight,
  Check,
  Truck,
  MagnifyingGlass,
  X,
} from '@phosphor-icons/react';
import { PriceRecord } from '../types';

type CompareTableRow = PriceRecord & Record<string, unknown>;

export const MandiComparison: React.FC = () => {
  const { language, t, getCommodityName, getMandiName } = useLanguage();
  const { theme } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();

  const [selectedCommodity, setSelectedCommodity] = useState<string>(
    () => (searchParams.get('commodity') || 'WHEAT').toUpperCase()
  );
  const [selectedVariety, setSelectedVariety] = useState<string>(() => searchParams.get('variety') || '');
  const [selectedMandis, setSelectedMandis] = useState<string[]>(() => {
    const param = searchParams.get('mandis');
    if (param) {
      const parsed = param
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
        .slice(0, 6);
      if (parsed.length >= 2) return parsed;
    }
    return ['KHANNA_PB', 'SIRSA_HR', 'KARNAL_HR'];
  });
  const [quantityQtl, setQuantityQtl] = useState<number>(() => {
    const raw = Number(searchParams.get('qty'));
    return Number.isFinite(raw) && raw > 0 ? raw : 25;
  });
  const [distanceKm, setDistanceKm] = useState<number>(30);
  const [transportMode, setTransportMode] = useState<'per_qtl' | 'per_km'>('per_qtl');
  const [transportRatePerQtl, setTransportRatePerQtl] = useState<number>(() => {
    const raw = Number(searchParams.get('freight'));
    return Number.isFinite(raw) && raw >= 0 ? raw : 35;
  });
  const [transportRatePerKm, setTransportRatePerKm] = useState<number>(25);
  const [loadingPerQtl, setLoadingPerQtl] = useState<number>(10);
  const [unloadingPerQtl, setUnloadingPerQtl] = useState<number>(10);
  const [marketFeePercent, setMarketFeePercent] = useState<number>(2);
  const [customSellingPrice, setCustomSellingPrice] = useState<number | null>(null);
  const [mandiSearchQuery, setMandiSearchQuery] = useState<string>('');
  const [zoomChartAxis, setZoomChartAxis] = useState<boolean>(true);

  const { data: commodities = [] } = useQuery({
    queryKey: ['commoditiesForCompare'],
    queryFn: () => api.getCommodities(),
    staleTime: 120000,
  });

  useEffect(() => {
    const requestedCommodity = searchParams.get('commodity');
    if (requestedCommodity && commodities.length > 0) {
      const normalized = requestedCommodity.trim().toLowerCase();
      const matched = commodities.find(
        (c) =>
          c.code.toLowerCase() === normalized ||
          c.nameEn.toLowerCase() === normalized ||
          c.nameHi?.toLowerCase() === normalized
      );
      if (matched) {
        setSelectedCommodity(matched.code);
        setSelectedVariety('');
      }
    }
  }, [searchParams, commodities]);

  const { data: mandis = [] } = useQuery({
    queryKey: ['allMandisForCompare'],
    queryFn: () => api.getMandis(),
    staleTime: 120000,
  });

  // Discover distinct varieties reported for selectedCommodity so farmers can switch varieties cleanly
  const { data: availableVarieties = [] } = useQuery({
    queryKey: ['commodityVarietiesForCompare', selectedCommodity],
    queryFn: () => (selectedCommodity ? api.getVarieties(selectedCommodity) : Promise.resolve([])),
    staleTime: 120000,
  });

  const [showActiveOnly, setShowActiveOnly] = useState<boolean>(false);

  // Discover mandis actively reporting selectedCommodity so switching crops auto-selects valid markets
  const { data: commodityActivePrices = [] } = useQuery({
    queryKey: ['commodityActiveMandisForCompare', selectedCommodity],
    queryFn: () => (selectedCommodity ? api.getPrices(selectedCommodity, undefined, { size: 100 }) : Promise.resolve([])),
    staleTime: 60000,
  });

  const activeRateByMandi = useMemo(() => {
    const map = new Map<string, number>();
    for (const rec of commodityActivePrices) {
      if (!map.has(rec.mandiCode)) {
        map.set(rec.mandiCode, rec.modalPrice);
      }
    }
    return map;
  }, [commodityActivePrices]);

  useEffect(() => {
    if (!commodityActivePrices.length) return;
    const activeCodes = Array.from(new Set(commodityActivePrices.map((r) => r.mandiCode)));
    if (activeCodes.length < 2) return;
    setSelectedMandis((prev) => {
      const overlap = prev.filter((code) => activeCodes.includes(code));
      if (overlap.length >= 2) return prev;
      return activeCodes.slice(0, Math.min(4, activeCodes.length));
    });
  }, [selectedCommodity, commodityActivePrices]);

  const filteredMandis = useMemo(() => {
    const q = mandiSearchQuery.trim().toLowerCase();
    const base = mandis.filter((m) => {
      if (showActiveOnly && !activeRateByMandi.has(m.code)) return false;
      if (!q) return true;
      return (
        m.nameEn.toLowerCase().includes(q) ||
        m.nameHi?.toLowerCase().includes(q) ||
        m.namePa?.toLowerCase().includes(q) ||
        m.district.toLowerCase().includes(q) ||
        m.state.toLowerCase().includes(q)
      );
    });
    // Always prioritize APMC mandis actively reporting the selected crop at the top
    return [...base].sort((a, b) => {
      const aActive = activeRateByMandi.has(a.code) ? 1 : 0;
      const bActive = activeRateByMandi.has(b.code) ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return (activeRateByMandi.get(b.code) || 0) - (activeRateByMandi.get(a.code) || 0);
    });
  }, [mandis, mandiSearchQuery, showActiveOnly, activeRateByMandi]);

  const {
    data: comparison,
    isLoading: loadingComparison,
    isError: errorComparison,
    error: compError,
    refetch: refetchComparison,
  } = useQuery({
    queryKey: ['priceComparison', selectedCommodity, selectedMandis, selectedVariety],
    queryFn: () =>
      api.comparePrices(selectedCommodity, selectedMandis, selectedVariety || undefined),
    enabled: !!selectedCommodity && selectedMandis.length >= 2,
    staleTime: 60000,
  });

  const toggleMandiSelection = (code: string) => {
    setSelectedMandis((prev) => {
      if (prev.includes(code)) {
        if (prev.length <= 1) return prev;
        return prev.filter((c) => c !== code);
      }
      if (prev.length >= 6) return prev;
      return [...prev, code];
    });
  };

  const analytics = useMemo(() => {
    if (!comparison?.records || comparison.records.length === 0) return null;
    const records = comparison.records;
    let best = records[0]!;
    let lowest = records[0]!;
    records.forEach((r) => {
      if (r.modalPrice > best.modalPrice) best = r;
      if (r.modalPrice < lowest.modalPrice) lowest = r;
    });
    const spread = best.modalPrice - lowest.modalPrice;
    return { best, lowest, spread, count: records.length };
  }, [comparison]);

  const effectiveSellingPrice = useMemo(() => {
    if (customSellingPrice !== null && Number.isFinite(customSellingPrice) && customSellingPrice >= 0) {
      return customSellingPrice;
    }
    return analytics?.best.modalPrice ?? 0;
  }, [customSellingPrice, analytics]);

  const calculatorInput = useMemo(
    () => ({
      quantityQtl: Math.max(0.1, quantityQtl),
      distanceKm: Math.max(0, distanceKm),
      transportRatePerQtl: transportMode === 'per_qtl' ? Math.max(0, transportRatePerQtl) : undefined,
      transportRatePerKm: transportMode === 'per_km' ? Math.max(0, transportRatePerKm) : undefined,
      loadingPerQtl: Math.max(0, loadingPerQtl),
      unloadingPerQtl: Math.max(0, unloadingPerQtl),
      marketFeePercent: Math.max(0, Math.min(25, marketFeePercent)),
      estimatedSellingPricePerQtl: Math.max(0, effectiveSellingPrice),
      comparisonPricePerQtl: analytics?.lowest.modalPrice,
    }),
    [
      quantityQtl,
      distanceKm,
      transportMode,
      transportRatePerQtl,
      transportRatePerKm,
      loadingPerQtl,
      unloadingPerQtl,
      marketFeePercent,
      effectiveSellingPrice,
      analytics?.lowest.modalPrice,
    ],
  );

  const { data: serverSellingResult } = useQuery({
    queryKey: ['sellingReturnCalc', calculatorInput],
    queryFn: () => api.calculateSellingReturn(calculatorInput),
    enabled: calculatorInput.estimatedSellingPricePerQtl > 0,
    staleTime: 30000,
  });

  const transportCalc = useMemo(() => {
    if (serverSellingResult) return serverSellingResult;
    const qty = calculatorInput.quantityQtl;
    const grossSellingAmount = Number((qty * calculatorInput.estimatedSellingPricePerQtl).toFixed(2));
    const freightExpense = Number(
      (
        transportMode === 'per_km'
          ? calculatorInput.distanceKm * (calculatorInput.transportRatePerKm ?? 0)
          : qty * (calculatorInput.transportRatePerQtl ?? 0)
      ).toFixed(2),
    );
    const handlingExpense = Number(
      (qty * (calculatorInput.loadingPerQtl + calculatorInput.unloadingPerQtl)).toFixed(2),
    );
    const marketChargesExpense = Number(
      ((grossSellingAmount * calculatorInput.marketFeePercent) / 100).toFixed(2),
    );
    const totalEstimatedExpenses = Number(
      (freightExpense + handlingExpense + marketChargesExpense).toFixed(2),
    );
    const estimatedNetSellingReturn = Number((grossSellingAmount - totalEstimatedExpenses).toFixed(2));
    const effectiveNetPerQtl = Number((estimatedNetSellingReturn / qty).toFixed(2));
    const comparisonGross =
      analytics?.lowest.modalPrice !== undefined
        ? Number((qty * analytics.lowest.modalPrice).toFixed(2))
        : null;
    const estimatedNetDifferenceVsComparison =
      comparisonGross !== null ? Number((estimatedNetSellingReturn - comparisonGross).toFixed(2)) : null;

    return {
      quantityQtl: qty,
      distanceKm: calculatorInput.distanceKm,
      estimatedSellingPricePerQtl: calculatorInput.estimatedSellingPricePerQtl,
      grossSellingAmount,
      freightExpense,
      handlingExpense,
      marketChargesExpense,
      totalEstimatedExpenses,
      estimatedNetSellingReturn,
      effectiveNetPerQtl,
      comparisonMandiGrossAmount: comparisonGross,
      estimatedNetDifferenceVsComparison,
      disclaimer:
        'Estimated selling return only. Actual earnings depend on produce moisture, quality grade, weighment, and market deductions; this is not a guaranteed profit.',
    };
  }, [serverSellingResult, calculatorInput, transportMode, analytics?.lowest.modalPrice]);

  const chartData = useMemo(() => {
    if (!comparison?.records) return [];
    return comparison.records.map((r) => ({
      name: getMandiName(r.mandiCode, r.mandiNameHi || r.mandiNameEn),
      min: r.minPrice,
      modal: r.modalPrice,
      max: r.maxPrice,
      date: r.priceDate,
    }));
  }, [comparison, getMandiName]);

  const chartYAxisDomain = useMemo<[number, number] | undefined>(() => {
    if (!zoomChartAxis || chartData.length === 0) return undefined;
    const lows = chartData.map((d) => d.min);
    const highs = chartData.map((d) => d.max);
    const lo = Math.min(...lows);
    const hi = Math.max(...highs);
    const pad = Math.max(25, Math.round((hi - lo) * 0.45));
    const lower = Math.max(0, Math.floor((lo - pad) / 10) * 10);
    const upper = Math.ceil((hi + pad) / 10) * 10;
    return [lower, upper];
  }, [zoomChartAxis, chartData]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (selectedCommodity) next.set('commodity', selectedCommodity);
    if (selectedMandis.length >= 2) next.set('mandis', selectedMandis.join(','));
    if (selectedVariety) next.set('variety', selectedVariety);
    if (quantityQtl !== 25) next.set('qty', String(quantityQtl));
    if (transportRatePerQtl !== 35) next.set('freight', String(transportRatePerQtl));
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [selectedCommodity, selectedMandis, selectedVariety, quantityQtl, transportRatePerQtl, searchParams, setSearchParams]);

  useWebCmdPage({
    page: 'compare',
    path: '/compare',
    title: 'Mandi Comparison & Parity Solver',
    state: {
      selectedCommodity,
      selectedVariety,
      selectedMandis,
      transportRatePerQtl,
      analytics,
      transportCalc,
    },
    selectors: {
      commoditySelect: '[data-testid="compare-commodity-select"]',
      varietySelect: '[data-testid="compare-variety-select"]',
      mandiSearch: '[data-testid="compare-mandi-search"]',
      activeOnlyToggle: '[data-testid="compare-active-only-toggle"]',
      freightInput: '[data-testid="compare-freight-input"]',
    },
    tools: [
      {
        name: 'compare_mandi_prices',
        description: 'Compare modal, min, and max prices for a commodity across 2 to 6 APMC mandis.',
        inputSchema: {
          type: 'object',
          properties: {
            commodity: { type: 'string', description: 'Commodity code e.g. WHEAT, CUMIN, COTTON' },
            mandis: {
              type: 'array',
              items: { type: 'string' },
              description: 'List of 2 to 6 mandi codes e.g. ["KHANNA_PB", "SIRSA_HR"]',
            },
            variety: { type: 'string' },
          },
          required: ['commodity'],
        },
        execute: async ({ commodity, mandis: requestedMandis, variety }) => {
          const code = String(commodity || 'WHEAT').trim().toUpperCase();
          const mandiCodes = Array.isArray(requestedMandis)
            ? requestedMandis.map((m) => String(m).trim().toUpperCase()).filter(Boolean).slice(0, 6)
            : selectedMandis;
          setSelectedCommodity(code);
          setSelectedVariety(typeof variety === 'string' ? variety : '');
          if (mandiCodes.length >= 2) setSelectedMandis(mandiCodes);
          const result = await api.comparePrices(
            code,
            mandiCodes.length >= 2 ? mandiCodes : selectedMandis,
            typeof variety === 'string' && variety ? variety : undefined
          );
          return result as unknown as Record<string, unknown>;
        },
      },
      {
        name: 'set_selling_calculator_inputs',
        description:
          'Configure quantity (Qtl), distance (km), transport rate, loading/unloading charges, market fee %, and estimated selling price for the selling return calculator.',
        inputSchema: {
          type: 'object',
          properties: {
            quantityQtl: { type: 'number', description: 'Produce quantity in quintals.' },
            distanceKm: { type: 'number', description: 'Transport distance in km.' },
            ratePerQtl: { type: 'number', description: 'Transport cost in INR per quintal (0–500).' },
            loadingPerQtl: { type: 'number', description: 'Loading charges INR/qtl.' },
            unloadingPerQtl: { type: 'number', description: 'Unloading charges INR/qtl.' },
            marketFeePercent: { type: 'number', description: 'APMC/market charges %.' },
          },
        },
        execute: ({ quantityQtl: q, distanceKm: d, ratePerQtl, loadingPerQtl: l, unloadingPerQtl: u, marketFeePercent: m }) => {
          if (typeof q === 'number' && q > 0) setQuantityQtl(q);
          if (typeof d === 'number' && d >= 0) setDistanceKm(d);
          if (typeof ratePerQtl === 'number' && ratePerQtl >= 0) {
            setTransportMode('per_qtl');
            setTransportRatePerQtl(Math.min(500, ratePerQtl));
          }
          if (typeof l === 'number' && l >= 0) setLoadingPerQtl(l);
          if (typeof u === 'number' && u >= 0) setUnloadingPerQtl(u);
          if (typeof m === 'number' && m >= 0) setMarketFeePercent(Math.min(25, m));
          return {
            quantityQtl: typeof q === 'number' && q > 0 ? q : quantityQtl,
            distanceKm: typeof d === 'number' && d >= 0 ? d : distanceKm,
            transportRatePerQtl: typeof ratePerQtl === 'number' ? ratePerQtl : transportRatePerQtl,
          };
        },
      },
      {
        name: 'get_comparison_analytics',
        description: 'Return current comparison records, omitted mandis, spread, and configurable net selling return.',
        inputSchema: { type: 'object', properties: {} },
        annotations: { readOnlyHint: true },
        execute: () => ({
          selectedCommodity,
          selectedMandis,
          analytics,
          transportCalc,
          omittedMandis: comparison?.omittedMandis || [],
          records: comparison?.records || [],
        }),
      },
    ],
  });

  const summaryText = useMemo(() => {
    if (!comparison) return '';
    if (language === 'hi' && comparison.summaryHi) return comparison.summaryHi;
    if (language === 'pa' && comparison.summaryPa) return comparison.summaryPa;
    return comparison.summaryEn;
  }, [comparison, language]);

  const ui = useMemo(() => {
    if (language === 'hi') {
      return {
        pickVariety: 'किस्म (Variety) चुनें',
        allVarietiesAuto: 'स्वतः समान किस्म मिलाएं',
        pickMandis: '2. तुलना हेतु मंडियाँ चुनें',
        chooseLimit: '2 से 6 मंडियाँ चुनें',
        selectedLabel: 'चयनित मंडियाँ:',
        searchPlaceholder: 'नाम, जिले या राज्य से मंडी खोजें...',
        clearAll: 'साफ़ करें',
        comparingLabel: 'तुलना सारांश',
        mandisSuffix: 'मंडियाँ',
        gainUnit: 'लाभ / क्विंटल',
        diffBadge: 'अंतर',
        advisoryTitle: 'बाज़ार तुलना सलाह',
        advisoryNote: 'केवल मॉडल भाव के आधार पर निर्णय न लें। नमी, गुणवत्ता ग्रेड, आढ़त शुल्क व दूरी का वास्तविक आकलन आवश्यक है।',
        tableHeaders: {
          mandi: 'मंडी बाजार',
          variety: 'किस्म',
          location: 'स्थान',
          min: 'न्यूनतम',
          modal: 'मॉडल भाव',
          max: 'अधिकतम',
          spread: 'सर्वोत्तम से अंतर',
          date: 'रिपोर्ट तिथि',
        },
        bestBadge: 'सर्वोत्तम',
        noCommonTitle: 'समान तिथि व किस्म का डेटा उपलब्ध नहीं',
        resetBtn: 'सक्रिय गेहूँ मंडियाँ दिखाएं',
        estDisclaimer: 'अनुमानित बिक्री रिटर्न — गारंटीड लाभ नहीं। नमी, ग्रेड और स्थानीय आढ़त से वास्तविक राशि भिन्न हो सकती है।',
        corridorTitle: 'एपीएमसी मूल्य प्रवाह कॉरिडोर',
        corridorSubtitle: 'चुनी मंडियों से सर्वोत्तम मॉडल भाव मंडी तक का सीधा अंतर',
        zoomSpread: 'अंतर ज़ूम (Zoomed)',
        zeroScale: '₹0 आधार',
        calcTitle: 'कॉन्फ़िगरेबल बिक्री रिटर्न कैलकुलेटर',
        calcBadge: 'अनुमानित शुद्ध रिटर्न • गारंटी नहीं',
        omittedTitle: 'तुलना से बाहर रखी गई मंडियाँ',
        activeForPrefix: 'सक्रिय मंडियाँ',
        showActivePrefix: 'केवल सक्रिय दिखाएं',
        outOfWord: 'में से',
        grossSpreadSub: (amount: string, qtl: number) => `${qtl.toLocaleString('en-IN')} क्विंटल पर कुल ₹${amount} सकल अंतर`,
        commonVarietyFallback: 'सामान्य',
        calc: {
          qtyLabel: 'उपज की मात्रा (क्विंटल)',
          priceLabel: 'अनुमानित बिक्री भाव (₹ / क्विंटल)',
          distLabel: 'परिवहन दूरी (किमी)',
          rateQtlLabel: 'परिवहन खर्च (₹ / क्विंटल)',
          rateKmLabel: 'परिवहन खर्च (₹ / किमी)',
          switchTo: (mode: string) => `${mode} में बदलें`,
          loadingUnloadingLabel: 'लदाई + उतराई (₹ / क्विंटल)',
          loadingAria: 'प्रति क्विंटल लदाई खर्च',
          unloadingAria: 'प्रति क्विंटल उतराई खर्च',
          feeLabel: 'मंडी शुल्क / आढ़त (%)',
          grossTitle: '1. सकल बिक्री राशि',
          expensesTitle: '2. अनुमानित कुल खर्च',
          netTitle: '3. अनुमानित शुद्ध बिक्री रिटर्न',
          freightWord: 'भाड़ा',
          handlingWord: 'मजदूरी',
          feeWord: 'शुल्क',
          effectiveWord: 'शुद्ध प्राप्ति',
          vsLowestWord: 'न्यूनतम मंडी से अंतर',
        },
      };
    }
    if (language === 'pa') {
      return {
        pickVariety: 'ਫ਼ਸਲ ਦੀ ਕਿਸਮ ਚੁਣੋ',
        allVarietiesAuto: 'ਆਪਣੇ-ਆਪ ਸਾਂਝੀ ਕਿਸਮ ਮਿਲਾਓ',
        pickMandis: '2. ਤੁਲਨਾ ਲਈ ਮੰਡੀਆਂ ਚੁਣੋ',
        chooseLimit: '2 ਤੋਂ 6 ਮੰਡੀਆਂ ਚੁਣੋ',
        selectedLabel: 'ਚੁਣੀਆਂ ਮੰਡੀਆਂ:',
        searchPlaceholder: 'ਨਾਂ, ਜ਼ਿਲ੍ਹੇ ਜਾਂ ਰਾਜ ਨਾਲ ਮੰਡੀ ਲੱਭੋ...',
        clearAll: 'ਸਾਫ਼ ਕਰੋ',
        comparingLabel: 'ਤੁਲਨਾ ਵੇਰਵਾ',
        mandisSuffix: 'ਮੰਡੀਆਂ',
        gainUnit: 'ਫ਼ਰਕ / ਕੁਇੰਟਲ',
        diffBadge: 'ਅੰਤਰ',
        advisoryTitle: 'ਮੰਡੀ ਤੁਲਨਾ ਸਲਾਹ',
        advisoryNote: 'ਸਿਰਫ਼ ਮਾਡਲ ਭਾਅ ਉੱਤੇ ਨਿਰਭਰ ਨਾ ਰਹੋ। ਨਮੀ, ਗੁਣਵੱਤਾ ਅਤੇ ਢੋਆ-ਢੁਆਈ ਖਰਚੇ ਦੀ ਜਾਂਚ ਜ਼ਰੂਰ ਕਰੋ।',
        tableHeaders: {
          mandi: 'ਮੰਡੀ',
          variety: 'ਕਿਸਮ',
          location: 'ਥਾਂ',
          min: 'ਘੱਟੋ-ਘੱਟ',
          modal: 'ਮਾਡਲ ਭਾਅ',
          max: 'ਵੱਧ ਤੋਂ ਵੱਧ',
          spread: 'ਸਿਖਰ ਤੋਂ ਫ਼ਰਕ',
          date: 'ਮਿਤੀ',
        },
        bestBadge: 'ਸਭ ਤੋਂ ਵੱਧ',
        noCommonTitle: 'ਸਾਂਝੀ ਮਿਤੀ ਤੇ ਕਿਸਮ ਦਾ ਡਾਟਾ ਉਪਲਬਧ ਨਹੀਂ',
        resetBtn: 'ਕਣਕ ਦੀਆਂ ਮੁੱਖ ਮੰਡੀਆਂ ਚੁਣੋ',
        estDisclaimer: 'ਅਨੁਮਾਨਿਤ ਵਿਕਰੀ ਰਿਟਰਨ — ਪੱਕਾ ਮੁਨਾਫ਼ਾ ਨਹੀਂ। ਅਸਲ ਰਕਮ ਨਮੀ, ਗੁਣਵੱਤਾ ਅਤੇ ਮੰਡੀ ਕਟੌਤੀਆਂ ਤੇ ਨਿਰਭਰ ਕਰਦੀ ਹੈ।',
        corridorTitle: 'ਏ.ਪੀ.ਐਮ.ਸੀ. ਕੀਮਤ ਫ਼ਰਕ ਕੋਰੀਡੋਰ',
        corridorSubtitle: 'ਚੁਣੀਆਂ ਮੰਡੀਆਂ ਤੋਂ ਸਿਖਰਲੇ ਮਾਡਲ ਭਾਅ ਤੱਕ ਸਿੱਧਾ ਫ਼ਰਕ',
        zoomSpread: 'ਫ਼ਰਕ ਜ਼ੂਮ',
        zeroScale: '₹0 ਅਧਾਰ',
        calcTitle: 'ਵਿਕਰੀ ਰਿਟਰਨ ਕੈਲਕੁਲੇਟਰ (ਆਪਣੀ ਮਾਤਰਾ ਤੇ ਖਰਚ ਦਰਜ ਕਰੋ)',
        calcBadge: 'ਅਨੁਮਾਨਿਤ ਸ਼ੁੱਧ ਰਿਟਰਨ • ਗਾਰੰਟੀ ਨਹੀਂ',
        omittedTitle: 'ਤੁਲਨਾ ਵਿੱਚੋਂ ਛੱਡੀਆਂ ਮੰਡੀਆਂ',
        activeForPrefix: 'ਸਰਗਰਮ ਮੰਡੀਆਂ',
        showActivePrefix: 'ਸਿਰਫ਼ ਸਰਗਰਮ ਵੇਖੋ',
        outOfWord: 'ਵਿੱਚੋਂ',
        grossSpreadSub: (amount: string, qtl: number) => `${qtl.toLocaleString('en-IN')} ਕੁਇੰਟਲ ਉੱਤੇ ਕੁੱਲ ₹${amount} ਫ਼ਰਕ`,
        commonVarietyFallback: 'ਆਮ',
        calc: {
          qtyLabel: 'ਫ਼ਸਲ ਦੀ ਮਾਤਰਾ (ਕੁਇੰਟਲ)',
          priceLabel: 'ਅਨੁਮਾਨਿਤ ਵਿਕਰੀ ਭਾਅ (₹ / ਕੁਇੰਟਲ)',
          distLabel: 'ਦੂਰੀ (ਕਿ.ਮੀ.)',
          rateQtlLabel: 'ਕਿਰਾਇਆ (₹ / ਕੁਇੰਟਲ)',
          rateKmLabel: 'ਕਿਰਾਇਆ (₹ / ਕਿ.ਮੀ.)',
          switchTo: (mode: string) => `${mode} ਵਿੱਚ ਬਦਲੋ`,
          loadingUnloadingLabel: 'ਲਦਾਈ + ਉਤਰਾਈ (₹ / ਕੁਇੰਟਲ)',
          loadingAria: 'ਲਦਾਈ ਖਰਚ ਪ੍ਰਤੀ ਕੁਇੰਟਲ',
          unloadingAria: 'ਉਤਰਾਈ ਖਰਚ ਪ੍ਰਤੀ ਕੁਇੰਟਲ',
          feeLabel: 'ਮੰਡੀ ਫੀਸ / ਆੜ੍ਹਤ (%)',
          grossTitle: '1. ਕੁੱਲ ਵਿਕਰੀ ਰਕਮ',
          expensesTitle: '2. ਅਨੁਮਾਨਿਤ ਕੁੱਲ ਖਰਚਾ',
          netTitle: '3. ਅਨੁਮਾਨਿਤ ਸ਼ੁੱਧ ਵਿਕਰੀ ਰਿਟਰਨ',
          freightWord: 'ਕਿਰਾਇਆ',
          handlingWord: 'ਮਜ਼ਦੂਰੀ',
          feeWord: 'ਫੀਸ',
          effectiveWord: 'ਸ਼ੁੱਧ ਰੇਟ',
          vsLowestWord: 'ਸਭ ਤੋਂ ਘੱਟ ਮੰਡੀ ਨਾਲੋਂ ਫ਼ਰਕ',
        },
      };
    }
    return {
      pickVariety: 'Crop Variety Filter',
      allVarietiesAuto: 'Auto-match shared variety',
      pickMandis: '2. Select Mandis',
      chooseLimit: 'Select 2 to 6 markets',
      selectedLabel: 'Selected:',
      searchPlaceholder: 'Search mandi by name, district, or state...',
      clearAll: 'Reset selection',
      comparingLabel: 'Markets Aligned',
      mandisSuffix: 'Mandis',
      gainUnit: 'Spread / Qtl',
      diffBadge: 'Spread',
      advisoryTitle: 'Market Intelligence Advisory',
      advisoryNote:
        'Never base sale decisions on modal rate alone. Realization depends on produce moisture, grading, commission fees, and exact freight distance.',
      tableHeaders: {
        mandi: 'Mandi Market',
        variety: 'Variety',
        location: 'State & District',
        min: 'Min Rate',
        modal: 'Modal Rate',
        max: 'Max Rate',
        spread: 'vs Best',
        date: 'Filing Date',
      },
      bestBadge: 'Best Rate',
      noCommonTitle: 'No Common-Date & Variety Data Available',
      resetBtn: 'Load Active Wheat Mandis',
      estDisclaimer:
        'Estimated selling return only. Actual realization varies with moisture, grading, weighment, and local charges; not a guaranteed profit.',
      corridorTitle: 'APMC Price Spread Corridor',
      corridorSubtitle: 'Interactive rate flow from participating markets to highest-realization hub',
      zoomSpread: 'Spread Focus',
      zeroScale: 'Full ₹0 Scale',
      calcTitle: 'Configurable Selling Return Calculator',
      calcBadge: 'Estimated Net Return • Non-Guaranteed',
      omittedTitle: 'Omitted Mandis (Incompatible or Unavailable)',
      activeForPrefix: 'Active for',
      showActivePrefix: 'Show Active Only',
      outOfWord: 'of',
      grossSpreadSub: (amount: string, qtl: number) => `₹${amount} gross spread across ${qtl.toLocaleString('en-IN')} Qtl`,
      commonVarietyFallback: 'Common',
      calc: {
        qtyLabel: 'Produce Quantity (Qtl)',
        priceLabel: 'Est. Selling Price (₹ / Qtl)',
        distLabel: 'Transport Distance (km)',
        rateQtlLabel: 'Transport Cost (₹ / Qtl)',
        rateKmLabel: 'Transport Cost (₹ / km)',
        switchTo: (mode: string) => `Switch to ${mode}`,
        loadingUnloadingLabel: 'Loading + Unloading (₹ / Qtl)',
        loadingAria: 'Loading charge per quintal',
        unloadingAria: 'Unloading charge per quintal',
        feeLabel: 'Market Charges / Fee (%)',
        grossTitle: '1. Gross Selling Amount',
        expensesTitle: '2. Estimated Total Expenses',
        netTitle: '3. Estimated Net Selling Return',
        freightWord: 'Freight',
        handlingWord: 'Handling',
        feeWord: 'Fee',
        effectiveWord: 'Effective',
        vsLowestWord: 'vs lowest mandi gross',
      },
    };
  }, [language]);

  const isDark = theme === 'dark';
  const axisTickColor = isDark ? '#9eb5a8' : '#445a4f';
  const gridStrokeColor = isDark ? 'rgba(52, 211, 153, 0.12)' : 'rgba(11, 79, 55, 0.08)';

  return (
    <div className="space-y-6">
      {/* Header */}
      <section>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink tracking-tight">
          {t('compareTitle')}
        </h1>
        <p className="text-xs sm:text-sm text-ink-muted mt-1 max-w-2xl leading-relaxed">
          {t('compareSubtitle')}
        </p>
      </section>

      {/* Commodity, Variety & Mandi Controls */}
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-card space-y-5">
        {/* Step 1: Commodity + Optional Variety (Balanced single row + quick-pick strip) */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="compare-commodity-select" className="block text-xs font-semibold text-ink-muted">
                1. {t('pickCommodityToCompare')} ({commodities.length})
              </label>
              <select
                id="compare-commodity-select"
                data-testid="compare-commodity-select"
                value={selectedCommodity}
                onChange={(e) => {
                  setSelectedCommodity(e.target.value);
                  setSelectedVariety('');
                }}
                className="w-full min-h-[44px] bg-surface-subtle border border-line rounded-xl px-3 py-2 text-xs font-semibold text-ink focus:outline-none focus:border-canopy-bright"
              >
                {commodities.map((c) => (
                  <option key={c.code} value={c.code}>
                    {getCommodityName(c.code, c.nameHi || c.nameEn)} ({c.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="compare-variety-select" className="block text-xs font-semibold text-ink-muted">
                {ui.pickVariety}
              </label>
              <select
                id="compare-variety-select"
                data-testid="compare-variety-select"
                value={selectedVariety}
                onChange={(e) => setSelectedVariety(e.target.value)}
                className="w-full min-h-[44px] bg-surface-subtle border border-line rounded-xl px-3 py-2 text-xs text-ink focus:outline-none focus:border-canopy-bright"
              >
                <option value="">{ui.allVarietiesAuto}</option>
                {availableVarieties.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Compact popular crops quick-tabs with ScrollableChipRow */}
          <ScrollableChipRow
            ariaLabel={t('pickCommodityToCompare')}
            prevAriaLabel={language === 'hi' ? 'पिछली फसलें देखें' : language === 'pa' ? 'ਪਿਛਲੀਆਂ ਫ਼ਸਲਾਂ ਵੇਖੋ' : 'Previous crops'}
            nextAriaLabel={language === 'hi' ? 'और फसलें देखें' : language === 'pa' ? 'ਹੋਰ ਫ਼ਸਲਾਂ ਵੇਖੋ' : 'More crops'}
          >
            {commodities
              .filter((c) => ['WHEAT', 'PADDY', 'MUSTARD', 'COTTON', 'CUMIN', 'ONION'].includes(c.code) || c.code === selectedCommodity)
              .map((c) => {
                const active = selectedCommodity === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      setSelectedCommodity(c.code);
                      setSelectedVariety('');
                    }}
                    className={`min-h-[38px] inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'bg-canopy text-white border-canopy'
                        : 'bg-surface-subtle text-ink border-line hover:border-canopy/35'
                    }`}
                  >
                    <Grains weight="duotone" className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-saffron'}`} />
                    <span>{getCommodityName(c.code, (language === 'hi' ? c.nameHi : language === 'pa' ? c.namePa : c.nameEn) || c.nameEn)}</span>
                  </button>
                );
              })}
          </ScrollableChipRow>
        </div>

        {/* Step 2: Mandis Selection */}
        <div className="pt-4 border-t border-line space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-semibold text-ink-muted">
              {ui.pickMandis} ({selectedMandis.length})
            </span>
            <div className="flex items-center gap-2">
              {activeRateByMandi.size > 0 && (
                <button
                  type="button"
                  data-testid="compare-active-only-toggle"
                  onClick={() => setShowActiveOnly((v) => !v)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    showActiveOnly
                      ? 'bg-canopy text-white border-canopy'
                      : 'bg-surface-subtle text-ink-muted border-line hover:text-ink'
                  }`}
                >
                  {showActiveOnly
                    ? `${ui.activeForPrefix}: ${getCommodityName(selectedCommodity, selectedCommodity)} (${activeRateByMandi.size.toLocaleString('en-IN')})`
                    : `${ui.showActivePrefix} (${activeRateByMandi.size.toLocaleString('en-IN')} ${ui.outOfWord} ${mandis.length.toLocaleString('en-IN')})`}
                </button>
              )}
              <span className="text-xs font-mono text-ink-muted">{ui.chooseLimit}</span>
            </div>
          </div>

          {selectedMandis.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 p-2.5 bg-surface-subtle rounded-xl border border-line">
              <span className="text-xs font-semibold text-ink-muted mr-1">{ui.selectedLabel}</span>
              {selectedMandis.map((code) => {
                const m = mandis.find((x) => x.code === code);
                const mName = m ? getMandiName(m.code, m.nameHi || m.nameEn) : code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => toggleMandiSelection(code)}
                    className="inline-flex items-center space-x-1 text-xs font-medium bg-surface px-2.5 py-1 rounded-full border border-line hover:border-red-400 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <span>{mName}</span>
                    {selectedMandis.length > 1 && <X weight="bold" className="w-3 h-3" />}
                  </button>
                );
              })}
              {selectedMandis.length > 2 && (
                <button
                  type="button"
                  onClick={() => setSelectedMandis(selectedMandis.slice(0, 2))}
                  className="text-xs text-ink-muted hover:text-ink underline ml-auto cursor-pointer px-1"
                >
                  {ui.clearAll}
                </button>
              )}
            </div>
          )}

          <div data-testid="compare-mandi-search">
            <TextInput
              label={ui.searchPlaceholder}
              isLabelHidden
              placeholder={ui.searchPlaceholder}
              value={mandiSearchQuery}
              onChange={setMandiSearchQuery}
              startIcon={<MagnifyingGlass weight="bold" className="w-4 h-4" />}
              hasClear
              size="md"
              width="100%"
            />
          </div>

          <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 max-h-56 overflow-y-auto pr-1">
            {filteredMandis.map((m) => {
              const isSelected = selectedMandis.includes(m.code);
              const liveRate = activeRateByMandi.get(m.code);
              return (
                <button
                  key={m.code}
                  type="button"
                  data-testid={`compare-mandi-option-${m.code}`}
                  aria-pressed={isSelected}
                  onClick={() => toggleMandiSelection(m.code)}
                  className={`flex items-center justify-between p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-canopy-soft border-canopy text-canopy dark:text-canopy-bright font-semibold'
                      : liveRate
                      ? 'bg-surface border-canopy/25 text-ink hover:bg-surface-subtle'
                      : 'bg-surface border-line text-ink-muted hover:bg-surface-subtle'
                  }`}
                >
                  <div className="truncate mr-2">
                    <div className="text-xs truncate font-medium text-ink">
                      {getMandiName(m.code, m.nameHi || m.nameEn)}
                    </div>
                    <div className="text-xs text-ink-muted truncate flex items-center gap-1.5">
                      <span className="truncate">{m.district}, {localizeStateName(m.state, language)}</span>
                    </div>
                    {liveRate !== undefined && (
                      <div className="text-xs font-mono font-bold text-canopy dark:text-canopy-bright tnum mt-0.5">
                        ₹{liveRate.toLocaleString('en-IN')}
                      </div>
                    )}
                  </div>
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
                      isSelected ? 'bg-canopy text-white border-canopy' : 'border-line-strong bg-surface'
                    }`}
                  >
                    {isSelected && <Check weight="bold" className="w-2.5 h-2.5" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {selectedMandis.length < 2 && (
        <Banner status="warning" collapsible={false} title={t('selectTwoMandisNotice')} />
      )}

      {loadingComparison && <LoadingSpinner />}

      {errorComparison && (
        <ErrorMessage
          message={compError instanceof Error ? compError.message : t('error')}
          onRetry={() => refetchComparison()}
        />
      )}

      {/* Results & Visualizations */}
      {!loadingComparison && !errorComparison && analytics && analytics.count > 0 && (
        <div className="space-y-6">
          <GsapStaggerGrid depKey={`${selectedCommodity}-${selectedVariety}-${analytics.count}`} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricTile
              className="gs-stagger-item"
              label={t('bestRateBadge')}
              value={analytics.best.modalPrice}
              numericValue={analytics.best.modalPrice}
              prefix="₹"
              unit={t('perQuintal')}
              variant="emerald"
              badge={getMandiName(analytics.best.mandiCode, analytics.best.mandiNameHi || analytics.best.mandiNameEn)}
              icon={<Trophy weight="duotone" className="w-4 h-4" />}
            />

            <MetricTile
              className="gs-stagger-item"
              label={t('differenceSpread')}
              value={analytics.spread}
              numericValue={analytics.spread}
              prefix="₹"
              unit={ui.gainUnit}
              subtext={ui.grossSpreadSub(Math.round(analytics.spread * quantityQtl).toLocaleString('en-IN'), quantityQtl)}
              variant="saffron"
              badge={ui.diffBadge}
              icon={<ArrowsLeftRight weight="duotone" className="w-4 h-4" />}
            />

            <MetricTile
              className="gs-stagger-item"
              label={ui.comparingLabel}
              value={`${analytics.count}/${selectedMandis.length} ${ui.mandisSuffix}`}
              unit={comparison?.commonVariety ? `${ui.tableHeaders.variety}: ${comparison.commonVariety}` : ''}
              badge={comparison?.commonDate ? formatFarmerRelativeDate(comparison.commonDate, language) : t('verifiedRecords')}
              icon={<Scales weight="duotone" className="w-4 h-4" />}
            />
          </GsapStaggerGrid>

          {/* Omitted Mandis Transparency Notice */}
          {comparison?.omittedMandis && comparison.omittedMandis.length > 0 && (
            <section
              data-testid="compare-omitted-mandis"
              className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2"
            >
              <div className="text-xs font-semibold text-ink">{ui.omittedTitle}</div>
              <ul className="space-y-1 text-xs text-ink-muted">
                {comparison.omittedMandis.map((om) => (
                  <li key={om.mandiCode} className="flex flex-wrap items-baseline gap-1.5">
                    <span className="font-semibold text-ink">{om.mandiName}</span>
                    <span className="font-mono text-xs">({om.mandiCode})</span>
                    <span>— {om.reason}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {summaryText && (
            <Banner status="success" collapsible={false} title={ui.advisoryTitle} description={summaryText} />
          )}

          {comparison?.records.some(
            (row) => row.provenanceType === 'DEMO_REFERENCE' || row.provenanceType === 'HISTORICAL_VERIFIED'
          ) && (
            <p className="text-xs text-ink-muted rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
              {t('baselinePriceNotice')}
            </p>
          )}

          {/* ThreeUI-Inspired APMC Price Corridor Spread Topology */}
          {comparison?.records && (
            <MandiCorridorViz
              records={comparison.records}
              bestRecord={analytics.best}
              commodityLabel={
                selectedVariety || comparison.commonVariety || selectedCommodity
              }
              getMandiLabel={(r) => getMandiName(r.mandiCode, r.mandiNameHi || r.mandiNameEn)}
              title={ui.corridorTitle}
              subtitle={ui.corridorSubtitle}
            />
          )}

          {/* Recharts Bar Comparison Chart with Zoomed Spread Mode */}
          {chartData.length >= 2 && (
            <section className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <div>
                  <h2 className="font-display text-sm sm:text-base font-bold text-ink">{t('priceTrendChart')}</h2>
                  <p className="text-xs text-ink-muted mt-0.5">{t('historicalNote')}</p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <SegmentedControl
                    value={zoomChartAxis ? 'zoom' : 'zero'}
                    onChange={(val) => setZoomChartAxis(val === 'zoom')}
                    label="Chart scale mode"
                    size="sm"
                  >
                    <SegmentedControlItem value="zoom" label={ui.zoomSpread} />
                    <SegmentedControlItem value="zero" label={ui.zeroScale} />
                  </SegmentedControl>
                  <span className="text-xs font-mono text-ink-muted">{formatPriceUnit('QUINTAL', language)}</span>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 16, right: 16, left: 4, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStrokeColor} vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: axisTickColor, fontSize: 11, fontWeight: 500 }}
                      axisLine={{ stroke: gridStrokeColor }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={chartYAxisDomain || [0, 'auto']}
                      tick={{ fill: axisTickColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `₹${v}`}
                    />
                    <Tooltip
                      cursor={{ fill: isDark ? 'rgba(52, 211, 153, 0.08)' : 'rgba(11, 79, 55, 0.05)' }}
                      contentStyle={{
                        backgroundColor: isDark ? '#0c1a13' : '#ffffff',
                        borderColor: isDark ? 'rgba(52,211,153,0.28)' : 'rgba(11,79,55,0.18)',
                        borderRadius: '14px',
                        color: isDark ? '#f0f5f2' : '#0d1f17',
                        fontSize: '12px',
                        boxShadow: '0 10px 28px -8px rgba(0,0,0,0.22)',
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '11px' }}
                      formatter={(value) => <span style={{ color: axisTickColor }}>{value}</span>}
                    />
                    <Bar dataKey="min" name={ui.tableHeaders.min} fill="#64748b" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="modal" name={ui.tableHeaders.modal} fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="max" name={ui.tableHeaders.max} fill="#d97706" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Astryx Parity Comparison Ledger Table */}
          <section className="rounded-2xl border border-line bg-surface overflow-hidden shadow-card">
            <CompareLedgerTable
              records={(comparison?.records ?? []) as CompareTableRow[]}
              bestRecordId={analytics.best.id}
              bestModalPrice={analytics.best.modalPrice}
              commonVariety={comparison?.commonVariety}
              ui={ui}
              getMandiName={getMandiName}
            />
          </section>
        </div>
      )}

      {/* Empty State */}
      {!loadingComparison &&
        !errorComparison &&
        selectedMandis.length >= 2 &&
        (!comparison || comparison.records.length === 0) && (
          <section className="rounded-2xl border border-line bg-surface p-6 shadow-subtle max-w-xl mx-auto">
            <EmptyState
              icon={<LottieBadge variant="empty" loop className="w-16 h-16" />}
              title={ui.noCommonTitle}
              description={summaryText}
              actions={
                <Button
                  label={ui.resetBtn}
                  variant="primary"
                  onClick={() => {
                    setSelectedCommodity('WHEAT');
                    setSelectedVariety('');
                    setSelectedMandis(['KHANNA_PB', 'SIRSA_HR', 'KARNAL_HR']);
                  }}
                />
              }
            />
          </section>
        )}

      {/* Configurable Selling Return Calculator (Always Available for Farmer Planning) */}
      <section
        data-testid="selling-return-calculator"
        className="rounded-2xl border border-line bg-surface p-5 shadow-subtle space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-line">
          <div className="flex items-center space-x-2">
            <Truck weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright shrink-0" />
            <h3 className="font-display font-bold text-sm sm:text-base text-ink">{ui.calcTitle}</h3>
          </div>
          <span className="text-xs font-mono text-ink-muted">{ui.calcBadge}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          <div>
            <label htmlFor="calc-qty-qtl" className="block font-semibold text-ink-muted mb-1">
              {ui.calc.qtyLabel}
            </label>
            <input
              id="calc-qty-qtl"
              data-testid="calc-quantity-input"
              type="number"
              min="0.5"
              max="2000"
              step="0.5"
              value={quantityQtl}
              onChange={(e) => {
                const v = Number(e.target.value);
                setQuantityQtl(Number.isFinite(v) && v > 0 ? v : 1);
              }}
              className="w-full min-h-[42px] bg-surface-subtle border border-line rounded-xl px-3 py-2 font-mono tnum text-sm text-ink focus:outline-none focus:border-canopy-bright"
            />
          </div>

          <div>
            <label htmlFor="calc-selling-price" className="block font-semibold text-ink-muted mb-1">
              {ui.calc.priceLabel}
            </label>
            <input
              id="calc-selling-price"
              data-testid="calc-selling-price-input"
              type="number"
              min="0"
              max="500000"
              value={effectiveSellingPrice}
              onChange={(e) => {
                const v = Number(e.target.value);
                setCustomSellingPrice(Number.isFinite(v) && v >= 0 ? v : 0);
              }}
              className="w-full min-h-[42px] bg-surface-subtle border border-line rounded-xl px-3 py-2 font-mono tnum text-sm text-ink focus:outline-none focus:border-canopy-bright"
            />
          </div>

          <div>
            <label htmlFor="calc-distance-km" className="block font-semibold text-ink-muted mb-1">
              {ui.calc.distLabel}
            </label>
            <input
              id="calc-distance-km"
              data-testid="calc-distance-input"
              type="number"
              min="0"
              max="3000"
              value={distanceKm}
              onChange={(e) => {
                const v = Number(e.target.value);
                setDistanceKm(Number.isFinite(v) && v >= 0 ? v : 0);
              }}
              className="w-full min-h-[42px] bg-surface-subtle border border-line rounded-xl px-3 py-2 font-mono tnum text-sm text-ink focus:outline-none focus:border-canopy-bright"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label htmlFor="calc-freight-rate" className="font-semibold text-ink-muted">
                {transportMode === 'per_qtl' ? ui.calc.rateQtlLabel : ui.calc.rateKmLabel}
              </label>
              <button
                type="button"
                onClick={() => setTransportMode((m) => (m === 'per_qtl' ? 'per_km' : 'per_qtl'))}
                className="text-xs font-semibold text-canopy dark:text-canopy-bright hover:underline cursor-pointer"
              >
                {ui.calc.switchTo(transportMode === 'per_qtl' ? '₹/km' : formatPriceUnit('QUINTAL', language))}
              </button>
            </div>
            <input
              id="calc-freight-rate"
              data-testid="compare-freight-input"
              type="number"
              min="0"
              max="1000"
              value={transportMode === 'per_qtl' ? transportRatePerQtl : transportRatePerKm}
              onChange={(e) => {
                const val = Math.max(0, Number(e.target.value) || 0);
                if (transportMode === 'per_qtl') setTransportRatePerQtl(val);
                else setTransportRatePerKm(val);
              }}
              className="w-full min-h-[42px] bg-surface-subtle border border-line rounded-xl px-3 py-2 font-mono tnum text-sm text-ink focus:outline-none focus:border-canopy-bright"
            />
          </div>

          <div>
            <label htmlFor="calc-loading" className="block font-semibold text-ink-muted mb-1">
              {ui.calc.loadingUnloadingLabel}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                id="calc-loading"
                type="number"
                min="0"
                max="200"
                aria-label={ui.calc.loadingAria}
                value={loadingPerQtl}
                onChange={(e) => setLoadingPerQtl(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[42px] bg-surface-subtle border border-line rounded-xl px-3 py-2 font-mono tnum text-sm text-ink focus:outline-none focus:border-canopy-bright"
              />
              <input
                type="number"
                min="0"
                max="200"
                aria-label={ui.calc.unloadingAria}
                value={unloadingPerQtl}
                onChange={(e) => setUnloadingPerQtl(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[42px] bg-surface-subtle border border-line rounded-xl px-3 py-2 font-mono tnum text-sm text-ink focus:outline-none focus:border-canopy-bright"
              />
            </div>
          </div>

          <div>
            <label htmlFor="calc-market-fee" className="block font-semibold text-ink-muted mb-1">
              {ui.calc.feeLabel}
            </label>
            <input
              id="calc-market-fee"
              type="number"
              min="0"
              max="25"
              step="0.5"
              value={marketFeePercent}
              onChange={(e) => setMarketFeePercent(Math.max(0, Math.min(25, Number(e.target.value) || 0)))}
              className="w-full min-h-[42px] bg-surface-subtle border border-line rounded-xl px-3 py-2 font-mono tnum text-sm text-ink focus:outline-none focus:border-canopy-bright"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-0 md:divide-x divide-y md:divide-y-0 divide-line text-xs pt-2 border-t border-line">
          <div className="pb-3 md:pb-0 md:pr-5 space-y-1">
            <span className="text-xs font-medium text-ink-muted block">{ui.calc.grossTitle}</span>
            <div className="text-xl font-bold text-ink font-mono tnum">
              ₹{transportCalc.grossSellingAmount.toLocaleString('en-IN')}
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              {quantityQtl.toLocaleString('en-IN')} {formatPriceUnit('QUINTAL', language, false)} × ₹{transportCalc.estimatedSellingPricePerQtl.toLocaleString('en-IN')}/{formatPriceUnit('QUINTAL', language, false)}
            </p>
          </div>

          <div className="py-3 md:py-0 md:px-5 space-y-1">
            <span className="text-xs font-medium text-ink-muted block">{ui.calc.expensesTitle}</span>
            <div className="text-xl font-bold text-ink font-mono tnum">
              ₹{transportCalc.totalEstimatedExpenses.toLocaleString('en-IN')}
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              {ui.calc.freightWord} ₹{transportCalc.freightExpense.toLocaleString('en-IN')} · {ui.calc.handlingWord} ₹{transportCalc.handlingExpense.toLocaleString('en-IN')} · {ui.calc.feeWord} ₹{transportCalc.marketChargesExpense.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="pt-3 md:pt-0 md:pl-5 space-y-1">
            <span className="text-xs font-medium text-ink-muted block">{ui.calc.netTitle}</span>
            <div className="text-xl font-bold font-mono tnum text-canopy dark:text-canopy-bright">
              ₹{transportCalc.estimatedNetSellingReturn.toLocaleString('en-IN')}
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              {ui.calc.effectiveWord} ₹{transportCalc.effectiveNetPerQtl.toLocaleString('en-IN')}/{formatPriceUnit('QUINTAL', language, false)}
              {transportCalc.estimatedNetDifferenceVsComparison !== null
                ? ` · ${ui.calc.vsLowestWord}: ${transportCalc.estimatedNetDifferenceVsComparison >= 0 ? '+' : ''}₹${transportCalc.estimatedNetDifferenceVsComparison.toLocaleString('en-IN')}`
                : ''}
            </p>
            <p className="text-xs text-ink-muted leading-relaxed">{ui.estDisclaimer}</p>
          </div>
        </div>

        <Banner status="info" collapsible={false} title={ui.advisoryNote} />
      </section>
    </div>
  );
};

interface CompareLedgerTableProps {
  records: CompareTableRow[];
  bestRecordId: number;
  bestModalPrice: number;
  commonVariety?: string | null;
  ui: {
    bestBadge: string;
    commonVarietyFallback: string;
    tableHeaders: {
      mandi: string;
      variety: string;
      location: string;
      min: string;
      modal: string;
      max: string;
      spread: string;
      date: string;
    };
  };
  getMandiName: (code: string, fallback: string) => string;
}

const CompareLedgerTable: React.FC<CompareLedgerTableProps> = ({
  records,
  bestRecordId,
  bestModalPrice,
  commonVariety,
  ui,
  getMandiName,
}) => {
  const { language, t } = useLanguage();
  const columns: TableColumn<CompareTableRow>[] = useMemo(
    () => [
      {
        key: 'mandi',
        header: ui.tableHeaders.mandi,
        width: proportional(1.4, { minWidth: 150 }),
        renderCell: (r) => {
          const isBest = bestRecordId === r.id;
          return (
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-ink">
                  {getMandiName(r.mandiCode, r.mandiNameHi || r.mandiNameEn)}
                </span>
                {isBest && <Badge variant="success" label={ui.bestBadge} />}
              </div>
              <div>{renderProvenanceBadge(r.provenanceType, r.verified, t)}</div>
            </div>
          );
        },
      },
      {
        key: 'variety',
        header: ui.tableHeaders.variety,
        width: proportional(1, { minWidth: 100 }),
        renderCell: (r) => (
          <span className="text-ink-muted">{r.variety || commonVariety || ui.commonVarietyFallback}</span>
        ),
      },
      {
        key: 'location',
        header: ui.tableHeaders.location,
        width: proportional(1.2, { minWidth: 120 }),
        renderCell: (r) => (
          <span className="text-ink-muted">
            {r.district}, {localizeStateName(r.state, language)}
          </span>
        ),
      },
      {
        key: 'minPrice',
        header: ui.tableHeaders.min,
        align: 'end',
        width: proportional(0.8, { minWidth: 85 }),
        renderCell: (r) => (
          <span className="font-mono tnum text-ink-muted">₹{r.minPrice.toLocaleString('en-IN')}</span>
        ),
      },
      {
        key: 'modalPrice',
        header: ui.tableHeaders.modal,
        align: 'end',
        width: proportional(0.9, { minWidth: 95 }),
        renderCell: (r) => (
          <span className="font-mono tnum font-bold text-canopy dark:text-canopy-bright text-sm">
            ₹{r.modalPrice.toLocaleString('en-IN')}
          </span>
        ),
      },
      {
        key: 'maxPrice',
        header: ui.tableHeaders.max,
        align: 'end',
        width: proportional(0.8, { minWidth: 85 }),
        renderCell: (r) => (
          <span className="font-mono tnum text-ink-muted">₹{r.maxPrice.toLocaleString('en-IN')}</span>
        ),
      },
      {
        key: 'spread',
        header: ui.tableHeaders.spread,
        align: 'end',
        width: proportional(0.95, { minWidth: 100 }),
        renderCell: (r) => {
          const isBest = bestRecordId === r.id;
          const diff = bestModalPrice - r.modalPrice;
          return isBest ? (
            <span className="font-mono tnum text-canopy dark:text-canopy-bright font-bold">₹0</span>
          ) : (
            <span className="font-mono tnum text-danger font-semibold">
              -₹{diff.toLocaleString('en-IN')}
            </span>
          );
        },
      },
      {
        key: 'priceDate',
        header: ui.tableHeaders.date,
        align: 'center',
        width: proportional(0.95, { minWidth: 100 }),
        renderCell: (r) => (
          <span className="text-xs text-ink-muted whitespace-nowrap">
            {formatFarmerRelativeDate(r.priceDate, language)}
          </span>
        ),
      },
    ],
    [bestRecordId, bestModalPrice, commonVariety, ui, getMandiName, language, t]
  );

  return (
    <Table<CompareTableRow>
      data={records}
      columns={columns}
      idKey="id"
      density="balanced"
      dividers="rows"
      hasHover
    />
  );
};
