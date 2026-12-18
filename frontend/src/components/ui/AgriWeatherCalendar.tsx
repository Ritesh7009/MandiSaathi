import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CloudSun,
  Drop,
  Wind,
  Thermometer,
  Plant,
  WarningCircle,
  CheckCircle,
  CloudRain,
  CalendarBlank,
  Sparkle,
} from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';
import { useNetwork } from '../../context/NetworkContext';
import { api } from '../../services/apiClient';
import { formatDateTimeIst, formatDayMonth, formatFarmerRelativeDate, getIstDateIso } from '../../utils/format';

interface CropStageConfig {
  nameEn: string;
  nameHi: string;
  namePa: string;
  minDas: number;
  maxDas: number;
  criticalActionEn: string;
  criticalActionHi: string;
  criticalActionPa: string;
  irrigationNeeded: boolean;
}

const CROP_STAGES: Record<string, CropStageConfig[]> = {
  WHEAT: [
    {
      nameEn: 'Germination & Seedling',
      nameHi: 'अंकुरण एवं प्रारंभिक वृद्धि',
      namePa: 'ਉੱਗਣ ਅਤੇ ਮੁੱਢਲਾ ਵਾਧਾ',
      minDas: 0,
      maxDas: 18,
      criticalActionEn: 'Maintain light soil moisture. Avoid crust formation on soil surface.',
      criticalActionHi: 'खेत में हल्की नमी बनाए रखें। जमीन पर पपड़ी न जमने दें।',
      criticalActionPa: 'ਖੇਤ ਵਿੱਚ ਹਲਕੀ ਨਮੀ ਰੱਖੋ। ਜ਼ਮੀਨ ਉੱਤੇ ਪੇਪੜੀ ਨਾ ਬਣਨ ਦਿਓ।',
      irrigationNeeded: false,
    },
    {
      nameEn: 'Crown Root Initiation (CRI)',
      nameHi: 'ताज मूल अवस्था (CRI)',
      namePa: 'ਤਾਜ ਜੜ੍ਹ ਅਵਸਥਾ (CRI)',
      minDas: 19,
      maxDas: 30,
      criticalActionEn: 'First irrigation is critical at 20–25 DAS. Apply soil-test guided split nitrogen before watering.',
      criticalActionHi: 'बुवाई के 20–25 दिन बाद पहली सिंचाई अति आवश्यक है। मिट्टी जांच अनुसार नाइट्रोजन की किस्त दें।',
      criticalActionPa: 'ਬਿਜਾਈ ਤੋਂ 20–25 ਦਿਨ ਬਾਅਦ ਪਹਿਲਾ ਪਾਣੀ ਲਾਉਣਾ ਅਤਿ ਜ਼ਰੂਰੀ ਹੈ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Tillering Stage',
      nameHi: 'कल्ले फूटने की अवस्था',
      namePa: 'ਫੁਟਾਰਾ ਅਵਸਥਾ',
      minDas: 31,
      maxDas: 55,
      criticalActionEn: 'Second irrigation at 40–45 DAS. Scout leaves weekly for yellow rust stripes.',
      criticalActionHi: '40–45 दिन पर दूसरी सिंचाई करें। पत्तियों पर पीले रतुए की नियमित निगरानी करें।',
      criticalActionPa: '40–45 ਦਿਨਾਂ ਵਿੱਚ ਦੂਜਾ ਪਾਣੀ ਲਾਓ। ਪੀਲੀ ਕੁੰਗੀ ਦੇ ਲੱਛਣਾਂ ਦੀ ਜਾਂਚ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Jointing & Stem Elongation',
      nameHi: 'गांठ बनने की अवस्था',
      namePa: 'ਗੰਢਾਂ ਬਣਨ ਦੀ ਅਵਸਥਾ',
      minDas: 56,
      maxDas: 75,
      criticalActionEn: 'Third irrigation at 65–70 DAS if rainfall is inadequate. Consult KVK before foliar micronutrients.',
      criticalActionHi: 'वर्षा न होने पर 65–70 दिन पर तीसरी सिंचाई करें। छिड़काव से पहले केवीके (KVK) से परामर्श लें।',
      criticalActionPa: '65–70 ਦਿਨਾਂ ਵਿੱਚ ਤੀਜਾ ਪਾਣੀ ਲੋੜ ਅਨੁਸਾਰ ਲਾਓ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Flowering & Ear Emergence',
      nameHi: 'फूल व बाली निकलने की अवस्था',
      namePa: 'ਨਿਸਾਰਾ ਤੇ ਫੁੱਲ ਪੈਣ ਦੀ ਅਵਸਥਾ',
      minDas: 76,
      maxDas: 95,
      criticalActionEn: 'Avoid irrigating on windy days (>15 km/h) to prevent crop lodging.',
      criticalActionHi: 'तेज हवा चलने पर सिंचाई न करें ताकि फसल गिरे नहीं।',
      criticalActionPa: 'ਤੇਜ਼ ਹਵਾ ਵੇਲੇ ਪਾਣੀ ਨਾ ਲਾਓ ਤਾਂ ਜੋ ਫ਼ਸਲ ਨਾ ਡਿੱਗੇ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Grain Filling & Harvest Maturity',
      nameHi: 'दाना भराव एवं कटाई अवस्था',
      namePa: 'ਦਾਣਾ ਭਰਨ ਅਤੇ ਵਾਢੀ ਦੀ ਅਵਸਥਾ',
      minDas: 96,
      maxDas: 145,
      criticalActionEn: 'Stop irrigation 15 days before harvest. Harvest below 14% grain moisture.',
      criticalActionHi: 'कटाई से 15 दिन पहले सिंचाई बंद करें। नमी 14% से कम होने पर कटाई करें।',
      criticalActionPa: 'ਵਾਢੀ ਤੋਂ 15 ਦਿਨ ਪਹਿਲਾਂ ਪਾਣੀ ਬੰਦ ਕਰੋ। ਨਮੀ 14% ਤੋਂ ਘੱਟ ਹੋਣ ਤੇ ਵਾਢੀ ਕਰੋ।',
      irrigationNeeded: false,
    },
  ],
  PADDY: [
    {
      nameEn: 'Transplanting & Establishment',
      nameHi: 'रोपाई एवं जड़ जमाव',
      namePa: 'ਲੁਆਈ ਅਤੇ ਜੜ੍ਹ ਜੰਮਣਾ',
      minDas: 0,
      maxDas: 18,
      criticalActionEn: 'Maintain 2–3 cm shallow standing water for 14 days after transplanting.',
      criticalActionHi: 'रोपाई के 14 दिन तक खेत में 2–3 सेमी हल्का पानी बनाए रखें।',
      criticalActionPa: 'ਲੁਆਈ ਤੋਂ 14 ਦਿਨਾਂ ਤੱਕ ਖੇਤ ਵਿੱਚ 2–3 ਸੈਂਟੀਮੀਟਰ ਪਾਣੀ ਰੱਖੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Active Tillering & Panicle Initiation',
      nameHi: 'कल्ले फूटने व बाली बनना',
      namePa: 'ਫੁਟਾਰਾ ਅਤੇ ਗੋਭ ਅਵਸਥਾ',
      minDas: 19,
      maxDas: 75,
      criticalActionEn: 'Adopt alternate wetting & drying (AWD) where suitable; monitor plant base for hoppers.',
      criticalActionHi: 'खेत में नमी बनाए रखें और पौधे के निचले भाग में कीटों की जांच करें।',
      criticalActionPa: 'ਖੇਤ ਵਿੱਚ ਨਮੀ ਕਾਇਮ ਰੱਖੋ ਅਤੇ ਕੀੜਿਆਂ ਦੀ ਨਿਗਰਾਨੀ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Flowering & Grain Ripening',
      nameHi: 'फूल व दाना पकना',
      namePa: 'ਫੁੱਲ ਅਤੇ ਦਾਣਾ ਪੱਕਣਾ',
      minDas: 76,
      maxDas: 120,
      criticalActionEn: 'Drain standing water 12–15 days before harvest for uniform ripening.',
      criticalActionHi: 'कटाई से 12–15 दिन पहले खेत से पानी निकाल दें।',
      criticalActionPa: 'ਵਾਢੀ ਤੋਂ 15 ਦਿਨ ਪਹਿਲਾਂ ਖੇਤ ਵਿੱਚੋਂ ਪਾਣੀ ਕੱਢ ਦਿਓ।',
      irrigationNeeded: false,
    },
  ],
  MUSTARD: [
    {
      nameEn: 'Emergence & Pre-Flowering',
      nameHi: 'अंकुरण व फूल पूर्व अवस्था',
      namePa: 'ਉੱਗਣ ਤੇ ਸ਼ਾਖਾਂ ਬਣਨ ਦੀ ਅਵਸਥਾ',
      minDas: 0,
      maxDas: 55,
      criticalActionEn: 'First irrigation at 30–35 DAS boosts branching. Monitor leaves for aphids.',
      criticalActionHi: '30–35 दिन पर पहली सिंचाई करें और माहू के प्रकोप पर नजर रखें।',
      criticalActionPa: '30–35 ਦਿਨਾਂ ਵਿੱਚ ਪਹਿਲਾ ਪਾਣੀ ਲਾਓ ਅਤੇ ਚੇਪੇ ਦੀ ਜਾਂਚ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Pod Formation & Maturity',
      nameHi: 'फलियाँ एवं परिपक्वता',
      namePa: 'ਫਲੀਆਂ ਅਤੇ ਵਾਢੀ',
      minDas: 56,
      maxDas: 130,
      criticalActionEn: 'Second irrigation at pod-filling (65–70 DAS). Harvest when 75% siliquae turn yellow.',
      criticalActionHi: '65–70 दिन पर दूसरी सिंचाई करें और 75% फलियाँ पीली होने पर कटाई करें।',
      criticalActionPa: '75% ਫਲੀਆਂ ਪੀਲੀਆਂ ਹੋਣ ਤੇ ਸਵੇਰੇ ਵਾਢੀ ਕਰੋ।',
      irrigationNeeded: false,
    },
  ],
  COTTON: [
    {
      nameEn: 'Seedling & Flowering Phase',
      nameHi: 'शुरुआती बढ़वार व डोडी अवस्था',
      namePa: 'ਮੁੱਢਲਾ ਵਾਧਾ ਤੇ ਫੁੱਲ ਅਵਸਥਾ',
      minDas: 0,
      maxDas: 90,
      criticalActionEn: 'Keep field weed-free first 40 days; install pheromone traps for bollworm monitoring.',
      criticalActionHi: 'शुरुआती 40 दिन खेत खरपतवार मुक्त रखें व फेरोमोन ट्रैप से निगरानी करें।',
      criticalActionPa: 'ਨਦੀਨਾਂ ਦੀ ਰੋਕਥਾਮ ਕਰੋ ਅਤੇ ਫੈਰੋਮੋਨ ਟਰੈਪ ਨਾਲ ਨਿਗਰਾਨੀ ਕਰੋ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Boll Development & Picking',
      nameHi: 'टिंडे बनना व चुनाई',
      namePa: 'ਟਿੰਡੇ ਬਣਨਾ ਅਤੇ ਚੁਗਾਈ',
      minDas: 91,
      maxDas: 165,
      criticalActionEn: 'Pick clean, dry cotton bolls in late morning after dew evaporates.',
      criticalActionHi: 'ओस सूखने के बाद साफ व सूखी कपास की चुनाई करें।',
      criticalActionPa: 'ਤ੍ਰੇਲ ਸੁੱਕਣ ਤੋਂ ਬਾਅਦ ਸਾਫ਼ ਨਰਮਾ ਚੁਗੋ।',
      irrigationNeeded: false,
    },
  ],
  CUMIN: [
    {
      nameEn: 'Germination & Vegetative',
      nameHi: 'अंकुरण व वानस्पतिक अवस्था',
      namePa: 'ਉੱਗਣ ਤੇ ਸ਼ਾਖਾਂ ਨਿਕਲਣ ਦੀ ਅਵਸਥਾ',
      minDas: 0,
      maxDas: 50,
      criticalActionEn: 'Provide light irrigation only; avoid excess standing water.',
      criticalActionHi: 'केवल हल्की सिंचाई करें; खेत में पानी न भरने दें।',
      criticalActionPa: 'ਕੇਵਲ ਹਲਕਾ ਪਾਣੀ ਲਾਓ।',
      irrigationNeeded: true,
    },
    {
      nameEn: 'Umbel & Seed Maturity',
      nameHi: 'छत्रक व कटाई अवस्था',
      namePa: 'ਫੁੱਲ ਅਤੇ ਵਾਢੀ',
      minDas: 51,
      maxDas: 110,
      criticalActionEn: 'Monitor humid cloudy spells closely for Alternaria blight; consult local KVK before spraying.',
      criticalActionHi: 'बादल व नमी वाले मौसम में झुलसा रोग की जांच करें; छिड़काव हेतु केवीके से पूछें।',
      criticalActionPa: 'ਬੱਦਲਵਾਈ ਵੇਲੇ ਉੱਲੀ ਰੋਗ ਦੀ ਜਾਂਚ ਕਰੋ।',
      irrigationNeeded: false,
    },
  ],
};

