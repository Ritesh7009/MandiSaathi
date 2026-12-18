import React, { useRef, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@astryxdesign/core/Card';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { useAnimatedLayout } from '@astryxdesign/core/hooks';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/apiClient';
import { useWebCmdPage } from '../services/webcmdBridge';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { GsapStaggerGrid } from '../components/ui/MotionPrimitives';
import {
  Bank,
  MagnifyingGlass,
  CheckCircle,
  FileText,
  ListChecks,
  ArrowSquareOut,
  ShieldCheck,
  CalendarCheck,
  X,
} from '@phosphor-icons/react';
import { GovernmentScheme } from '../types';

/**
 * Normalizes stored multiline database strings (converting literal "\n" escapes to real newlines)
 * and cleans redundant list prefixes so documents and steps render crisply without raw tokens.
 */
const parseMultilineItems = (raw?: string | null, stripNumbers = false): string[] => {
  if (!raw) return [];
  return raw
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .split('\n')
    .map((line) => {
      let cleaned = line.trim().replace(/^[•\-*]\s*/, '');
      if (stripNumbers) {
        cleaned = cleaned.replace(/^\d+[.)]\s*/, '');
      }
      return cleaned.trim();
    })
    .filter(Boolean);
};

const isSafeHttpUrl = (url?: string | null): boolean => {
  if (!url) return false;
  return url.startsWith('https://') || url.startsWith('http://');
};

