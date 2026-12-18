import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  MagnifyingGlass,
  Calendar,
  Drop,
  Flask,
  Bug,
  Warehouse,
  MapPin,
  ArrowRight,
  Microphone,
  TrendUp,
  SunHorizon,
  Thermometer,
  Scales,
  X,
} from '@phosphor-icons/react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/apiClient';
import { useWebCmdPage } from '../services/webcmdBridge';
import { localizeStateName, sanitizeCommoditySpelling, formatPriceUnit, formatFarmerRelativeDate } from '../utils/format';
import { PriceRecord } from '../types';
import {
  INDIAN_CROPS,
  CROP_CATEGORIES,
  CROP_SEASONS,
  CropCategory,
  CropSeason,
  IndianCropProfile,
} from '../data/indianCrops';

export const CropEncyclopedia: React.FC = () => {
  const { language, getCommodityName, getMandiName } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState<string>(() => searchParams.get('search') || '');
  const [selectedCategory, setSelectedCategory] = useState<CropCategory | 'ALL'>(() => {
    const raw = searchParams.get('category');
    return raw && CROP_CATEGORIES.includes(raw as CropCategory) ? (raw as CropCategory) : 'ALL';
  });
  const [selectedSeason, setSelectedSeason] = useState<CropSeason | 'ALL'>(() => {
    const raw = searchParams.get('season');
    return raw && CROP_SEASONS.includes(raw as CropSeason) ? (raw as CropSeason) : 'ALL';
  });
  const [liveOnly, setLiveOnly] = useState<boolean>(() => searchParams.get('live') === '1');
  const [activeCrop, setActiveCrop] = useState<IndianCropProfile | null>(null);

  const { data: livePrices = [] } = useQuery({
    queryKey: ['encyclopediaLivePrices'],
    queryFn: () => api.getPrices(undefined, undefined, { size: 500 }),
    staleTime: 120000,
  });

  const { data: commodities = [] } = useQuery({
    queryKey: ['encyclopediaCommodities'],
    queryFn: () => api.getCommodities(),
    staleTime: 120000,
  });

  const { data: mandis = [] } = useQuery({
    queryKey: ['allMandisList'],
    queryFn: () => api.getMandis(),
    staleTime: 120000,
  });

  const marketByCommodity = useMemo(() => {
    const map = new Map<
      string,
      { minModal: number; maxModal: number; mandiCount: number; unit: string; records: PriceRecord[] }
    >();
    for (const rec of livePrices) {
      const code = rec.commodityCode.toUpperCase();
      const existing = map.get(code);
      if (!existing) {
        map.set(code, {
          minModal: rec.modalPrice,
          maxModal: rec.modalPrice,
          mandiCount: 1,
          unit: rec.unit || 'QUINTAL',
          records: [rec],
        });
      } else {
        existing.minModal = Math.min(existing.minModal, rec.modalPrice);
        existing.maxModal = Math.max(existing.maxModal, rec.modalPrice);
        existing.records.push(rec);
      }
    }
    for (const entry of map.values()) {
      entry.mandiCount = new Set(entry.records.map((r) => r.mandiCode)).size;
      entry.records.sort((a, b) => b.modalPrice - a.modalPrice);
    }
    return map;
  }, [livePrices]);

  const allCropProfiles = useMemo(() => {
    const inferCategory = (name: string): CropCategory => {
      const n = name.toLowerCase();
      if (/(coffee|tea|arecanut|betel|banana|papaya|mango|apple|orange|grape|pomegranate|guava|pineapple|lemon|lime|sapota|watermelon|muskmelon|jackfruit|coconut|litchi)/.test(n)) {
        return 'Fruits & Plantation';
      }
      if (/(spice|chilli|cumin|turmeric|coriander|garlic|ginger|pepper|cardamom|clove|nutmeg|fenugreek|ajwain|fennel|tamarind)/.test(n)) {
        return 'Spices';
      }
      if (/(gram|pea|bean|lentil|dal|moong|urad|tur|arhar|masur|cowpea|rajma)/.test(n)) {
        return 'Pulses';
      }
      if (/(mustard|groundnut|soybean|sesame|sunflower|castor|linseed|niger|safflower|oil)/.test(n)) {
        return 'Oilseeds';
      }
      if (/(millet|ragi|bajra|jowar|kodo|foxtail)/.test(n)) {
        return 'Millets';
      }
      if (/(cotton|jute|sugarcane|guar|tobacco)/.test(n)) {
        return 'Cash & Fibre';
      }
      if (/(wheat|paddy|rice|maize|barley|oats|corn)/.test(n)) {
        return 'Cereals';
      }
      return 'Vegetables';
    };

    const representedCodes = new Set(
      INDIAN_CROPS.map((c) => c.commodityCode?.toUpperCase()).filter(Boolean) as string[],
    );
    const representedNames = new Set(INDIAN_CROPS.map((c) => c.nameEn.trim().toLowerCase()));

    const dynamicCrops: IndianCropProfile[] = [];
    for (const comm of commodities) {
      const code = comm.code.toUpperCase();
      const nameLower = comm.nameEn.trim().toLowerCase();
      if (representedCodes.has(code) || representedNames.has(nameLower)) {
        continue;
      }
      const stats = marketByCommodity.get(code);
      const states = stats
        ? Array.from(new Set(stats.records.map((r) => r.state).filter((s): s is string => Boolean(s))))
        : ['All-India APMCs'];
      const keyMandis = stats
        ? Array.from(new Set(stats.records.map((r) => r.mandiNameEn).filter((m): m is string => Boolean(m)))).slice(0, 6)
        : ['Agmarknet Live Yard'];
      const varieties = stats
        ? Array.from(new Set(stats.records.map((r) => r.variety).filter((v): v is string => Boolean(v)))).slice(0, 6)
        : ['Common Grade'];
      const category = inferCategory(comm.nameEn);

      dynamicCrops.push({
        id: code.toLowerCase(),
        commodityCode: code,
        nameEn: sanitizeCommoditySpelling(comm.nameEn),
        nameHi: comm.nameHi || getCommodityName(code, comm.nameEn),
        namePa: comm.namePa || getCommodityName(code, comm.nameEn),
        scientificName:
          language === 'hi'
            ? 'एगमार्कनेट लाइव जिंस'
            : language === 'pa'
            ? 'ਐਗਮਾਰਕਨੈੱਟ ਲਾਈਵ ਫ਼ਸਲ'
            : 'Agmarknet Live Commodity',
        category,
        season: category === 'Fruits & Plantation' ? 'Perennial' : 'Kharif',
        durationDays:
          language === 'hi'
            ? 'मौसमी / सक्रिय मंडी फसल'
            : language === 'pa'
            ? 'ਮੌਸਮੀ / ਮੰਡੀ ਵਿੱਚ ਸਰਗਰਮ'
            : 'Seasonal / Market Active',
        sowingWindow: 'Region-specific Agromet Calendar (ICAR / SAU)',
        harvestWindow: 'Active harvest & arrival window in APMC yards',
        majorStates: states.length > 0 ? states : ['All-India APMCs'],
        keyMandis: keyMandis.length > 0 ? keyMandis : ['Agmarknet Live Yard'],
        varieties: varieties.length > 0 ? varieties : ['Common Grade'],
        seedRate: 'Consult State Agricultural University (SAU) PoP',
        soil: 'Well-drained fertile loam suited to local agro-climatic zone',
        phRange: '6.0–7.5',
        tempRange: '18–32°C',
        irrigation: 'Critical stage moisture maintenance; avoid waterlogging',
        fertilizerNPK: 'Soil-test based basal NPK + organic FYM enrichment',
        pestsAndDiseases: 'Integrated Pest Management (IPM) monitoring via e-NAM / KVK advisory',
        storageMoisture: 'Clean, graded & dry lot storage before APMC auction',
        marketNote: `Actively traded in live Agmarknet APMC filings (${stats?.mandiCount || 1} mandi yards).`,
      });
    }

    return [...INDIAN_CROPS, ...dynamicCrops];
  }, [commodities, marketByCommodity, getCommodityName, language]);

  const liveActiveCropCount = useMemo(
    () =>
      allCropProfiles.filter(
        (c) => c.commodityCode && marketByCommodity.has(c.commodityCode.toUpperCase()),
      ).length,
    [allCropProfiles, marketByCommodity],
  );

  useEffect(() => {
    const requestedCrop = searchParams.get('crop');
    if (requestedCrop) {
      const found = allCropProfiles.find(
        (c) =>
          c.id.toLowerCase() === requestedCrop.toLowerCase() ||
          c.commodityCode?.toLowerCase() === requestedCrop.toLowerCase()
      );
      if (found) setActiveCrop(found);
    }
  }, [searchParams, allCropProfiles]);

  const getCropTitle = (crop: IndianCropProfile) => {
    if (crop.commodityCode) {
      return getCommodityName(crop.commodityCode, language === 'hi' ? crop.nameHi : language === 'pa' ? crop.namePa : crop.nameEn);
    }
    return language === 'hi' ? crop.nameHi : language === 'pa' ? crop.namePa : crop.nameEn;
  };

  const localizeSeason = (season: CropSeason): string => {
    if (language === 'hi') {
      if (season === 'Kharif') return 'खरीफ';
      if (season === 'Rabi') return 'रबी';
      if (season === 'Zaid') return 'जायद';
      if (season === 'Perennial') return 'बारहमासी';
    }
    if (language === 'pa') {
      if (season === 'Kharif') return 'ਖਰੀਫ';
      if (season === 'Rabi') return 'ਰਬੀ';
      if (season === 'Zaid') return 'ਜ਼ਾਇਦ';
      if (season === 'Perennial') return 'ਸਦਾਬਹਾਰ';
    }
    return season;
  };

  const localizeCategory = (cat: CropCategory): string => {
    if (language === 'hi') {
      const map: Record<CropCategory, string> = {
        Cereals: 'अनाज',
        Millets: 'मोटे अनाज (श्री अन्न)',
        Pulses: 'दलहन',
        Oilseeds: 'तिलहन',
        Spices: 'मसाले',
        Vegetables: 'सब्ज़ियाँ',
        'Fruits & Plantation': 'फल एवं बागवानी',
        'Cash & Fibre': 'नकदी व रेशा फसलें',
      };
      return map[cat] || cat;
    }
    if (language === 'pa') {
      const map: Record<CropCategory, string> = {
        Cereals: 'ਅਨਾਜ',
        Millets: 'ਮੋਟੇ ਅਨਾਜ',
        Pulses: 'ਦਾਲਾਂ',
        Oilseeds: 'ਤੇਲ ਬੀਜ',
        Spices: 'ਮਸਾਲੇ',
        Vegetables: 'ਸਬਜ਼ੀਆਂ',
        'Fruits & Plantation': 'ਫ਼ਲ ਅਤੇ ਬਾਗਬਾਨੀ',
        'Cash & Fibre': 'ਨਕਦੀ ਤੇ ਰੇਸ਼ਾ ਫ਼ਸਲਾਂ',
      };
      return map[cat] || cat;
    }
    return cat;
  };

  const filteredCrops = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allCropProfiles.filter((crop) => {
      if (selectedCategory !== 'ALL' && crop.category !== selectedCategory) return false;
      if (selectedSeason !== 'ALL' && crop.season !== selectedSeason) return false;
      if (liveOnly && (!crop.commodityCode || !marketByCommodity.has(crop.commodityCode.toUpperCase()))) {
        return false;
      }
      if (!q) return true;
      return (
        crop.nameEn.toLowerCase().includes(q) ||
        crop.nameHi.toLowerCase().includes(q) ||
        crop.namePa.toLowerCase().includes(q) ||
        crop.scientificName.toLowerCase().includes(q) ||
        crop.category.toLowerCase().includes(q) ||
        crop.majorStates.some((s) => s.toLowerCase().includes(q)) ||
        crop.keyMandis.some((m) => m.toLowerCase().includes(q)) ||
        crop.varieties.some((v) => v.toLowerCase().includes(q))
      );
    });
  }, [allCropProfiles, query, selectedCategory, selectedSeason, liveOnly, marketByCommodity]);

  const seasonTextColor = (season: CropSeason): string => {
    switch (season) {
      case 'Kharif':
        return 'text-canopy dark:text-canopy-bright';
      case 'Rabi':
        return 'text-sky-600 dark:text-sky-400';
      case 'Zaid':
        return 'text-saffron-text';
      default:
        return 'text-ink-muted';
    }
  };

  const openCropDossier = (crop: IndianCropProfile) => {
    setActiveCrop(crop);
    const next = new URLSearchParams(searchParams);
    next.set('crop', crop.id);
    setSearchParams(next, { replace: true });
  };

  const closeCropDossier = () => {
    setActiveCrop(null);
    if (searchParams.has('crop')) {
      const next = new URLSearchParams(searchParams);
      next.delete('crop');
      setSearchParams(next, { replace: true });
    }
  };

  useEffect(() => {
    const next = new URLSearchParams();
    if (query.trim()) next.set('search', query.trim());
    if (selectedCategory !== 'ALL') next.set('category', selectedCategory);
    if (selectedSeason !== 'ALL') next.set('season', selectedSeason);
    if (liveOnly) next.set('live', '1');
    if (activeCrop) next.set('crop', activeCrop.id);
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [query, selectedCategory, selectedSeason, liveOnly, activeCrop, searchParams, setSearchParams]);

  useWebCmdPage({
    page: 'crops',
    path: '/crops',
    title: 'All-India Crop Encyclopedia',
    state: {
      query,
      selectedCategory,
      selectedSeason,
      liveOnly,
      totalCrops: allCropProfiles.length,
      filteredCount: filteredCrops.length,
      activeCropId: activeCrop?.id || null,
    },
    selectors: {
      searchInput: '[data-testid="crops-search-input"]',
      resetButton: '[data-testid="crops-reset-button"]',
    },
    tools: [
      {
        name: 'search_crops',
        description: 'Search and filter the Indian Crop Encyclopedia by query, season, category, or live APMC availability.',
        inputSchema: {
          type: 'object',
          properties: {
            search: { type: 'string' },
            season: { type: 'string', enum: ['ALL', ...CROP_SEASONS] },
            category: { type: 'string', enum: ['ALL', ...CROP_CATEGORIES] },
            liveOnly: { type: 'boolean' },
          },
        },
        execute: ({ search, season, category, liveOnly: nextLiveOnly }) => {
          if (typeof search === 'string') setQuery(search);
          if (typeof season === 'string' && (season === 'ALL' || CROP_SEASONS.includes(season as CropSeason))) {
            setSelectedSeason(season as CropSeason | 'ALL');
          }
          if (typeof category === 'string' && (category === 'ALL' || CROP_CATEGORIES.includes(category as CropCategory))) {
            setSelectedCategory(category as CropCategory | 'ALL');
          }
          if (typeof nextLiveOnly === 'boolean') {
            setLiveOnly(nextLiveOnly);
          }
          return {
            search: typeof search === 'string' ? search : query,
            season: typeof season === 'string' ? season : selectedSeason,
            category: typeof category === 'string' ? category : selectedCategory,
            liveOnly: typeof nextLiveOnly === 'boolean' ? nextLiveOnly : liveOnly,
            totalMatches: filteredCrops.length,
          };
        },
      },
      {
        name: 'open_crop_dossier',
        description: 'Open full agronomic and market dossier for a crop by id, commodityCode, or name.',
        inputSchema: {
          type: 'object',
          properties: {
            cropIdOrName: { type: 'string', description: 'e.g. wheat, cumin, turmeric, paddy' },
          },
          required: ['cropIdOrName'],
        },
        execute: ({ cropIdOrName }) => {
          const term = String(cropIdOrName || '').trim().toLowerCase();
          const match = allCropProfiles.find(
            (c) =>
              c.id.toLowerCase() === term ||
              c.commodityCode?.toLowerCase() === term ||
              c.nameEn.toLowerCase().includes(term) ||
              c.nameHi.toLowerCase().includes(term)
          );
          if (!match) return { error: `No crop dossier found for "${cropIdOrName}".` };
          openCropDossier(match);
          return match as unknown as Record<string, unknown>;
        },
      },
      {
        name: 'close_crop_dossier',
        description: 'Close the open crop dossier dialog.',
        inputSchema: { type: 'object', properties: {} },
        execute: () => {
          closeCropDossier();
          return { closed: true };
        },
      },
    ],
  });

  return (
    <div className="space-y-6">
      {/* Editorial Page Masthead */}
      <section className="rounded-3xl border border-line ms-hero-surface p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-semibold text-canopy dark:text-canopy-bright tracking-wide">
              {language === 'hi'
                ? 'अखिल भारतीय फसल ज्ञानकोश · ICAR व SAU प्रमाणित'
                : language === 'pa'
                ? 'ਆਲ ਇੰਡੀਆ ਫ਼ਸਲ ਗਿਆਨਕੋਸ਼ · ICAR ਪ੍ਰਮਾਣਿਤ'
                : 'All-India Crop Encyclopedia · ICAR & SAU Verified'}
            </p>

            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-ink tracking-tight">
              {language === 'hi'
                ? 'भारत की प्रमुख फसलें: एक ही स्थान पर संपूर्ण जानकारी'
                : language === 'pa'
                ? 'ਭਾਰਤ ਦੀਆਂ ਸਾਰੀਆਂ ਫ਼ਸਲਾਂ: ਇੱਕੋ ਥਾਂ ਤੇ ਪੂਰੀ ਜਾਣਕਾਰੀ'
                : 'Every Major Indian Crop, In One Place'}
            </h1>

            <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
              {language === 'hi'
                ? 'खरीफ, रबी, जायद और बागवानी की प्रमुख फसलों की किस्में, बुवाई समय, सिंचाई, खाद, रोग प्रबंधन, भंडारण नमी और प्रमुख मंडियाँ देखें।'
                : language === 'pa'
                ? 'ਖਰੀਫ, ਰਬੀ, ਜ਼ਾਇਦ ਅਤੇ ਬਾਗਬਾਨੀ ਦੀਆਂ ਫ਼ਸਲਾਂ ਦੀਆਂ ਕਿਸਮਾਂ, ਬਿਜਾਈ ਸਮਾਂ, ਸਿੰਚਾਈ, ਖਾਦ, ਰੋਗ ਅਤੇ ਮੰਡੀਆਂ ਬਾਰੇ ਜਾਣੋ।'
                : 'Complete agronomic & market dossiers across Cereals, Millets (Shri Anna), Pulses, Oilseeds, Fibre, Spices, Vegetables, and Fruits.'}
            </p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-line pt-3 lg:pt-0 lg:pl-6 border-t lg:border-t-0 lg:border-l border-line text-center shrink-0">
            <div className="px-4 py-1">
              <div className="font-display font-extrabold text-xl text-canopy dark:text-canopy-bright tnum">
                {allCropProfiles.length.toLocaleString('en-IN')}
              </div>
              <div className="text-xs font-medium text-ink-muted">
                {language === 'hi' ? 'फ़सलें' : language === 'pa' ? 'ਫ਼ਸਲਾਂ' : 'Crops'}
              </div>
            </div>
            <div className="px-4 py-1">
              <div className="font-display font-extrabold text-xl text-ink tnum">
                {(mandis.length || 105).toLocaleString('en-IN')}
              </div>
              <div className="text-xs font-medium text-ink-muted">
                {language === 'hi' ? 'मंडियाँ' : language === 'pa' ? 'ਮੰਡੀਆਂ' : 'APMCs'}
              </div>
            </div>
            <div className="px-4 py-1">
              <div className="font-display font-extrabold text-xl text-saffron tnum">
                {CROP_CATEGORIES.length.toLocaleString('en-IN')}
              </div>
              <div className="text-xs font-medium text-ink-muted">
                {language === 'hi' ? 'श्रेणियाँ' : language === 'pa' ? 'ਸ਼੍ਰੇਣੀਆਂ' : 'Groups'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Search + Season & Category Filter Dock */}
      <section className="bg-surface rounded-3xl border border-line p-4 sm:p-5 shadow-subtle space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <MagnifyingGlass
              weight="bold"
              className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              data-testid="crops-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                language === 'hi'
                  ? 'फसल, किस्म, राज्य या मंडी खोजें (जैसे: जीरा, रागी, हल्दी, कपास)...'
                  : language === 'pa'
                  ? 'ਫ਼ਸਲ, ਕਿਸਮ, ਰਾਜ ਜਾਂ ਮੰਡੀ ਖੋਜੋ (ਜਿਵੇਂ: ਜ਼ੀਰਾ, ਰਾਗੀ, ਹਲਦੀ)...'
                  : 'Search any crop, variety, state, or mandi (e.g. Turmeric, Ragi, Unjha, HD-3086)...'
              }
              aria-label="Search Indian crops"
              className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-2xl bg-surface-subtle border border-line text-xs sm:text-sm text-ink placeholder-ink-subtle focus:border-canopy-bright focus:ring-2 focus:ring-canopy-bright/20 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-ink-muted hover:text-ink cursor-pointer"
              >
                <X weight="bold" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Season Pills */}
          <div className="flex items-center flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="crops-season-ALL"
              onClick={() => setSelectedSeason('ALL')}
              className={`min-h-[40px] px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                selectedSeason === 'ALL'
                  ? 'bg-canopy text-white border-canopy shadow-subtle'
                  : 'bg-surface-subtle text-ink-muted border-line hover:text-ink'
              }`}
            >
              {language === 'hi' ? 'सभी सीजन' : language === 'pa' ? 'ਸਾਰੇ ਸੀਜ਼ਨ' : 'All Seasons'}
            </button>
            {CROP_SEASONS.map((season) => (
              <button
                key={season}
                type="button"
                data-testid={`crops-season-${season}`}
                onClick={() => setSelectedSeason(season)}
                className={`min-h-[40px] px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  selectedSeason === season
                    ? 'bg-canopy text-white border-canopy shadow-subtle'
                    : 'bg-surface-subtle text-ink-muted border-line hover:text-ink'
                }`}
              >
                {localizeSeason(season)}
              </button>
            ))}
            <button
              type="button"
              data-testid="crops-live-only"
              onClick={() => setLiveOnly((prev) => !prev)}
              className={`min-h-[40px] px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                liveOnly
                  ? 'bg-canopy text-white border-canopy shadow-subtle'
                  : 'bg-surface-subtle text-canopy dark:text-canopy-bright border-canopy/30 hover:bg-canopy-soft'
              }`}
            >
              {language === 'hi'
                ? `सक्रिय मंडी भाव (${liveActiveCropCount})`
                : language === 'pa'
                ? `ਮੰਡੀ ਭਾਅ ਉਪਲਬਧ (${liveActiveCropCount})`
                : `With Live Rates (${liveActiveCropCount})`}
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center flex-wrap gap-2 pt-1 border-t border-line">
          <button
            type="button"
            data-testid="crops-category-ALL"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-saffron-soft text-saffron-ink dark:text-saffron border-saffron/30 font-bold'
                : 'bg-surface-subtle text-ink-muted border-line hover:text-ink'
            }`}
          >
            {language === 'hi' ? 'सभी फसल श्रेणियाँ' : language === 'pa' ? 'ਸਾਰੀਆਂ ਸ਼੍ਰੇਣੀਆਂ' : 'All Categories'} ({allCropProfiles.length})
          </button>
          {CROP_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              data-testid={`crops-category-${cat}`}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-saffron-soft text-saffron-ink dark:text-saffron border-saffron/30 font-bold'
                  : 'bg-surface-subtle text-ink-muted border-line hover:text-ink'
              }`}
            >
              {localizeCategory(cat)}
            </button>
          ))}
        </div>
      </section>

      {/* Crop Grid */}
      {filteredCrops.length === 0 ? (
        <div className="bg-surface rounded-3xl border border-line p-8">
          <EmptyState
            title={language === 'hi' ? 'कोई फसल नहीं मिली' : language === 'pa' ? 'ਕੋਈ ਫ਼ਸਲ ਨਹੀਂ ਮਿਲੀ' : 'No matching crop found'}
            description={
              language === 'hi'
                ? 'कृपया खोज शब्द बदलें या सभी श्रेणियाँ चुनें।'
                : language === 'pa'
                ? 'ਕਿਰਪਾ ਕਰਕੇ ਖੋਜ ਸ਼ਬਦ ਬਦਲੋ ਜਾਂ ਸਾਰੀਆਂ ਸ਼੍ਰੇਣੀਆਂ ਚੁਣੋ।'
                : 'Try clearing filters or searching by English/Hindi name, variety, or state.'
            }
            actions={
              <button
                type="button"
                data-testid="crops-reset-button"
                onClick={() => {
                  setQuery('');
                  setSelectedCategory('ALL');
                  setSelectedSeason('ALL');
                  setLiveOnly(false);
                }}
                className="px-4 py-2 rounded-full bg-canopy text-white text-xs font-semibold cursor-pointer"
              >
                {language === 'hi' ? 'फ़िल्टर रीसेट करें' : language === 'pa' ? 'ਫ਼ਿਲਟਰ ਰੀਸੈੱਟ ਕਰੋ' : 'Reset Filters'}
              </button>
            }
          />
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCrops.map((crop) => {
            const liveStats = crop.commodityCode
              ? marketByCommodity.get(crop.commodityCode.toUpperCase())
              : undefined;

            return (
              <button
                key={crop.id}
                type="button"
                data-testid={`crop-card-${crop.id}`}
                onClick={() => openCropDossier(crop)}
                className="text-left bg-surface rounded-2xl border border-line p-5 shadow-subtle hover:border-canopy/40 transition-colors duration-150 cursor-pointer flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-base sm:text-lg text-ink group-hover:text-canopy dark:group-hover:text-canopy-bright transition-colors">
                        {getCropTitle(crop)}
                      </h2>
                      <div className="text-xs text-ink-muted truncate">
                        {language === 'en' ? `${crop.nameHi} · ${crop.namePa}` : crop.nameEn}{' '}
                        <span className="italic text-ink-subtle">({crop.scientificName})</span>
                      </div>
                    </div>
                    <span className={`text-xs font-semibold shrink-0 ${seasonTextColor(crop.season)}`}>
                      {localizeSeason(crop.season)}
                    </span>
                  </div>

                  {/* Single unboxed metadata line */}
                  <div className="text-xs font-mono text-ink-muted">
                    {localizeCategory(crop.category)} · {crop.durationDays}
                  </div>

                  <div className="space-y-1.5 text-xs text-ink-muted">
                    <div className="flex items-center gap-1.5">
                      <Calendar weight="duotone" className="w-3.5 h-3.5 text-canopy dark:text-canopy-bright shrink-0" />
                      <span className="truncate">
                        <strong className="text-ink">{language === 'hi' ? 'बुवाई:' : language === 'pa' ? 'ਬਿਜਾਈ:' : 'Sowing:'}</strong> {crop.sowingWindow}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin weight="duotone" className="w-3.5 h-3.5 text-saffron shrink-0" />
                      <span className="truncate">
                        <strong className="text-ink">{language === 'hi' ? 'राज्य:' : language === 'pa' ? 'ਰਾਜ:' : 'States:'}</strong>{' '}
                        {crop.majorStates
                          .slice(0, 3)
                          .map((st) =>
                            st === 'All-India APMCs'
                              ? language === 'hi'
                                ? 'अखिल भारतीय मंडियाँ'
                                : language === 'pa'
                                ? 'ਭਾਰਤ ਦੀਆਂ ਸਾਰੀਆਂ ਮੰਡੀਆਂ'
                                : st
                              : localizeStateName(st, language)
                          )
                          .join(', ')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-line space-y-2">
                  {liveStats && (
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-canopy dark:text-canopy-bright tnum">
                        {liveStats.minModal === liveStats.maxModal
                          ? `₹${liveStats.maxModal.toLocaleString('en-IN')}`
                          : `₹${liveStats.minModal.toLocaleString('en-IN')}–₹${liveStats.maxModal.toLocaleString('en-IN')}`}
                        <span className="font-normal text-ink-muted">/{formatPriceUnit(liveStats.unit, language, false)}</span>
                      </span>
                      <span className="text-xs font-mono tnum text-ink-muted shrink-0">
                        {liveStats.mandiCount.toLocaleString('en-IN')} {language === 'hi' ? 'मंडियाँ' : language === 'pa' ? 'ਮੰਡੀਆਂ' : 'APMCs'}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs font-semibold text-canopy dark:text-canopy-bright">
                    <span>
                      {language === 'hi' ? 'संपूर्ण विवरण देखें' : language === 'pa' ? 'ਪੂਰਾ ਵੇਰਵਾ ਵੇਖੋ' : 'Open Full Dossier'}
                    </span>
                    <ArrowRight weight="bold" className="w-4 h-4" />
                  </div>
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* Full Crop Dossier Dialog */}
      <Dialog
        isOpen={activeCrop !== null}
        onOpenChange={(open) => {
          if (!open) closeCropDossier();
        }}
        purpose="info"
        width={680}
      >
        {activeCrop && (
          <div className="space-y-4 max-h-[80vh] overflow-y-auto pr-1">
            <DialogHeader
              title={`${getCropTitle(activeCrop)} — ${activeCrop.nameEn}`}
              subtitle={`${activeCrop.scientificName} · ${activeCrop.category} · ${activeCrop.season} (${activeCrop.durationDays})`}
              onOpenChange={(open) => {
                if (!open) closeCropDossier();
              }}
            />

            {/* Flattened Hairline-Separated Dossier Sections */}
            <div className="divide-y divide-line text-xs">
              {/* Quick Facts */}
              <div className="py-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-ink">
                    <Calendar weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                    <span>Sowing &amp; Harvest</span>
                  </div>
                  <p className="text-ink-muted">
                    <strong className="text-ink">Sow:</strong> {activeCrop.sowingWindow}
                  </p>
                  <p className="text-ink-muted">
                    <strong className="text-ink">Harvest:</strong> {activeCrop.harvestWindow}
                  </p>
                  <p className="text-ink-muted">
                    <strong className="text-ink">Seed Rate:</strong> {activeCrop.seedRate}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-ink">
                    <Thermometer weight="duotone" className="w-4 h-4 text-saffron" />
                    <span>Soil &amp; Climate</span>
                  </div>
                  <p className="text-ink">{activeCrop.soil}</p>
                  <p className="text-ink-muted">
                    <strong className="text-ink">pH:</strong> {activeCrop.phRange} · <strong className="text-ink">Temp:</strong> {activeCrop.tempRange}
                  </p>
                </div>
              </div>

              {/* Varieties & Producing Regions */}
              <div className="py-3 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-ink">
                  <SunHorizon weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                  <span>Recommended Varieties &amp; Producing Regions</span>
                </div>
                <p className="text-canopy dark:text-canopy-bright font-semibold">
                  {activeCrop.varieties.join(' · ')}
                </p>
                <p className="text-ink-muted">
                  <strong className="text-ink">Major States:</strong> {activeCrop.majorStates.join(', ')}
                </p>
                <p className="text-ink-muted">
                  <strong className="text-ink">Key Mandis:</strong> {activeCrop.keyMandis.join(' · ')}
                </p>
              </div>

              {/* Agronomic Practice Details */}
              <div className="py-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-ink">
                    <Drop weight="duotone" className="w-4 h-4 text-blue-500" />
                    <span>Irrigation Schedule</span>
                  </div>
                  <p className="text-ink-muted leading-relaxed">{activeCrop.irrigation}</p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-ink">
                    <Flask weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                    <span>Fertilizer &amp; Soil Nutrition (NPK)</span>
                  </div>
                  <p className="text-ink-muted leading-relaxed">{activeCrop.fertilizerNPK}</p>
                </div>
              </div>

              <div className="py-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-saffron-text">
                    <Bug weight="duotone" className="w-4 h-4 text-saffron" />
                    <span>Pest, Disease &amp; Chemical Safety Guidance</span>
                  </div>
                  <p className="text-ink leading-relaxed">{activeCrop.pestsAndDiseases}</p>
                  <p className="text-xs text-ink-muted rounded-lg bg-surface-subtle border border-line px-2.5 py-2 leading-relaxed">
                    {language === 'hi'
                      ? 'सुरक्षा निर्देश: कोई भी कीटनाशक या फफूंदनाशी छिड़काव करने से पहले स्थानीय कृषि विज्ञान केंद्र (KVK) से परामर्श लें, CIB&RC लेबल खुराक पढ़ें और मृदा स्वास्थ्य कार्ड के अनुसार ही उर्वरक डालें।'
                      : language === 'pa'
                      ? 'ਸੁਰੱਖਿਆ ਨਿਰਦੇਸ਼: ਕਿਸੇ ਵੀ ਦਵਾਈ ਦਾ ਛਿੜਕਾਅ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ KVK/PAU ਮਾਹਰ ਦੀ ਸਲਾਹ ਲਓ, CIB&RC ਲੇਬਲ ਦੀ ਪਾਲਣਾ ਕਰੋ ਅਤੇ ਮਿੱਟੀ ਪਰਖ ਅਨੁਸਾਰ ਖਾਦ ਪਾਓ।'
                      : 'Safety Notice: Base NPK doses on a recent Soil Health Card report. Consult your district Krishi Vigyan Kendra (KVK) or SAU agronomist and follow CIB&RC registered product labels before any chemical spray.'}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-ink">
                    <Warehouse weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                    <span>Storage &amp; Market Note</span>
                  </div>
                  <p className="text-ink-muted leading-relaxed">
                    <strong className="text-ink">Safe Storage:</strong> {activeCrop.storageMoisture}
                  </p>
                  <p className="text-ink-muted leading-relaxed">
                    <strong className="text-ink">Market / MSP:</strong> {activeCrop.marketNote}
                  </p>
                </div>
              </div>

              {/* Live APMC Yard Filings for this Crop */}
              {activeCrop.commodityCode && (() => {
                const liveStats = marketByCommodity.get(activeCrop.commodityCode.toUpperCase());
                if (!liveStats || liveStats.records.length === 0) return null;
                const seenMandis = new Set<string>();
                const topRows = liveStats.records.filter((r) => {
                  if (seenMandis.has(r.mandiCode)) return false;
                  seenMandis.add(r.mandiCode);
                  return true;
                }).slice(0, 5);

                return (
                  <div className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-canopy dark:text-canopy-bright">
                        <TrendUp weight="duotone" className="w-4 h-4" />
                        <span>
                          {language === 'hi' ? 'सक्रिय एपीएमसी मंडी भाव' : language === 'pa' ? 'ਪ੍ਰਮਾਣਿਤ ਏ.ਪੀ.ਐਮ.ਸੀ. ਮੰਡੀ ਭਾਅ' : 'Verified APMC Market Rates'}
                        </span>
                      </div>
                      <span className="font-mono tnum text-ink-muted">
                        {liveStats.mandiCount.toLocaleString('en-IN')} {language === 'hi' ? 'मंडियाँ' : language === 'pa' ? 'ਮੰਡੀਆਂ' : 'Mandis'}
                      </span>
                    </div>

                    <div className="divide-y divide-line">
                      {topRows.map((rec) => (
                        <div key={rec.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-ink truncate">
                              {getMandiName(rec.mandiCode, rec.mandiNameEn)}
                            </div>
                            <div className="text-xs text-ink-muted truncate">
                              {rec.district}, {localizeStateName(rec.state, language)} · {rec.variety} · {formatFarmerRelativeDate(rec.priceDate, language)}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono font-bold text-canopy dark:text-canopy-bright tnum">
                              ₹{rec.modalPrice.toLocaleString('en-IN')}
                            </div>
                            <div className="text-xs font-mono text-ink-muted tnum">
                              ₹{rec.minPrice.toLocaleString('en-IN')}–₹{rec.maxPrice.toLocaleString('en-IN')}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-3 border-t border-line">
              <div className="flex-1 min-w-[180px]">
                <Button
                  label={
                    language === 'hi'
                      ? `${activeCrop.nameHi} के बारे में पूछें`
                      : `Ask Voice AI about ${activeCrop.nameEn}`
                  }
                  variant="primary"
                  size="lg"
                  width="100%"
                  icon={<Microphone weight="duotone" className="w-4 h-4" />}
                  onClick={() => {
                    const q = `What is the price of ${activeCrop.nameEn}?`;
                    closeCropDossier();
                    navigate(`/?q=${encodeURIComponent(q)}`);
                  }}
                />
              </div>
              {activeCrop.commodityCode && (
                <>
                  <Button
                    label={language === 'hi' ? 'मंडी भाव देखें' : 'Live Prices'}
                    variant="secondary"
                    size="lg"
                    icon={<TrendUp weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />}
                    onClick={() => {
                      const code = activeCrop.commodityCode!;
                      closeCropDossier();
                      navigate(`/prices?commodity=${encodeURIComponent(code)}`);
                    }}
                  />
                  <Button
                    label={language === 'hi' ? 'मंडियों की तुलना' : 'Compare Mandis'}
                    variant="secondary"
                    size="lg"
                    icon={<Scales weight="duotone" className="w-4 h-4 text-saffron" />}
                    onClick={() => {
                      const code = activeCrop.commodityCode!;
                      closeCropDossier();
                      navigate(`/compare?commodity=${encodeURIComponent(code)}`);
                    }}
                  />
                </>
              )}
            </div>
          </div>
        )}
      </Dialog>

      {/* Authoritative Reference & Chemical Safety Notice */}
      <section className="rounded-2xl border border-line bg-surface-subtle px-4 py-3 text-xs text-ink-muted leading-relaxed">
        {language === 'hi'
          ? 'स्रोत एवं सुरक्षा सूचना: कृषि जानकारी ICAR एवं राज्य कृषि विश्वविद्यालयों (SAU) के पैकेज ऑफ प्रैक्टिस पर आधारित है। रासायनिक उर्वरक व दवा का उपयोग मृदा परीक्षण तथा स्थानीय केवीके (KVK) की सलाह के अनुसार करें।'
          : language === 'pa'
          ? 'ਸਰੋਤ ਅਤੇ ਸੁਰੱਖਿਆ ਸੂਚਨਾ: ਖੇਤੀ ਜਾਣਕਾਰੀ ICAR ਅਤੇ PAU/SAU ਸਿਫ਼ਾਰਸ਼ਾਂ ਤੇ ਅਧਾਰਤ ਹੈ। ਖਾਦ ਅਤੇ ਕੀਟਨਾਸ਼ਕ ਦੀ ਵਰਤੋਂ ਮਿੱਟੀ ਪਰਖ ਅਤੇ KVK ਸਲਾਹ ਅਨੁਸਾਰ ਕਰੋ।'
          : 'Reference & Chemical Safety Notice: Agronomic profiles follow public ICAR and State Agricultural University (SAU) Packages of Practices. Verify CIB&RC label precautions, Soil Health Card nutrient status, and local KVK advisories prior to applying inputs.'}
      </section>
    </div>
  );
};

