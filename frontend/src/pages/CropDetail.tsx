import React, { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Drop,
  Flask,
  Bug,
  Warehouse,
  TrendUp,
  SunHorizon,
  Thermometer,
  ArrowsLeftRight,
  Info,
} from '@phosphor-icons/react';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/apiClient';
import { useWebCmdPage } from '../services/webcmdBridge';
import { CropVisual } from '../components/ui/CropVisual';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { renderProvenanceBadge } from './PriceIntelligence';
import { formatFarmerRelativeDate, formatPriceUnit, localizeStateName } from '../utils/format';
import {
  buildCropCatalog,
  findCropProfile,
  type CropMarketStats,
} from '../data/indianCrops';
import { PriceRecord } from '../types';

export const CropDetail: React.FC = () => {
  const { cropId = '' } = useParams<{ cropId: string }>();
  const { language, t, getCommodityName, getMandiName } = useLanguage();

  const { data: commodities = [], isLoading: loadingCommodities } = useQuery({
    queryKey: ['encyclopediaCommodities'],
    queryFn: () => api.getCommodities(),
    staleTime: 120000,
  });

  const { data: allPrices = [] } = useQuery({
    queryKey: ['encyclopediaLivePrices'],
    queryFn: () => api.getPrices(undefined, undefined, { size: 500 }),
    staleTime: 120000,
  });

  const marketByCommodity = useMemo(() => {
    const map = new Map<string, CropMarketStats<PriceRecord>>();
    for (const rec of allPrices) {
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
  }, [allPrices]);

  const catalog = useMemo(
    () => buildCropCatalog(commodities, marketByCommodity),
    [commodities, marketByCommodity],
  );

  const crop = useMemo(() => findCropProfile(cropId, catalog), [cropId, catalog]);

  const { data: dedicatedPrices = [], isLoading: loadingCropPrices } = useQuery({
    queryKey: ['cropDetailLivePrices', crop?.commodityCode],
    queryFn: () =>
      crop?.commodityCode
        ? api.getPrices(crop.commodityCode, undefined, { size: 60 })
        : Promise.resolve([]),
    enabled: Boolean(crop?.commodityCode),
    staleTime: 60000,
  });

  const liveRows = useMemo(() => {
    const combined =
      dedicatedPrices.length > 0
        ? dedicatedPrices
        : crop?.commodityCode
        ? marketByCommodity.get(crop.commodityCode.toUpperCase())?.records ?? []
        : [];
    const seen = new Set<string>();
    return [...combined]
      .sort((a, b) => b.modalPrice - a.modalPrice)
      .filter((r) => {
        const key = `${r.mandiCode}|${r.variety || ''}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 8);
  }, [dedicatedPrices, crop?.commodityCode, marketByCommodity]);

  const primaryTitle = crop
    ? language === 'hi'
      ? crop.nameHi
      : language === 'pa'
      ? crop.namePa
      : crop.nameEn
    : '';

  // Prevent "Wheat — Wheat" duplicate labels when language is English or fallback matches primary
  const secondaryLabel = useMemo(() => {
    if (!crop) return '';
    if (language === 'en') {
      const extras = [crop.nameHi, crop.namePa].filter(
        (n) => n && n.trim().toLowerCase() !== primaryTitle.trim().toLowerCase(),
      );
      return extras.join(' · ');
    }
    return crop.nameEn && crop.nameEn.trim().toLowerCase() !== primaryTitle.trim().toLowerCase()
      ? crop.nameEn
      : '';
  }, [crop, language, primaryTitle]);

  useWebCmdPage({
    page: 'crop-detail',
    path: `/crops/${cropId}`,
    title: primaryTitle ? `${primaryTitle} · Crop Guide` : 'Crop Guide',
    state: { cropId, found: Boolean(crop), liveRowCount: liveRows.length },
    selectors: {},
    tools: [],
  });

  if (loadingCommodities && !crop) {
    return <LoadingSpinner message={t('loading')} />;
  }

  if (!crop) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="rounded-xl border border-line bg-surface p-6">
          <EmptyState
            title="Crop not found"
            description="We could not find an agronomic or market profile matching that crop name."
            actions={
              <Link to="/crops">
                <Button label="Back to Crop Directory" variant="primary" />
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const isCompleteAgronomy = crop.hasCompleteAgronomy !== false;

  return (
    <div className="space-y-6 pb-8 max-w-5xl mx-auto" data-testid={`crop-detail-${crop.id}`}>
      <div>
        <Link
          to="/crops"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-canopy dark:text-canopy-bright hover:underline py-1"
        >
          <ArrowLeft weight="bold" className="w-4 h-4" />
          <span>
            {language === 'hi'
              ? 'सभी फसलें देखें'
              : language === 'pa'
              ? 'ਸਾਰੀਆਂ ਫ਼ਸਲਾਂ ਵੇਖੋ'
              : 'All crops'}
          </span>
        </Link>
      </div>

      {/* Hero Card */}
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row gap-5 sm:items-center justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <CropVisual
              cropId={crop.id}
              commodityCode={crop.commodityCode}
              category={crop.category}
              alt={primaryTitle}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl"
            />
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap text-xs font-semibold text-canopy dark:text-canopy-bright">
                <span>{crop.category}</span>
                <span>·</span>
                <span>{crop.season}</span>
                {crop.durationDays && (
                  <>
                    <span>·</span>
                    <span className="text-ink-muted">{crop.durationDays}</span>
                  </>
                )}
              </div>

              <h1 className="font-display font-bold text-2xl sm:text-3xl text-ink tracking-tight">
                {primaryTitle}
              </h1>

              {(secondaryLabel || crop.scientificName) && (
                <p className="text-sm text-ink-muted">
                  {secondaryLabel}
                  {secondaryLabel && crop.scientificName ? ' · ' : ''}
                  {crop.scientificName && (
                    <span className="italic text-xs text-ink-muted">{crop.scientificName}</span>
                  )}
                </p>
              )}
            </div>
          </div>

          {crop.commodityCode && (
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <Link to={`/prices?commodity=${encodeURIComponent(crop.commodityCode)}`}>
                <Button
                  label={t('viewDetailedPrices')}
                  variant="primary"
                  size="md"
                  icon={<TrendUp weight="bold" className="w-4 h-4" />}
                />
              </Link>
              <Link to={`/compare?commodity=${encodeURIComponent(crop.commodityCode)}`}>
                <Button
                  label={t('compareNearbyMandis')}
                  variant="secondary"
                  size="md"
                  icon={<ArrowsLeftRight weight="bold" className="w-4 h-4" />}
                />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Live Reported APMC Rates for this Crop */}
      {crop.commodityCode && (
        <section className="rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-ink flex items-center gap-2">
              <TrendUp weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
              <span>
                {language === 'hi' ? 'ताज़ा मंडी भाव' : language === 'pa' ? 'ਮੰਡੀ ਭਾਅ' : 'Latest mandi prices'}
              </span>
            </h2>
            <span className="text-xs text-ink-muted tnum">
              {liveRows.length} {language === 'hi' ? 'मंडियाँ' : 'markets'}
            </span>
          </div>

          {loadingCropPrices && liveRows.length === 0 ? (
            <div className="p-4 text-sm text-ink-muted">{t('loading')}</div>
          ) : liveRows.length === 0 ? (
            <div className="p-4 text-sm text-ink-muted">
              No verified APMC filings currently available for {getCommodityName(crop.commodityCode, crop.nameEn)}.
            </div>
          ) : (
            <div className="divide-y divide-line">
              {liveRows.map((rec) => {
                const unitShort = formatPriceUnit(rec.unit, language, false);
                return (
                  <div
                    key={rec.id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-ink">
                        {getMandiName(rec.mandiCode, rec.mandiNameHi || rec.mandiNameEn)}
                        <span className="font-normal text-ink-muted ml-1.5">
                          ({rec.district}, {localizeStateName(rec.state, language)})
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-ink-muted mt-0.5 flex-wrap">
                        {rec.variety && <span>Variety: {rec.variety}</span>}
                        <span>·</span>
                        <span>{formatFarmerRelativeDate(rec.priceDate, language)}</span>
                        <span>·</span>
                        {renderProvenanceBadge(rec.provenanceType, rec.verified, t)}
                      </div>
                    </div>

                    <div className="text-left sm:text-right tnum shrink-0">
                      <div className="font-bold text-canopy dark:text-canopy-bright text-base">
                        ₹{rec.modalPrice.toLocaleString('en-IN')}
                        <span className="text-xs font-normal text-ink-muted">/{unitShort}</span>
                      </div>
                      <div className="text-xs text-ink-muted">
                        Range ₹{rec.minPrice.toLocaleString('en-IN')}–₹{rec.maxPrice.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Agronomic Guide vs Market-Only Honest Notice */}
      {isCompleteAgronomy ? (
        <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 divide-y divide-line text-sm">
          <div className="pb-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-ink">
                <Calendar weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                <span>Sowing &amp; Harvest Window</span>
              </div>
              <p className="text-ink-muted">
                <strong className="text-ink">Sow:</strong> {crop.sowingWindow}
              </p>
              <p className="text-ink-muted">
                <strong className="text-ink">Harvest:</strong> {crop.harvestWindow}
              </p>
              <p className="text-ink-muted">
                <strong className="text-ink">Seed Rate:</strong> {crop.seedRate}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-ink">
                <Thermometer weight="duotone" className="w-4 h-4 text-saffron-text" />
                <span>Soil &amp; Climate</span>
              </div>
              <p className="text-ink">{crop.soil}</p>
              <p className="text-ink-muted">
                <strong className="text-ink">Soil pH:</strong> {crop.phRange} ·{' '}
                <strong className="text-ink">Temperature:</strong> {crop.tempRange}
              </p>
            </div>
          </div>

          <div className="py-4 space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-ink">
              <SunHorizon weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
              <span>Recommended Varieties &amp; Producing Regions</span>
            </div>
            {crop.varieties.length > 0 && (
              <p className="text-canopy dark:text-canopy-bright font-semibold">
                {crop.varieties.join(' · ')}
              </p>
            )}
            {crop.majorStates.length > 0 && (
              <p className="text-ink-muted">
                <strong className="text-ink">Major States:</strong> {crop.majorStates.join(', ')}
              </p>
            )}
            {crop.keyMandis.length > 0 && (
              <p className="text-ink-muted">
                <strong className="text-ink">Key Mandis:</strong> {crop.keyMandis.join(' · ')}
              </p>
            )}
          </div>

          <div className="py-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-ink">
                <Drop weight="duotone" className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Irrigation Schedule</span>
              </div>
              <p className="text-ink-muted leading-relaxed">{crop.irrigation}</p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-ink">
                <Flask weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                <span>Fertilizer &amp; Soil Nutrition (NPK)</span>
              </div>
              <p className="text-ink-muted leading-relaxed">{crop.fertilizerNPK}</p>
            </div>
          </div>

          <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-saffron-text">
                <Bug weight="duotone" className="w-4 h-4" />
                <span>Pest, Disease &amp; Safety Guidance</span>
              </div>
              <p className="text-ink leading-relaxed">{crop.pestsAndDiseases}</p>
              <p className="text-xs text-ink-muted rounded-lg bg-surface-subtle border border-line px-3 py-2.5 leading-relaxed">
                {language === 'hi'
                  ? 'सुरक्षा निर्देश: कोई भी कीटनाशक छिड़काव करने से पहले स्थानीय कृषि विज्ञान केंद्र (KVK) से परामर्श लें और मृदा स्वास्थ्य कार्ड के अनुसार उर्वरक डालें।'
                  : language === 'pa'
                  ? 'ਸੁਰੱਖਿਆ ਨਿਰਦੇਸ਼: ਕਿਸੇ ਵੀ ਦਵਾਈ ਦਾ ਛਿੜਕਾਅ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ KVK/PAU ਮਾਹਰ ਦੀ ਸਲਾਹ ਲਓ ਅਤੇ ਮਿੱਟੀ ਪਰਖ ਅਨੁਸਾਰ ਖਾਦ ਪਾਓ।'
                  : 'Safety Notice: Base NPK doses on a recent Soil Health Card report. Consult your local Krishi Vigyan Kendra (KVK) or SAU agronomist and follow registered CIB&RC labels before any spray.'}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-ink">
                <Warehouse weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
                <span>Storage &amp; Market Note</span>
              </div>
              <p className="text-ink-muted leading-relaxed">
                <strong className="text-ink">Safe Storage:</strong> {crop.storageMoisture}
              </p>
              <p className="text-ink-muted leading-relaxed">
                <strong className="text-ink">Market / MSP:</strong> {crop.marketNote}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-line bg-surface p-5 sm:p-6 space-y-4 text-sm">
          <div className="flex items-start gap-2.5 rounded-lg bg-surface-subtle border border-line p-3.5 text-ink-muted">
            <Info weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-ink">Market Data Only — Cultivation guide unavailable</p>
              <p className="text-xs mt-1 leading-relaxed">
                {crop.marketNote} Consult your district Krishi Vigyan Kendra (KVK) or State Agricultural University for localized seed rate, soil nutrition, and crop protection advisories.
              </p>
            </div>
          </div>

          {(crop.majorStates.length > 0 || crop.keyMandis.length > 0 || crop.varieties.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-line">
              {crop.majorStates.length > 0 && (
                <div>
                  <span className="text-xs font-semibold text-ink-muted block mb-1">Reporting States</span>
                  <p className="text-ink">{crop.majorStates.join(', ')}</p>
                </div>
              )}
              {crop.keyMandis.length > 0 && (
                <div>
                  <span className="text-xs font-semibold text-ink-muted block mb-1">Active Mandis</span>
                  <p className="text-ink">{crop.keyMandis.join(', ')}</p>
                </div>
              )}
              {crop.varieties.length > 0 && (
                <div>
                  <span className="text-xs font-semibold text-ink-muted block mb-1">Reported Varieties</span>
                  <p className="text-ink">{crop.varieties.join(', ')}</p>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