export const GovernmentSchemes: React.FC = () => {
  const { language, t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedCategory, setSelectedCategory] = useState<string>(() => searchParams.get('category') || '');
  const [searchTerm, setSearchTerm] = useState<string>(() => searchParams.get('search') || '');
  const listContainerRef = useRef<HTMLDivElement>(null);
  const animatedLayout = useAnimatedLayout({ containerRef: listContainerRef });

  const categories = [
    { code: '', label: t('allCategories') },
    { code: 'INCOME_SUPPORT', label: t('catIncome') },
    { code: 'CROP_INSURANCE', label: t('catInsurance') },
    { code: 'CREDIT', label: t('catCredit') },
    { code: 'MARKET_ACCESS', label: t('catMarket') },
    { code: 'SOIL_NUTRIENTS', label: t('catSoil') },
    { code: 'IRRIGATION_ENERGY', label: language === 'hi' ? 'सिंचाई व सोलर' : language === 'pa' ? 'ਸਿੰਚਾਈ ਤੇ ਸੋਲਰ' : 'Irrigation & Solar' },
    { code: 'INFRASTRUCTURE', label: language === 'hi' ? 'कृषि इंफ्रास्ट्रक्चर' : language === 'pa' ? 'ਖੇਤੀ ਢਾਂਚਾ' : 'Infrastructure' },
    { code: 'ORGANIC_FARMING', label: language === 'hi' ? 'जैविक खेती' : language === 'pa' ? 'ਜੈਵਿਕ ਖੇਤੀ' : 'Organic Farming' },
    { code: 'PRICE_SUPPORT', label: language === 'hi' ? 'MSP व मूल्य सहायता' : language === 'pa' ? 'MSP ਸਹਾਇਤਾ' : 'MSP & Price Support' },
    { code: 'COLLECTIVES', label: language === 'hi' ? 'FPO किसान समूह' : language === 'pa' ? 'FPO ਕਿਸਾਨ ਸਮੂਹ' : 'FPO Collectives' },
  ];

  const categoryLabelMap: Record<string, string> = {
    INCOME_SUPPORT: t('catIncome'),
    CROP_INSURANCE: t('catInsurance'),
    SOIL_NUTRIENTS: t('catSoil'),
    MARKET_ACCESS: t('catMarket'),
    CREDIT: t('catCredit'),
    IRRIGATION_ENERGY: language === 'hi' ? 'सिंचाई व सोलर' : language === 'pa' ? 'ਸਿੰਚਾਈ ਤੇ ਸੋਲਰ' : 'Irrigation & Solar',
    INFRASTRUCTURE: language === 'hi' ? 'कृषि इंफ्रास्ट्रक्चर' : language === 'pa' ? 'ਖੇਤੀ ਢਾਂਚਾ' : 'Infrastructure',
    ORGANIC_FARMING: language === 'hi' ? 'जैविक खेती' : language === 'pa' ? 'ਜੈਵਿਕ ਖੇਤੀ' : 'Organic Farming',
    PRICE_SUPPORT: language === 'hi' ? 'MSP व मूल्य सहायता' : language === 'pa' ? 'MSP ਸਹਾਇਤਾ' : 'MSP & Price Support',
    COLLECTIVES: language === 'hi' ? 'FPO किसान समूह' : language === 'pa' ? 'FPO ਕਿਸਾਨ ਸਮੂਹ' : 'FPO Collectives',
  };

  const {
    data: schemes = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['governmentSchemes', selectedCategory, searchTerm],
    queryFn: () =>
      api.getSchemes(selectedCategory || undefined, searchTerm.trim() || undefined),
    staleTime: 120000,
  });

  const getLocalizedField = (
    en: string | null | undefined,
    hi: string | null | undefined,
    pa: string | null | undefined
  ): string => {
    if (language === 'hi') return hi || en || '';
    if (language === 'pa') return pa || hi || en || '';
    return en || '';
  };

  const getSchemeName = (s: GovernmentScheme) =>
    getLocalizedField(s.nameEn, s.nameHi, s.namePa);
  const getSchemeDescription = (s: GovernmentScheme) =>
    getLocalizedField(s.descriptionEn, s.descriptionHi, s.descriptionPa);
  const getSchemeEligibility = (s: GovernmentScheme) =>
    getLocalizedField(s.eligibilityEn, s.eligibilityHi, s.eligibilityPa);
  const getSchemeDocuments = (s: GovernmentScheme) =>
    getLocalizedField(s.documentsEn, s.documentsHi, s.documentsPa);
  const getSchemeSteps = (s: GovernmentScheme) =>
    getLocalizedField(s.applicationStepsEn, s.applicationStepsHi, s.applicationStepsPa);

  const countLabel =
    language === 'hi'
      ? 'योजनाएं उपलब्ध'
      : language === 'pa'
      ? 'ਸਕੀਮਾਂ ਉਪਲਬਧ'
      : 'Schemes Indexed';

  const overviewHeading =
    language === 'hi'
      ? 'योजना विवरण'
      : language === 'pa'
      ? 'ਸਕੀਮ ਵੇਰਵਾ'
      : 'Scheme Overview';

  const emptyHeadline =
    language === 'hi'
      ? 'इस खोज या श्रेणी में कोई योजना नहीं मिली'
      : language === 'pa'
      ? 'ਇਸ ਖੋਜ ਜਾਂ ਸ਼੍ਰੇਣੀ ਵਿੱਚ ਕੋਈ ਸਕੀਮ ਨਹੀਂ ਮਿਲੀ'
      : 'No welfare schemes match your current search';

  const emptyHint =
    language === 'hi'
      ? 'कृपया खोज शब्द बदलें या सभी श्रेणियों का चयन करें।'
      : language === 'pa'
      ? 'ਕਿਰਪਾ ਕਰਕੇ ਖੋਜ ਸ਼ਬਦ ਬਦਲੋ ਜਾਂ ਸਾਰੀਆਂ ਸ਼੍ਰੇਣੀਆਂ ਚੁਣੋ।'
      : 'Try clearing the search query or switching back to all categories.';

  const officialDisclaimer =
    language === 'hi'
      ? 'मंडी साथी एक स्वतंत्र सूचना मंच है। योजना की पात्रता और आवेदन आधिकारिक सरकारी पोर्टल (gov.in / nic.in) पर ही पूर्ण किए जाते हैं।'
      : language === 'pa'
      ? 'ਮੰਡੀ ਸਾਥੀ ਇੱਕ ਸੁਤੰਤਰ ਜਾਣਕਾਰੀ ਪਲੇਟਫਾਰਮ ਹੈ। ਸਕੀਮ ਦੀ ਯੋਗਤਾ ਅਤੇ ਅਰਜ਼ੀ ਅਧਿਕਾਰਤ ਸਰਕਾਰੀ ਪੋਰਟਲ (gov.in / nic.in) ਉੱਤੇ ਹੀ ਪੂਰੀ ਕੀਤੀ ਜਾਂਦੀ ਹੈ।'
      : 'MandiSaathi is an independent informational directory, not a government portal. Applications must be completed on official .gov.in / .nic.in portals.';

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (selectedCategory) next.set('category', selectedCategory);
    else next.delete('category');
    if (searchTerm.trim()) next.set('search', searchTerm.trim());
    else next.delete('search');
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [selectedCategory, searchTerm, searchParams, setSearchParams]);

  useWebCmdPage({
    page: 'schemes',
    path: '/schemes',
    title: 'Government Welfare Schemes',
    state: {
      selectedCategory,
      searchTerm,
      schemeCount: schemes.length,
    },
    selectors: {
      searchInput: '[data-testid="schemes-search-input"]',
      resetButton: '[data-testid="schemes-reset-button"]',
    },
    tools: [
      {
        name: 'search_government_schemes',
        description: 'Filter verified Indian agricultural welfare schemes by category or search term.',
        inputSchema: {
          type: 'object',
          properties: {
            category: { type: 'string' },
            search: { type: 'string' },
          },
        },
        execute: ({ category, search }) => {
          if (typeof category === 'string') setSelectedCategory(category);
          if (typeof search === 'string') setSearchTerm(search);
          return {
            selectedCategory: typeof category === 'string' ? category : selectedCategory,
            searchTerm: typeof search === 'string' ? search : searchTerm,
          };
        },
      },
      {
        name: 'list_visible_schemes',
        description: 'Return all currently matching Indian agricultural welfare schemes and official links.',
        inputSchema: { type: 'object', properties: {} },
        annotations: { readOnlyHint: true },
        execute: () => ({
          count: schemes.length,
          schemes: schemes.map((s) => ({
            code: s.code,
            name: getSchemeName(s),
            category: s.category,
            officialUrl: s.officialUrl,
          })),
        }),
      },
    ],
  });

  return (
    <div className="space-y-6 pb-8">
      {/* Editorial Masthead */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-1">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-canopy dark:text-canopy-bright">
            {t('moreSchemesBadge')} · Welfare &amp; Subsidy Directory
          </p>
          <h1 className="font-display font-semibold text-2xl sm:text-3xl text-ink tracking-tight">
            {t('schemesTitle')}
          </h1>
          <p className="text-sm text-ink-muted max-w-2xl leading-relaxed">
            {t('schemesSubtitle')}
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs font-mono tnum text-ink-muted shrink-0">
          <ShieldCheck weight="fill" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
          <span>{schemes.length} {countLabel}</span>
        </div>
      </section>

      {/* Search & Category Filter Card */}
      <Card padding={5} className="bg-surface">
        <div className="space-y-4">
          <div data-testid="schemes-search-input">
            <TextInput
              label={t('searchSchemesPlaceholder')}
              isLabelHidden
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder={t('searchSchemesPlaceholder')}
              startIcon={<MagnifyingGlass weight="bold" className="w-4 h-4" />}
              hasClear
              size="lg"
              width="100%"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('allCategories')}>
            {categories.map((cat) => {
              const active = selectedCategory === cat.code;
              return (
                <button
                  key={cat.code || 'ALL'}
                  type="button"
                  data-testid={`schemes-category-${cat.code || 'ALL'}`}
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(cat.code)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
                    active
                      ? 'bg-canopy text-white border-canopy'
                      : 'bg-surface-subtle text-ink-muted border-line hover:text-ink hover:border-line-strong'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Schemes Accordion Ledger */}
      {isLoading ? (
        <LoadingSpinner message={t('loading')} />
      ) : isError ? (
        <ErrorMessage
          message={(error as Error)?.message || t('error')}
          onRetry={() => refetch()}
        />
      ) : schemes.length === 0 ? (
        <Card padding={6} className="bg-surface">
          <EmptyState
            icon={<Bank weight="duotone" className="w-10 h-10 text-ink-muted" />}
            title={emptyHeadline}
            description={emptyHint}
            actions={
              (selectedCategory || searchTerm) ? (
                <div data-testid="schemes-reset-button">
                  <Button
                    label={t('filterReset')}
                    variant="primary"
                    icon={<X weight="bold" className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setSelectedCategory('');
                      setSearchTerm('');
                    }}
                  />
                </div>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div ref={listContainerRef}>
          <GsapStaggerGrid
            depKey={`${selectedCategory}-${searchTerm}-${schemes.length}`}
            className="space-y-3"
          >
            {schemes.map((scheme) => {
              const descLines = parseMultilineItems(getSchemeDescription(scheme));
              const remainingDescLines = descLines.slice(1);
              const eligibilityLines = parseMultilineItems(getSchemeEligibility(scheme));
              const documentLines = parseMultilineItems(getSchemeDocuments(scheme));
              const stepLines = parseMultilineItems(getSchemeSteps(scheme), true);

              return (
                <Card
                  key={scheme.id}
                  padding={4}
                  className="gs-stagger-item bg-surface"
                  data-testid={`scheme-card-${scheme.code}`}
                >
                  <Collapsible
                    defaultIsOpen={false}
                    animatedLayout={animatedLayout}
                    trigger={
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left pr-2 w-full">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="font-display font-semibold text-base text-ink">
                              {getSchemeName(scheme)}
                            </span>
                            <span className="text-xs font-medium text-canopy dark:text-canopy-bright">
                              · {categoryLabelMap[scheme.category] || scheme.category}
                            </span>
                          </div>
                          <p className="text-sm text-ink-muted leading-relaxed">
                            {descLines[0] || getSchemeDescription(scheme)}
                          </p>
                        </div>
                      </div>
                    }
                  >
                    <div className="pt-4 space-y-5">
                      <Divider />

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Overview & Eligibility */}
                        <div className="space-y-4">
                          {remainingDescLines.length > 0 && (
                            <>
                              <div className="space-y-1.5">
                                <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
                                  <Bank weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                                  <span>{overviewHeading}</span>
                                </h4>
                                <div className="space-y-1.5 text-sm text-ink-muted leading-relaxed">
                                  {remainingDescLines.map((line, i) => (
                                    <p key={i}>{line}</p>
                                  ))}
                                </div>
                              </div>

                              <Divider />
                            </>
                          )}

                          <div className="space-y-2">
                            <h4 className="text-xs font-semibold text-canopy dark:text-canopy-bright flex items-center gap-1.5">
                              <CheckCircle weight="duotone" className="w-4 h-4" />
                              <span>{t('schemeEligibility')}</span>
                            </h4>
                            <ul className="space-y-1.5 text-xs text-ink leading-relaxed list-disc pl-4 marker:text-canopy">
                              {eligibilityLines.map((item, i) => (
                                <li key={i}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        {/* Required Documents */}
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-saffron-text flex items-center gap-1.5">
                            <FileText weight="duotone" className="w-4 h-4" />
                            <span>{t('schemeDocuments')}</span>
                          </h4>
                          <ul className="divide-y divide-line text-xs text-ink leading-relaxed">
                            {documentLines.map((doc, i) => (
                              <li key={i} className="flex items-start gap-2.5 py-2 first:pt-0">
                                <CheckCircle
                                  weight="fill"
                                  className="w-3.5 h-3.5 text-canopy dark:text-canopy-bright mt-0.5 shrink-0"
                                />
                                <span>{doc}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {/* Application Steps */}
                      {stepLines.length > 0 && (
                        <div className="pt-4 border-t border-line space-y-2.5">
                          <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
                            <ListChecks weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                            <span>{t('schemeApplication')}</span>
                          </h4>
                          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                            {stepLines.map((step, i) => (
                              <li
                                key={i}
                                className="flex items-start gap-2.5 text-xs text-ink leading-relaxed"
                              >
                                <span className="font-mono tnum text-xs font-bold text-canopy dark:text-canopy-bright shrink-0">
                                  {String(i + 1).padStart(2, '0')}.
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {/* Verification Footer & Official Portal Button */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-line">
                        <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                          <CalendarCheck weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
                          <span>
                            {t('verifiedOn')}:{' '}
                            <span className="font-mono tnum font-medium text-ink">
                              {scheme.verifiedDate}
                            </span>
                          </span>
                        </div>

                        {scheme.officialUrl && isSafeHttpUrl(scheme.officialUrl) && (
                          <Button
                            label={t('officialPortalBtn')}
                            variant="primary"
                            size="md"
                            href={scheme.officialUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            endContent={<ArrowSquareOut weight="bold" className="w-3.5 h-3.5" />}
                          />
                        )}
                      </div>
                    </div>
                  </Collapsible>
                </Card>
              );
            })}
          </GsapStaggerGrid>
        </div>
      )}

      {/* Official Provenance Banner */}
      <Banner status="info" collapsible={false} title={officialDisclaimer} />
    </div>
  );
};