interface DistrictOption {
  key: string;
  en: string;
  hi: string;
  pa: string;
}

const WEATHER_DISTRICT_OPTIONS: DistrictOption[] = [
  { key: 'Ludhiana', en: 'Ludhiana (Punjab)', hi: 'लुधियाना (पंजाब)', pa: 'ਲੁਧਿਆਣਾ (ਪੰਜਾਬ)' },
  { key: 'Sirsa', en: 'Sirsa (Haryana)', hi: 'सिरसा (हरियाणा)', pa: 'ਸਿਰਸਾ (ਹਰਿਆਣਾ)' },
  { key: 'Karnal', en: 'Karnal (Haryana)', hi: 'करनाल (हरियाणा)', pa: 'ਕਰਨਾਲ (ਹਰਿਆਣਾ)' },
  { key: 'Bathinda', en: 'Bathinda (Punjab)', hi: 'बठिंडा (पंजाब)', pa: 'ਬਠਿੰਡਾ (ਪੰਜਾਬ)' },
  { key: 'Jodhpur', en: 'Jodhpur (Rajasthan)', hi: 'जोधपुर (राजस्थान)', pa: 'ਜੋਧਪੁਰ (ਰਾਜਸਥਾਨ)' },
  { key: 'Unjha', en: 'Unjha (Gujarat)', hi: 'ऊंझा (गुजरात)', pa: 'ਊਂਝਾ (ਗੁਜਰਾਤ)' },
  { key: 'Lasalgaon', en: 'Lasalgaon (Maharashtra)', hi: 'लासलगांव (महाराष्ट्र)', pa: 'ਲਾਸਲਗਾਂਵ (ਮਹਾਰਾਸ਼ਟਰ)' },
  { key: 'Indore', en: 'Indore (Madhya Pradesh)', hi: 'इंदौर (मध्य प्रदेश)', pa: 'ਇੰਦੌਰ (ਮੱਧ ਪ੍ਰਦੇਸ਼)' },
  { key: 'Guntur', en: 'Guntur (Andhra Pradesh)', hi: 'गुंटूर (आंध्र प्रदेश)', pa: 'ਗੁੰਟੂਰ (ਆਂਧਰਾ ਪ੍ਰਦੇਸ਼)' },
  { key: 'Kolar', en: 'Kolar (Karnataka)', hi: 'कोलार (कर्नाटक)', pa: 'ਕੋਲਾਰ (ਕਰਨਾਟਕ)' },
  { key: 'Burdwan', en: 'Burdwan (West Bengal)', hi: 'बर्धमान (पश्चिम बंगाल)', pa: 'ਬਰਧਮਾਨ (ਪੱਛਮੀ ਬੰਗਾਲ)' },
  { key: 'Erode', en: 'Erode (Tamil Nadu)', hi: 'इरोड (तमिलनाडु)', pa: 'ਇਰੋਡ (ਤਾਮਿਲਨਾਡੂ)' },
];

