import React, { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CommandPalette } from '@astryxdesign/core/CommandPalette';
import { createStaticSource, type SearchableItem } from '@astryxdesign/core/Typeahead';
import { Badge } from '@astryxdesign/core/Badge';
import {
  Compass,
  CurrencyInr,
  Scales,
  Bank,
  ClipboardText,
  SlidersHorizontal,
  Moon,
  Sun,
  House,
  SquaresFour,
  MapPin,
} from '@phosphor-icons/react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/apiClient';
import { INDIAN_CROPS } from '../data/indianCrops';

interface AgrarianCommandAux {
  group: string;
  subtitle: string;
  aliases: string[];
  action: 'navigate' | 'toggle-theme';
  target?: string;
  badge?: string;
  iconKey:
    | 'home'
    | 'prices'
    | 'compare'
    | 'schemes'
    | 'complaints'
    | 'more'
    | 'settings'
    | 'commodity'
    | 'mandi'
    | 'theme';
}

type AgrarianCommandItem = SearchableItem<AgrarianCommandAux>;

interface AgrarianCommandPaletteProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AgrarianCommandPalette: React.FC<AgrarianCommandPaletteProps> = ({
  isOpen,
  onOpenChange,
}) => {
  const navigate = useNavigate();
  const { language, t, getCommodityName, getMandiName } = useLanguage();
  const { theme, toggleTheme } = useTheme();

  const { data: commodities = [] } = useQuery({
    queryKey: ['commoditiesList'],
    queryFn: () => api.getCommodities(),
    staleTime: 120000,
  });

  const { data: mandis = [] } = useQuery({
    queryKey: ['allMandisList'],
    queryFn: () => api.getMandis(),
    staleTime: 120000,
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!isOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onOpenChange]);

  const commands = useMemo<AgrarianCommandItem[]>(() => {
    const navGroup =
      language === 'hi' ? 'मुख्य पृष्ठ (Workspaces)' : language === 'pa' ? 'ਮੁੱਖ ਪੰਨੇ' : 'Workspaces';
    const priceGroup =
      language === 'hi' ? 'ताज़ा मंडी भाव खोजें' : language === 'pa' ? 'ਮੰਡੀ ਭਾਅ ਖੋਜ' : 'APMC Commodity Rates';
    const mandiGroup =
      language === 'hi'
        ? `एपीएमसी मंडियाँ (${mandis.length || 105})`
        : language === 'pa'
        ? `ਏ.ਪੀ.ਐਮ.ਸੀ. ਮੰਡੀਆਂ (${mandis.length || 105})`
        : `APMC Mandis (${mandis.length || 105})`;
    const compareGroup =
      language === 'hi' ? 'मंडी भाव तुलना' : language === 'pa' ? 'ਮੰਡੀ ਤੁਲਨਾ' : 'Mandi Corridors';
    const totalCropCount = Math.max(INDIAN_CROPS.length, commodities.length);
    const encyclopediaGroup =
      language === 'hi'
        ? `भारतीय फसल ज्ञानकोश (${totalCropCount} फसलें)`
        : language === 'pa'
        ? `ਭਾਰਤੀ ਫ਼ਸਲ ਗਿਆਨਕੋਸ਼ (${totalCropCount})`
        : `Indian Crop Encyclopedia (${totalCropCount})`;
    const prefGroup =
      language === 'hi' ? 'प्रदर्शन एवं प्राथमिकताएं' : language === 'pa' ? 'ਪਸੰਦਾਂ' : 'Appearance & Controls';

    const routes: AgrarianCommandItem[] = [
      {
        id: 'route:/',
        label: t('navHome'),
        auxiliaryData: {
          group: navGroup,
          subtitle: language === 'hi' ? 'वॉइस मंडी सहायक एवं आज के प्रमुख भाव' : 'Voice assistant & daily market pulse',
          aliases: ['home', 'voice', 'ai', 'mic', 'आवाज़', 'होम'],
          action: 'navigate',
          target: '/',
          badge: 'VOICE',
          iconKey: 'home',
        },
      },
      {
        id: 'route:/prices',
        label: t('navPrices'),
        auxiliaryData: {
          group: navGroup,
          subtitle: language === 'hi' ? 'राज्य एवं ज़िले के अनुसार मंडी दर तालिका' : 'Sortable APMC ledger & offline snapshot',
          aliases: ['prices', 'mandi', 'rates', 'bhav', 'भाव', 'दाम', 'ਭਾਅ'],
          action: 'navigate',
          target: '/prices',
          badge: 'APMC',
          iconKey: 'prices',
        },
      },
      {
        id: 'route:/compare',
        label: t('navCompare'),
        auxiliaryData: {
          group: navGroup,
          subtitle: language === 'hi' ? 'परिवहन भाड़े के साथ शुद्ध लाभ कैलकुलेटर' : 'Single-variety parity & freight corridor solver',
          aliases: ['compare', 'arbitrage', 'freight', 'net', 'तुलना', 'लाभ'],
          action: 'navigate',
          target: '/compare',
          badge: 'SPREAD',
          iconKey: 'compare',
        },
      },
      {
        id: 'route:/crops',
        label: language === 'hi' ? 'अखिल भारतीय फसल ज्ञानकोश' : language === 'pa' ? 'ਆਲ ਇੰਡੀਆ ਫ਼ਸਲ ਗਿਆਨਕੋਸ਼' : 'All-India Crop Encyclopedia',
        auxiliaryData: {
          group: navGroup,
          subtitle:
            language === 'hi'
              ? `भारत की ${totalCropCount} प्रमुख व लाइव फसलों की किस्में, बुवाई, सिंचाई व रोग सलाह`
              : `Complete agronomic dossiers & live rates for ${totalCropCount} Indian crops`,
          aliases: ['crops', 'encyclopedia', 'farming', 'guide', 'फसलें', 'ज्ञानकोश', 'ਫ਼ਸਲਾਂ'],
          action: 'navigate',
          target: '/crops',
          badge: `${totalCropCount} CROPS`,
          iconKey: 'commodity',
        },
      },
      {
        id: 'route:/schemes',
        label: t('navSchemes'),
        auxiliaryData: {
          group: navGroup,
          subtitle: 'PM-KISAN · PMFBY · Soil Health Card · e-NAM · KCC',
          aliases: ['schemes', 'yojana', 'kisan', 'pmfby', 'subsidy', 'योजना', 'सब्सिडी'],
          action: 'navigate',
          target: '/schemes',
          badge: 'WELFARE',
          iconKey: 'schemes',
        },
      },
      {
        id: 'route:/complaints',
        label: t('navComplaints'),
        auxiliaryData: {
          group: navGroup,
          subtitle: language === 'hi' ? 'तौल गड़बड़ी, नमी या भुगतान शिकायत दर्ज करें / ट्रैक करें' : 'Record APMC grievance & verify tracking token',
          aliases: ['complaint', 'grievance', 'track', 'token', 'शिकायत', 'तौल'],
          action: 'navigate',
          target: '/complaints',
          badge: 'DESK',
          iconKey: 'complaints',
        },
      },
      {
        id: 'route:/more',
        label: t('navMore'),
        auxiliaryData: {
          group: navGroup,
          subtitle: language === 'hi' ? 'ऑफ़लाइन कैशे, योजना निर्देशिका एवं जानकारी' : 'Service directory & IndexedDB offline inspection',
          aliases: ['more', 'offline', 'directory', 'cache', 'और'],
          action: 'navigate',
          target: '/more',
          iconKey: 'more',
        },
      },
      {
        id: 'route:/settings',
        label: t('navSettings'),
        auxiliaryData: {
          group: navGroup,
          subtitle: language === 'hi' ? '10 भारतीय भाषाएं, फ़ॉन्ट आकार एवं डार्क/लाइट थीम' : '10 Indic scripts, text scale & display contrast',
          aliases: ['settings', 'language', 'theme', 'hindi', 'punjabi', 'tamil', 'भाषा', 'सेटिंग्स'],
          action: 'navigate',
          target: '/settings',
          badge: '10 LANG',
          iconKey: 'settings',
        },
      },
    ];

    const commodityItems: AgrarianCommandItem[] = commodities.map((c) => {
      const labelName = getCommodityName(c.code, c.nameEn);
      return {
        id: `price:${c.code}`,
        label: `${labelName} · ${t('navPrices')}`,
        auxiliaryData: {
          group: priceGroup,
          subtitle: `${c.nameEn} · ${c.category} · ${c.defaultUnit}`,
          aliases: [c.code.toLowerCase(), c.nameEn.toLowerCase(), c.nameHi, c.namePa || '', c.category.toLowerCase(), 'price', 'rate'],
          action: 'navigate',
          target: `/prices?commodity=${encodeURIComponent(c.code)}`,
          badge: 'RATE',
          iconKey: 'commodity',
        },
      };
    });

    const mandiItems: AgrarianCommandItem[] = mandis.map((m) => {
      const labelName = getMandiName(m.code, m.nameEn);
      return {
        id: `mandi:${m.code}`,
        label: labelName,
        auxiliaryData: {
          group: mandiGroup,
          subtitle: `${m.district}, ${m.state}`,
          aliases: [m.code.toLowerCase(), m.nameEn.toLowerCase(), m.nameHi, m.namePa || '', m.district.toLowerCase(), m.state.toLowerCase(), 'mandi', 'apmc'],
          action: 'navigate',
          target: `/prices?mandi=${encodeURIComponent(m.code)}`,
          badge: m.state.slice(0, 12),
          iconKey: 'mandi',
        },
      };
    });

    const compareItems: AgrarianCommandItem[] = commodities.slice(0, 8).map((c) => ({
      id: `compare:${c.code}`,
      label: `${getCommodityName(c.code, c.nameEn)} · ${t('navCompare')}`,
      auxiliaryData: {
        group: compareGroup,
        subtitle:
          language === 'hi'
            ? `${c.nameHi} की सभी मंडियों में तुलना देखें`
            : `Compare inter-mandi prices for ${c.nameEn}`,
        aliases: [c.code.toLowerCase(), c.nameEn.toLowerCase(), c.nameHi, 'compare', 'corridor'],
        action: 'navigate',
        target: `/compare?commodity=${encodeURIComponent(c.code)}`,
        badge: 'COMPARE',
        iconKey: 'compare',
      },
    }));

    const knownCropKeys = new Set(
      INDIAN_CROPS.flatMap((c) => [c.id.toUpperCase(), c.nameEn.toLowerCase()]),
    );
    const dynamicLiveCropItems: AgrarianCommandItem[] = commodities
      .filter((c) => !knownCropKeys.has(c.code.toUpperCase()) && !knownCropKeys.has(c.nameEn.toLowerCase()))
      .map((c) => ({
        id: `crop-dossier:${c.code}`,
        label: language === 'hi' && c.nameHi ? `${c.nameHi} (${c.nameEn})` : c.nameEn,
        auxiliaryData: {
          group: encyclopediaGroup,
          subtitle: `${c.category} · Live Agmarknet · ${c.defaultUnit}`,
          aliases: [c.code.toLowerCase(), c.nameEn.toLowerCase(), c.nameHi || '', 'live', 'agmarknet'],
          action: 'navigate' as const,
          target: `/crops?crop=${encodeURIComponent(c.code)}`,
          badge: 'LIVE AGMARKNET',
          iconKey: 'commodity' as const,
        },
      }));

    const cropEncyclopediaItems: AgrarianCommandItem[] = [
      ...INDIAN_CROPS.map((crop) => ({
        id: `crop-dossier:${crop.id}`,
        label: language === 'hi' ? `${crop.nameHi} (${crop.nameEn})` : language === 'pa' ? `${crop.namePa} (${crop.nameEn})` : crop.nameEn,
        auxiliaryData: {
          group: encyclopediaGroup,
          subtitle: `${crop.category} · ${crop.season} · ${crop.majorStates.slice(0, 3).join(', ')}`,
          aliases: [
            crop.nameEn.toLowerCase(),
            crop.nameHi,
            crop.namePa,
            crop.category.toLowerCase(),
            crop.season.toLowerCase(),
            ...crop.majorStates.map((s) => s.toLowerCase()),
          ],
          action: 'navigate' as const,
          target: `/crops?crop=${encodeURIComponent(crop.id)}`,
          badge: crop.season.toUpperCase(),
          iconKey: 'commodity' as const,
        },
      })),
      ...dynamicLiveCropItems,
    ];

    const displayItems: AgrarianCommandItem[] = [
      {
        id: 'action:toggle-theme',
        label:
          theme === 'dark'
            ? language === 'hi'
              ? 'लाइट मोड (Mineral Daylight) चालू करें'
              : 'Switch to Mineral Daylight (Light Mode)'
            : language === 'hi'
            ? 'डार्क मोड (Obsidian) चालू करें'
            : 'Switch to Obsidian Dark Mode',
        auxiliaryData: {
          group: prefGroup,
          subtitle: language === 'hi' ? 'तुरंत रंग थीम बदलें' : 'Toggle high-contrast sunlight or night workspace',
          aliases: ['dark', 'light', 'theme', 'mode', 'थीम'],
          action: 'toggle-theme',
          badge: theme === 'dark' ? 'LIGHT' : 'DARK',
          iconKey: 'theme',
        },
      },
    ];

    return [...routes, ...commodityItems, ...mandiItems, ...compareItems, ...cropEncyclopediaItems, ...displayItems];
  }, [language, t, theme, commodities, mandis, getCommodityName, getMandiName]);

  const searchSource = useMemo(
    () =>
      createStaticSource(commands, {
        keywords: (item) => item.auxiliaryData?.aliases ?? [],
      }),
    [commands]
  );

  const handleValueChange = (selectedId: string) => {
    const match = commands.find((item) => item.id === selectedId);
    if (!match?.auxiliaryData) return;

    if (match.auxiliaryData.action === 'toggle-theme') {
      toggleTheme();
      onOpenChange(false);
      return;
    }

    if (match.auxiliaryData.target) {
      navigate(match.auxiliaryData.target);
      onOpenChange(false);
    }
  };

  const renderGlyph = (key?: AgrarianCommandAux['iconKey']) => {
    switch (key) {
      case 'home':
        return <House weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />;
      case 'prices':
      case 'commodity':
        return <CurrencyInr weight="bold" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />;
      case 'mandi':
        return <MapPin weight="duotone" className="w-4 h-4 text-saffron shrink-0" />;
      case 'compare':
        return <Scales weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />;
      case 'schemes':
        return <Bank weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />;
      case 'complaints':
        return <ClipboardText weight="duotone" className="w-4 h-4 text-saffron-text shrink-0" />;
      case 'more':
        return <SquaresFour weight="duotone" className="w-4 h-4 text-ink-muted shrink-0" />;
      case 'settings':
        return <SlidersHorizontal weight="duotone" className="w-4 h-4 text-ink-muted shrink-0" />;
      case 'theme':
        return theme === 'dark' ? (
          <Sun weight="duotone" className="w-4 h-4 text-saffron-text shrink-0" />
        ) : (
          <Moon weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
        );
      default:
        return <Compass weight="duotone" className="w-4 h-4 text-ink-muted shrink-0" />;
    }
  };

  return (
    <CommandPalette
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      searchSource={searchSource}
      onValueChange={handleValueChange}
      label={language === 'hi' ? 'मंडी साथी त्वरित खोज' : 'MandiSaathi Quick Search'}
      emptySearchText={
        language === 'hi'
          ? 'कोई मिलान नहीं मिला · फसल, मंडी या सेवा का नाम टाइप करें।'
          : 'No matching mandi, crop, workspace, or service.'
      }
      renderItem={(item) => (
        <div className="flex items-center justify-between gap-3 w-full py-0.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-surface-subtle border border-line flex items-center justify-center shrink-0">
              {renderGlyph(item.auxiliaryData?.iconKey)}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-ink truncate">{item.label}</div>
              {item.auxiliaryData?.subtitle && (
                <div className="text-xs text-ink-muted truncate">{item.auxiliaryData.subtitle}</div>
              )}
            </div>
          </div>
          {item.auxiliaryData?.badge && (
            <Badge label={item.auxiliaryData.badge} variant="neutral" />
          )}
        </div>
      )}
    />
  );
};
