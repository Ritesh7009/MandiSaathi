import React, { useState, useEffect } from 'react';
import { Star, Bell, BellSlash, X, MapPin, Plant } from '@phosphor-icons/react';
import {
  getSavedCrops,
  toggleSavedCrop,
  getSavedMandis,
  toggleSavedMandi,
  getPriceAlertSettings,
  updatePriceAlertSettings,
} from '../../services/watchlistService';
import { useLanguage } from '../../context/LanguageContext';
import { PriceRecord } from '../../types';

interface WatchlistBarProps {
  priceRecords?: PriceRecord[];
  onSelectCommodity?: (code: string) => void;
  onSelectMandi?: (code: string) => void;
}

export const WatchlistBar: React.FC<WatchlistBarProps> = ({
  priceRecords = [],
  onSelectCommodity,
  onSelectMandi,
}) => {
  const { language, t, getCommodityName, getMandiName } = useLanguage();
  const [savedCrops, setSavedCrops] = useState<string[]>([]);
  const [savedMandis, setSavedMandis] = useState<string[]>([]);
  const [alertSettings, setAlertSettings] = useState(getPriceAlertSettings());

  const refreshWatchlist = () => {
    setSavedCrops(getSavedCrops());
    setSavedMandis(getSavedMandis());
    setAlertSettings(getPriceAlertSettings());
  };

  useEffect(() => {
    refreshWatchlist();
    const handleWatchlistChange = () => refreshWatchlist();
    window.addEventListener('mandisaathi:watchlist_changed', handleWatchlistChange);
    window.addEventListener('mandisaathi:alerts_changed', handleWatchlistChange);
    return () => {
      window.removeEventListener('mandisaathi:watchlist_changed', handleWatchlistChange);
      window.removeEventListener('mandisaathi:alerts_changed', handleWatchlistChange);
    };
  }, []);

  const handleToggleAlerts = () => {
    const next = updatePriceAlertSettings({ enabled: !alertSettings.enabled });
    setAlertSettings(next);
  };

  const getLatestPrice = (cropCode: string) => {
    return priceRecords.find((r) => r.commodityCode?.toUpperCase() === cropCode.toUpperCase());
  };

  const getLatestMandiPrice = (mandiCode: string) => {
    return priceRecords.find((r) => r.mandiCode?.toUpperCase() === mandiCode.toUpperCase());
  };

  return (
    <section
      aria-label="Farmer Watchlist and Price Alerts"
      className="w-full bg-surface rounded-3xl border border-line p-4 sm:p-5 shadow-subtle space-y-4"
    >
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-saffron-soft flex items-center justify-center shrink-0">
            <Star weight="fill" className="w-4 h-4 text-saffron" />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h2 className="font-display font-bold text-sm sm:text-base text-ink">
                {language === 'hi'
                  ? 'किसान वॉचलिस्ट एवं भाव अलर्ट'
                  : language === 'pa'
                  ? 'ਕਿਸਾਨ ਵਾਚਲਿਸਟ ਅਤੇ ਭਾਅ ਅਲਰਟ'
                  : 'Saved Watchlist & Price Alerts'}
              </h2>
              <span className="text-xs font-mono tnum text-ink-muted">
                · {savedCrops.length + savedMandis.length} {t('pinned') || 'pinned'}
              </span>
            </div>
            <p className="text-xs text-ink-muted">
              {language === 'hi'
                ? 'पिन की गई फसलों में नया भाव दर्ज होने पर तुरंत अलर्ट पाएं'
                : language === 'pa'
                ? 'ਪਿੰਨ ਕੀਤੀਆਂ ਫ਼ਸਲਾਂ ਦਾ ਨਵਾਂ ਭਾਅ ਆਉਣ ਤੇ ਤੁਰੰਤ ਅਲਰਟ ਪਾਓ'
                : 'One-tap filter & daily alert notifications for your priority crops and yards'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleAlerts}
          className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer border whitespace-nowrap shrink-0 ${
            alertSettings.enabled
              ? 'bg-canopy text-white border-canopy'
              : 'bg-surface-subtle text-ink-muted border-line hover:text-ink'
          }`}
          title="Toggle daily morning price filing notifications"
        >
          {alertSettings.enabled ? (
            <Bell weight="fill" className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <BellSlash weight="duotone" className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>
            {alertSettings.enabled
              ? language === 'hi'
                ? 'अलर्ट सक्रिय (दैनिक)'
                : language === 'pa'
                ? 'ਅਲਰਟ ਚਾਲੂ (ਰੋਜ਼ਾਨਾ)'
                : 'Daily Alerts Active'
              : language === 'hi'
              ? 'अलर्ट बंद'
              : language === 'pa'
              ? 'ਅਲਰਟ ਬੰਦ'
              : 'Alerts Paused'}
          </span>
        </button>
      </div>

      {/* Flattened two-column hairline-divided layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-line lg:divide-x lg:divide-line">
        {/* Saved Commodity Chips */}
        <div className="flex items-center flex-wrap gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted mr-1">
            <Plant weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
            {language === 'hi' ? 'फसलें' : language === 'pa' ? 'ਫ਼ਸਲਾਂ' : 'Crops'}
          </span>
          {savedCrops.map((cropCode) => {
            const latest = getLatestPrice(cropCode);
            return (
              <div
                key={cropCode}
                className="inline-flex items-center gap-1.5 bg-surface-subtle border border-line rounded-full pl-3 pr-1.5 py-1 text-xs text-ink hover:border-canopy/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectCommodity?.(cropCode)}
                  className="font-semibold hover:text-canopy dark:hover:text-canopy-bright cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>{getCommodityName(cropCode)}</span>
                  {latest && (
                    <span className="font-mono font-bold tnum text-canopy dark:text-canopy-bright">
                      ₹{Number(latest.modalPrice).toLocaleString('en-IN')}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSavedCrop(cropCode)}
                  aria-label={`Remove ${cropCode} from saved crops`}
                  className="p-1 rounded-full text-ink-muted hover:text-red-500 transition-colors cursor-pointer"
                >
                  <X weight="bold" className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {savedCrops.length === 0 && (
            <span className="text-xs text-ink-muted">
              {language === 'hi'
                ? 'कोई पसंदीदा फसल नहीं चुनी गई।'
                : language === 'pa'
                ? 'ਕੋਈ ਪਸੰਦੀਦਾ ਫਸਲ ਨਹੀਂ ਚੁਣੀ।'
                : 'No crops pinned yet.'}
            </span>
          )}
        </div>

        {/* Saved Mandis Chips */}
        <div className="flex items-center flex-wrap gap-2 min-w-0 lg:pl-4 pt-3 lg:pt-0 border-t lg:border-t-0 border-line">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted mr-1">
            <MapPin weight="duotone" className="w-4 h-4 text-saffron shrink-0" />
            {language === 'hi' ? 'मंडियां' : language === 'pa' ? 'ਮੰਡੀਆਂ' : 'Mandis'}
          </span>
          {savedMandis.map((mandiCode) => {
            const latestMandi = getLatestMandiPrice(mandiCode);
            return (
              <div
                key={mandiCode}
                className="inline-flex items-center gap-1.5 bg-surface-subtle border border-line rounded-full pl-3 pr-1.5 py-1 text-xs text-ink hover:border-canopy/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectMandi?.(mandiCode)}
                  className="font-semibold hover:text-canopy dark:hover:text-canopy-bright cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>{getMandiName(mandiCode)}</span>
                  {latestMandi && (
                    <span className="font-mono font-bold tnum text-saffron-text">
                      ₹{Number(latestMandi.modalPrice).toLocaleString('en-IN')}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSavedMandi(mandiCode)}
                  aria-label={`Remove ${mandiCode} from saved mandis`}
                  className="p-1 rounded-full text-ink-muted hover:text-red-500 transition-colors cursor-pointer"
                >
                  <X weight="bold" className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {savedMandis.length === 0 && (
            <span className="text-xs text-ink-muted">
              {language === 'hi'
                ? 'कोई मंडी पिन नहीं की गई।'
                : language === 'pa'
                ? 'ਕੋਈ ਮੰਡੀ ਪਿੰਨ ਨਹੀਂ ਕੀਤੀ।'
                : 'No mandis pinned yet.'}
            </span>
          )}
        </div>
      </div>

      <div className="pt-2.5 border-t border-line flex items-center justify-between flex-wrap gap-2 text-xs text-ink-muted">
        <span>
          {language === 'hi'
            ? 'Agmarknet एवं राज्य मंडी बोर्ड के दैनिक बंद भाव से जुड़ा हुआ'
            : language === 'pa'
            ? 'Agmarknet ਅਤੇ ਰਾਜ ਮੰਡੀ ਬੋਰਡ ਦੇ ਰੋਜ਼ਾਨਾ ਭਾਅ ਨਾਲ ਜੁੜਿਆ'
            : 'Synced with daily Agmarknet & State Mandi Board auction filings'}
        </span>
        <span className="font-mono tnum text-canopy dark:text-canopy-bright font-medium">
          Agmarknet Sync · 19:00 IST
        </span>
      </div>
    </section>
  );
};