export const AgriWeatherCalendar: React.FC = () => {
  const { language } = useLanguage();
  const { isOnline } = useNetwork();
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [selectedCrop, setSelectedCrop] = useState<string>('');
  const [sowingDate, setSowingDate] = useState<string>('');
  const [isSamplePreview, setIsSamplePreview] = useState<boolean>(false);

  const {
    data: weather,
    isLoading: weatherLoading,
    isError: weatherRequestFailed,
    refetch: refetchWeather,
  } = useQuery({
    queryKey: ['districtWeather', selectedDistrict],
    queryFn: () => api.getWeather(selectedDistrict),
    staleTime: 10 * 60 * 1000,
    enabled: isOnline && Boolean(selectedDistrict),
  });

  const handleLoadSample = () => {
    setSelectedDistrict('Ludhiana');
    setSelectedCrop('WHEAT');
    setSowingDate(getIstDateIso(-24));
    setIsSamplePreview(true);
  };

  const handleResetSelection = () => {
    setSelectedDistrict('');
    setSelectedCrop('');
    setSowingDate('');
    setIsSamplePreview(false);
  };

  const hasCropAndDate = Boolean(selectedCrop && sowingDate);

  const das = useMemo(() => {
    if (!sowingDate) return null;
    const sown = new Date(sowingDate).getTime();
    if (!Number.isFinite(sown)) return null;
    return Math.max(0, Math.floor((Date.now() - sown) / (1000 * 60 * 60 * 24)));
  }, [sowingDate]);

  const stages = selectedCrop ? CROP_STAGES[selectedCrop] || [] : [];
  const currentStage: CropStageConfig | null = useMemo(() => {
    if (!hasCropAndDate || das === null || stages.length === 0) return null;
    return stages.find((s) => das >= s.minDas && das <= s.maxDas) || stages[stages.length - 1] || null;
  }, [hasCropAndDate, stages, das]);

  const conditionText = weather
    ? language === 'hi'
      ? weather.conditionLabelHi
      : language === 'pa'
      ? weather.conditionLabelPa
      : weather.conditionLabelEn
    : '';

  const districtLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    WEATHER_DISTRICT_OPTIONS.forEach((d) => {
      map.set(d.key, language === 'hi' ? d.hi : language === 'pa' ? d.pa : d.en);
    });
    return map;
  }, [language]);

  const districtChoices = useMemo(() => {
    if (weather?.availableDistricts?.length) {
      return weather.availableDistricts.map((d) => ({
        key: d.key,
        label: districtLabelMap.get(d.key) || d.label,
      }));
    }
    return WEATHER_DISTRICT_OPTIONS.map((d) => ({
      key: d.key,
      label: language === 'hi' ? d.hi : language === 'pa' ? d.pa : d.en,
    }));
  }, [weather, districtLabelMap, language]);

  return (
    <section
      aria-label={
        language === 'hi'
          ? 'कृषि मौसम एवं फसल अवस्था कैलेंडर'
          : language === 'pa'
          ? 'ਖੇਤੀ ਮੌਸਮ ਅਤੇ ਫ਼ਸਲ ਅਵਸਥਾ ਕੈਲੰਡਰ'
          : 'Live Agricultural Weather and Crop Stage Advisory'
      }
      data-testid="agri-weather-calendar"
      className="w-full bg-surface rounded-3xl border border-line p-4 sm:p-5 shadow-subtle space-y-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2.5 border-b border-line pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 bg-canopy-soft text-canopy dark:text-canopy-bright rounded-xl flex items-center justify-center shrink-0">
            <CloudSun weight="duotone" className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-sm sm:text-base text-ink">
              {language === 'hi'
                ? 'कृषि मौसम अवलोकन एवं फसल अवस्था कैलेंडर'
                : language === 'pa'
                ? 'ਖੇਤੀ ਮੌਸਮ ਅਤੇ ਫ਼ਸਲ ਅਵਸਥਾ ਕੈਲੰਡਰ'
                : 'Agricultural Weather & Crop-Stage Advisory'}
            </h2>
            <p className="text-xs text-ink-muted">
              {language === 'hi'
                ? 'अपना जिला, फसल और बुवाई तिथि चुनें — वास्तविक मौसम व अवस्था आधारित सलाह देखें।'
                : language === 'pa'
                ? 'ਆਪਣਾ ਜ਼ਿਲ੍ਹਾ, ਫ਼ਸਲ ਅਤੇ ਬਿਜਾਈ ਤਾਰੀਖ ਚੁਣੋ — ਅਸਲ ਮੌਸਮ ਤੇ ਅਵਸਥਾ ਸਲਾਹ ਵੇਖੋ।'
                : 'Choose your district, crop, and sowing date for live weather and ICAR crop-stage guidance.'}
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {!selectedDistrict && !selectedCrop ? (
            <button
              type="button"
              data-testid="weather-load-sample"
              onClick={handleLoadSample}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface-subtle hover:bg-canopy-soft text-canopy dark:text-canopy-bright border border-line cursor-pointer"
            >
              <Sparkle weight="duotone" className="w-3.5 h-3.5" />
              <span>
                {language === 'hi'
                  ? 'उदाहरण देखें (लुधियाना · गेहूं)'
                  : language === 'pa'
                  ? 'ਉਦਾਹਰਣ ਵੇਖੋ (ਲੁਧਿਆਣਾ · ਕਣਕ)'
                  : 'Try Sample (Ludhiana · Wheat)'}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              {isSamplePreview && (
                <span className="px-2.5 py-0.5 rounded-full bg-saffron-soft text-saffron-text text-xs font-semibold border border-saffron/30">
                  {language === 'hi'
                    ? 'उदाहरण (आपका खेत नहीं)'
                    : language === 'pa'
                    ? 'ਉਦਾਹਰਣ (ਤੁਹਾਡਾ ਖੇਤ ਨਹੀਂ)'
                    : 'Sample Preview'}
                </span>
              )}
              <button
                type="button"
                onClick={handleResetSelection}
                className="min-h-[28px] px-2.5 py-0.5 rounded-full border border-line bg-surface-subtle hover:border-line-strong text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
              >
                {language === 'hi' ? 'हटाएं' : language === 'pa' ? 'ਹਟਾਓ' : 'Clear'}
              </button>
            </div>
          )}

          <span className="text-xs font-mono text-canopy dark:text-canopy-bright font-semibold whitespace-nowrap">
            {weather?.source || 'Open-Meteo / ECMWF'} · ICAR / PAU
          </span>
        </div>
      </div>

      {/* Selector Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
        <div className="min-w-0">
          <label htmlFor="agromet-district" className="block text-xs font-medium text-ink-muted mb-1">
            {language === 'hi' ? 'जिला चुनें (मौसम)' : language === 'pa' ? 'ਜ਼ਿਲ੍ਹਾ ਚੁਣੋ (ਮੌਸਮ)' : 'District (Weather)'}
          </label>
          <select
            id="agromet-district"
            data-testid="weather-district-select"
            value={selectedDistrict}
            onChange={(e) => {
              setSelectedDistrict(e.target.value);
              setIsSamplePreview(false);
            }}
            className="w-full min-h-[42px] text-xs sm:text-sm font-semibold px-3 py-2 rounded-xl border border-line bg-surface-subtle text-ink cursor-pointer"
          >
            <option value="">
              -- {language === 'hi' ? 'जिला चुनें' : language === 'pa' ? 'ਜ਼ਿਲ੍ਹਾ ਚੁਣੋ' : 'Select District'} --
            </option>
            {districtChoices.map((d) => (
              <option key={d.key} value={d.key}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label htmlFor="agromet-crop" className="block text-xs font-medium text-ink-muted mb-1">
            {language === 'hi' ? 'फसल चुनें (सलाह)' : language === 'pa' ? 'ਫ਼ਸਲ ਚੁਣੋ (ਸਲਾਹ)' : 'Crop (Stage Advisory)'}
          </label>
          <select
            id="agromet-crop"
            data-testid="weather-crop-select"
            value={selectedCrop}
            onChange={(e) => {
              setSelectedCrop(e.target.value);
              setIsSamplePreview(false);
            }}
            className="w-full min-h-[42px] text-xs sm:text-sm font-semibold px-3 py-2 rounded-xl border border-line bg-surface-subtle text-ink cursor-pointer"
          >
            <option value="">
              -- {language === 'hi' ? 'फसल चुनें' : language === 'pa' ? 'ਫ਼ਸਲ ਚੁਣੋ' : 'Select Crop'} --
            </option>
            <option value="WHEAT">{language === 'hi' ? 'गेहूं' : language === 'pa' ? 'ਕਣਕ' : 'Wheat'}</option>
            <option value="PADDY">{language === 'hi' ? 'धान' : language === 'pa' ? 'ਝੋਨਾ' : 'Paddy'}</option>
            <option value="MUSTARD">{language === 'hi' ? 'सरसों' : language === 'pa' ? 'ਸਰ੍ਹੋਂ' : 'Mustard'}</option>
            <option value="COTTON">{language === 'hi' ? 'कपास' : language === 'pa' ? 'ਕਪਾਹ' : 'Cotton'}</option>
            <option value="CUMIN">{language === 'hi' ? 'जीरा' : language === 'pa' ? 'ਜ਼ੀਰਾ' : 'Cumin'}</option>
          </select>
        </div>

        <div className="min-w-0">
          <label htmlFor="agromet-sowing-date" className="block text-xs font-medium text-ink-muted mb-1">
            {language === 'hi'
              ? 'बुवाई तिथि (DD/MM/YYYY)'
              : language === 'pa'
              ? 'ਬਿਜਾਈ ਤਾਰੀਖ (DD/MM/YYYY)'
              : 'Sowing Date'}
          </label>
          <input
            id="agromet-sowing-date"
            data-testid="weather-sowing-input"
            type="date"
            max={getIstDateIso(0)}
            value={sowingDate}
            onChange={(e) => {
              setSowingDate(e.target.value);
              setIsSamplePreview(false);
            }}
            className="w-full min-h-[42px] text-xs sm:text-sm font-semibold px-3 py-2 rounded-xl border border-line bg-surface-subtle text-ink cursor-pointer"
          />
        </div>
      </div>

      {/* Separated Section A: Live Weather Observation vs Section B: Crop-Stage Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3 border-t border-line lg:divide-x lg:divide-line w-full">
        {/* Left 6 Cols: Live Weather Observation + Forecast */}
        <div className="lg:col-span-6 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
            <span className="font-semibold text-ink">
              {language === 'hi'
                ? 'लाइव मौसम अवलोकन व पूर्वानुमान'
                : language === 'pa'
                ? 'ਲਾਈਵ ਮੌਸਮ ਅਤੇ 3-ਦਿਨਾਂ ਦੀ ਭਵਿੱਖਬਾਣੀ'
                : 'Live Weather Observation & 3-Day Forecast'}
            </span>
            {weather?.observedAt && (
              <span className="font-mono text-xs text-ink-muted tnum">
                {language === 'hi' ? 'दर्ज समय' : language === 'pa' ? 'ਦਰਜ ਸਮਾਂ' : 'Observed'}:{' '}
                {formatDateTimeIst(weather.observedAt, language)}
              </span>
            )}
          </div>

          {!selectedDistrict ? (
            <div className="p-4 rounded-2xl bg-surface-subtle/60 border border-dashed border-line space-y-2.5 text-xs">
              <p className="text-ink-muted leading-relaxed">
                {language === 'hi'
                  ? 'लाइव तापमान, वर्षा और हवा की जानकारी देखने के लिए ऊपर अपना जिला चुनें।'
                  : language === 'pa'
                  ? 'ਲਾਈਵ ਤਾਪਮਾਨ, ਮੀਂਹ ਅਤੇ ਹਵਾ ਦੀ ਜਾਣਕਾਰੀ ਵੇਖਣ ਲਈ ਉੱਪਰ ਆਪਣਾ ਜ਼ਿਲ੍ਹਾ ਚੁਣੋ।'
                  : 'Select your district above to load live weather observations and a 3-day agricultural forecast.'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {WEATHER_DISTRICT_OPTIONS.slice(0, 4).map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => {
                      setSelectedDistrict(d.key);
                      setIsSamplePreview(false);
                    }}
                    className="px-3 py-1.5 rounded-full bg-surface border border-line hover:border-canopy/50 text-xs font-medium text-ink cursor-pointer"
                  >
                    {language === 'hi' ? d.hi : language === 'pa' ? d.pa : d.en}
                  </button>
                ))}
              </div>
            </div>
          ) : !isOnline ? (
            <div className="p-3.5 rounded-2xl bg-surface-subtle border border-line text-xs text-ink-muted">
              {language === 'hi'
                ? 'ऑफ़लाइन मोड में लाइव मौसम जानकारी उपलब्ध नहीं है।'
                : language === 'pa'
                ? 'ਆਫ਼ਲਾਈਨ ਮੋਡ ਵਿੱਚ ਮੌਸਮ ਜਾਣਕਾਰੀ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।'
                : 'Weather observations are unavailable while offline.'}
            </div>
          ) : weatherLoading ? (
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-12 rounded-xl ms-shimmer border border-line" />
              ))}
            </div>
          ) : weatherRequestFailed || !weather || !weather.available ? (
            <div className="p-3.5 rounded-2xl bg-saffron-soft border border-saffron/30 text-xs text-saffron-ink dark:text-saffron space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <WarningCircle weight="fill" className="w-4 h-4 shrink-0" />
                <span>
                  {language === 'hi'
                    ? weather?.conditionLabelHi || 'लाइव मौसम डेटा अभी उपलब्ध नहीं है।'
                    : language === 'pa'
                    ? weather?.conditionLabelPa || 'ਲਾਈਵ ਮੌਸਮ ਡੇਟਾ ਇਸ ਵੇਲੇ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।'
                    : weather?.conditionLabelEn || 'Live weather observation currently unavailable.'}
                </span>
              </div>
              {weather?.errorMessage && <p className="text-xs opacity-90">{weather.errorMessage}</p>}
              <button
                type="button"
                onClick={() => void refetchWeather()}
                className="px-3 py-1 rounded-full bg-canopy text-white font-semibold cursor-pointer"
              >
                {language === 'hi' ? 'पुनः प्रयास करें' : language === 'pa' ? 'ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ' : 'Retry Weather Sync'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {weather.stale && (
                <p className="text-xs text-saffron-text font-medium">
                  {language === 'hi'
                    ? `अंतिम उपलब्ध मौसम डेटा दिखाया जा रहा है (${formatDateTimeIst(weather.observedAt, language)})`
                    : language === 'pa'
                    ? `ਆਖ਼ਰੀ ਉਪਲਬਧ ਮੌਸਮ ਡੇਟਾ (${formatDateTimeIst(weather.observedAt, language)})`
                    : `Stale weather notice: showing last available observation (${formatDateTimeIst(weather.observedAt, language)}).`}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-saffron-soft flex items-center justify-center shrink-0">
                    <Thermometer weight="duotone" className="w-4 h-4 text-saffron" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ink-muted">
                      {language === 'hi'
                        ? 'तापमान (अभी / सीमा)'
                        : language === 'pa'
                        ? 'ਤਾਪਮਾਨ (ਹੁਣ / ਰੇਂਜ)'
                        : 'Temp (Now / Range)'}
                    </div>
                    <div className="text-xs sm:text-sm font-bold font-mono tnum text-ink">
                      {weather.temperatureC !== null ? `${weather.temperatureC}°C` : '—'}
                      {weather.tempMinC !== null && weather.tempMaxC !== null
                        ? ` (${weather.tempMinC}–${weather.tempMaxC}°)`
                        : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-canopy-soft flex items-center justify-center shrink-0">
                    <Drop weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ink-muted">
                      {language === 'hi' ? 'नमी · वर्षा' : language === 'pa' ? 'ਨਮੀ · ਮੀਂਹ' : 'Humidity · Rain'}
                    </div>
                    <div className="text-xs sm:text-sm font-bold font-mono tnum text-ink">
                      {weather.relativeHumidity ?? '—'}% · {weather.rainfallMm ?? 0}{' '}
                      {language === 'hi' ? 'मिमी' : language === 'pa' ? 'ਮਿ.ਮੀ.' : 'mm'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                    <Wind weight="duotone" className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ink-muted">
                      {language === 'hi' ? 'हवा की गति' : language === 'pa' ? 'ਹਵਾ ਦੀ ਗਤੀ' : 'Wind Speed'}
                    </div>
                    <div className="text-xs sm:text-sm font-bold font-mono tnum text-ink">
                      {weather.windKmph ?? '—'} {language === 'hi' ? 'किमी/घंटा' : 'km/h'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-canopy-soft flex items-center justify-center shrink-0">
                    <CloudRain weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ink-muted">
                      {language === 'hi' ? 'मौसम स्थिति' : language === 'pa' ? 'ਮੌਸਮ ਹਾਲਤ' : 'Condition'}
                    </div>
                    <div className="text-xs font-bold text-ink truncate">{conditionText}</div>
                  </div>
                </div>
              </div>

              {weather.forecast.length > 0 && (
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line">
                  {weather.forecast.map((day) => (
                    <div key={day.date} className="p-2 rounded-xl bg-surface-subtle/60 border border-line text-xs">
                      <div className="font-medium text-ink-muted truncate">
                        {formatFarmerRelativeDate(day.date, language) || formatDayMonth(day.date, language)}
                      </div>
                      <div className="font-mono font-bold text-ink tnum">
                        {Math.round(day.tempMinC)}°–{Math.round(day.tempMaxC)}°C
                      </div>
                      <div className="text-canopy dark:text-canopy-bright font-mono tnum">
                        {day.rainfallMm.toFixed(1)}{' '}
                        {language === 'hi' ? 'मिमी वर्षा' : language === 'pa' ? 'ਮਿ.ਮੀ. ਮੀਂਹ' : 'mm rain'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right 6 Cols: Seasonal ICAR Crop-Stage Reference (Separated from Weather Telemetry) */}
        <div className="lg:col-span-6 lg:pl-5 pt-4 lg:pt-0 border-t lg:border-t-0 border-line flex flex-col justify-between gap-3.5 min-w-0">
          {!currentStage || das === null ? (
            <div className="flex flex-col justify-between h-full gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-canopy-soft text-canopy dark:text-canopy-bright flex items-center justify-center shrink-0">
                  <CalendarBlank weight="duotone" className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-canopy dark:text-canopy-bright">
                    {language === 'hi'
                      ? 'फसल अवस्था संदर्भ (ICAR / SAU)'
                      : language === 'pa'
                      ? 'ਫ਼ਸਲ ਅਵਸਥਾ ਸਲਾਹ (ICAR / PAU)'
                      : 'Crop-Stage Reference (ICAR / PAU)'}
                  </div>
                  <div className="font-display font-bold text-sm sm:text-base text-ink">
                    {language === 'hi'
                      ? 'आपकी फसल और बुवाई तिथि चुनें'
                      : language === 'pa'
                      ? 'ਆਪਣੀ ਫ਼ਸਲ ਤੇ ਬਿਜਾਈ ਤਾਰੀਖ ਚੁਣੋ'
                      : 'Select your crop and sowing date'}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-surface-subtle/60 border border-dashed border-line text-xs text-ink-muted leading-relaxed">
                {language === 'hi'
                  ? 'ऊपर अपनी फसल और बुवाई की तारीख भरने पर यहाँ वर्तमान अवस्था, सिंचाई व देखभाल के दिन अपने-आप दिखाई देंगे।'
                  : language === 'pa'
                  ? 'ਉੱਪਰ ਆਪਣੀ ਫ਼ਸਲ ਅਤੇ ਬਿਜਾਈ ਦੀ ਤਾਰੀਖ ਚੁਣਨ ਤੇ ਇੱਥੇ ਮੌਜੂਦਾ ਅਵਸਥਾ ਅਤੇ ਸਿੰਚਾਈ ਸਲਾਹ ਦਿਖਾਈ ਦੇਵੇਗੀ।'
                  : 'Choose your crop and sowing date above to see the current growth stage, irrigation schedule, and KVK-verified care notes.'}
              </div>

              <p className="text-xs text-ink-muted">
                {language === 'hi'
                  ? 'सामान्य कृषि संदर्भ — किसी भी रसायन के छिड़काव से पहले अपने नजदीकी कृषि विज्ञान केंद्र (KVK) से परामर्श लें।'
                  : language === 'pa'
                  ? 'ਆਮ ਖੇਤੀ ਸਲਾਹ — ਕਿਸੇ ਵੀ ਦਵਾਈ ਦੇ ਛਿੜਕਾਅ ਤੋਂ ਪਹਿਲਾਂ ਨੇੜਲੇ KVK ਨਾਲ ਸਲਾਹ ਜ਼ਰੂਰ ਕਰੋ।'
                  : 'General reference only — always consult your local Krishi Vigyan Kendra (KVK) before applying chemicals.'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-canopy text-white flex items-center justify-center shrink-0">
                    <Plant weight="duotone" className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-canopy dark:text-canopy-bright">
                      {language === 'hi'
                        ? 'फसल अवस्था संदर्भ (ICAR / SAU)'
                        : language === 'pa'
                        ? 'ਫ਼ਸਲ ਅਵਸਥਾ ਸਲਾਹ (ICAR / PAU)'
                        : 'Crop-Stage Reference (ICAR / PAU)'}
                    </div>
                    <div className="font-display font-bold text-sm sm:text-base text-ink truncate">
                      {language === 'hi'
                        ? currentStage.nameHi
                        : language === 'pa'
                        ? currentStage.namePa
                        : currentStage.nameEn}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold tnum text-canopy dark:text-canopy-bright whitespace-nowrap shrink-0">
                  {das} {language === 'hi' ? 'दिन (बुवाई बाद)' : language === 'pa' ? 'ਦਿਨ (ਬਿਜਾਈ ਬਾਅਦ)' : 'DAS'}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="w-full bg-surface-subtle h-2 rounded-full overflow-hidden flex gap-1">
                  {stages.map((st, i) => {
                    const isPast = das > st.maxDas;
                    const isCurrent = das >= st.minDas && das <= st.maxDas;
                    return (
                      <div
                        key={i}
                        className={`h-full rounded-full transition-colors duration-200 flex-1 ${
                          isCurrent ? 'bg-canopy-bright' : isPast ? 'bg-canopy/65' : 'bg-line'
                        }`}
                        title={`${language === 'hi' ? st.nameHi : language === 'pa' ? st.namePa : st.nameEn} (${st.minDas}–${st.maxDas})`}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between text-xs font-mono tnum text-ink-muted">
                  <span>{language === 'hi' ? 'बुवाई (दिन 0)' : language === 'pa' ? 'ਬਿਜਾਈ (ਦਿਨ 0)' : 'Day 0 (Sowing)'}</span>
                  <span>
                    {language === 'hi'
                      ? `कटाई (${stages[stages.length - 1]?.maxDas ?? 140} दिन)`
                      : language === 'pa'
                      ? `ਵਾਢੀ (${stages[stages.length - 1]?.maxDas ?? 140} ਦਿਨ)`
                      : `Harvest (${stages[stages.length - 1]?.maxDas ?? 140} DAS)`}
                  </span>
                </div>
              </div>

              <div className="pt-2.5 border-t border-line flex items-start gap-2.5 text-xs">
                {currentStage.irrigationNeeded ? (
                  <WarningCircle weight="fill" className="w-4 h-4 text-saffron shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle weight="fill" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p className="leading-relaxed text-ink font-medium">
                    {language === 'hi'
                      ? currentStage.criticalActionHi
                      : language === 'pa'
                      ? currentStage.criticalActionPa
                      : currentStage.criticalActionEn}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {language === 'hi'
                      ? 'सामान्य संदर्भ मात्र — किसी भी रसायन के छिड़काव से पहले अपने नजदीकी केवीके (KVK) से परामर्श अवश्य लें।'
                      : language === 'pa'
                      ? 'ਕੇਵਲ ਆਮ ਸਲਾਹ — ਕਿਸੇ ਵੀ ਦਵਾਈ ਦੇ ਛਿੜਕਾਅ ਤੋਂ ਪਹਿਲਾਂ ਨੇੜਲੇ KVK ਨਾਲ ਸੰਪਰਕ ਕਰੋ।'
                      : 'General reference only — always consult your local Krishi Vigyan Kendra (KVK) before applying chemicals.'}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
