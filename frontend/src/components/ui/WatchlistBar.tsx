import React, { useState, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Star, Bell, BellSlash, X, MapPin, Plant, Plus, CheckCircle, WarningCircle } from '@phosphor-icons/react';
import {
  getSavedCrops,
  toggleSavedCrop,
  getSavedMandis,
  toggleSavedMandi,
  getPriceAlertSettings,
  getBrowserNotificationPermission,
  requestAndEnableAlerts,
  updatePriceAlertSettings,
  unsubscribeFromAlerts,
  syncWatchlistFromServer,
} from '../../services/watchlistService';
import { api } from '../../services/apiClient';
import { useLanguage } from '../../context/LanguageContext';
import { useNetwork } from '../../context/NetworkContext';
import { formatFarmerRelativeDate, formatPriceUnit, localizeStateName } from '../../utils/format';
import { PriceRecord, NotificationEvent } from '../../types';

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
  const { language, getCommodityName, getMandiName } = useLanguage();
  const { isOnline } = useNetwork();
  const [savedCrops, setSavedCrops] = useState<string[]>(() => getSavedCrops());
  const [savedMandis, setSavedMandis] = useState<string[]>(() => getSavedMandis());
  const [alertSettings, setAlertSettings] = useState(() => getPriceAlertSettings());
  const [notifications, setNotifications] = useState<NotificationEvent[]>([]);
  const [showAddControls, setShowAddControls] = useState<boolean>(false);
  const [showAlertInbox, setShowAlertInbox] = useState<boolean>(false);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);
  const [cropToAdd, setCropToAdd] = useState<string>('');
  const [mandiToAdd, setMandiToAdd] = useState<string>('');

  const { data: commodities = [] } = useQuery({
    queryKey: ['watchlistCommoditiesCatalog'],
    queryFn: () => api.getCommodities(),
    staleTime: 120000,
    enabled: isOnline,
  });

  const { data: mandis = [] } = useQuery({
    queryKey: ['watchlistMandisCatalog'],
    queryFn: () => api.getMandis(),
    staleTime: 120000,
    enabled: isOnline,
  });

  const refreshWatchlistLocal = useCallback(() => {
    setSavedCrops(getSavedCrops());
    setSavedMandis(getSavedMandis());
    setAlertSettings(getPriceAlertSettings());
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!isOnline) return;
    try {
      const items = await api.getNotifications();
      setNotifications(items);
    } catch {
      // offline or unavailable
    }
  }, [isOnline]);

  useEffect(() => {
    refreshWatchlistLocal();
    if (isOnline) {
      void syncWatchlistFromServer().then(() => refreshWatchlistLocal());
      void refreshNotifications();
    }
    const handleWatchlistChange = () => refreshWatchlistLocal();
    window.addEventListener('mandisaathi:watchlist_changed', handleWatchlistChange);
    window.addEventListener('mandisaathi:alerts_changed', handleWatchlistChange);
    return () => {
      window.removeEventListener('mandisaathi:watchlist_changed', handleWatchlistChange);
      window.removeEventListener('mandisaathi:alerts_changed', handleWatchlistChange);
    };
  }, [isOnline, refreshWatchlistLocal, refreshNotifications]);

  const handleToggleAlerts = async () => {
    setPermFeedback(null);
    if (alertSettings.enabled) {
      const updated = await unsubscribeFromAlerts();
      setAlertSettings(updated);
      return;
    }

    const res = await requestAndEnableAlerts();
    refreshWatchlistLocal();
    if (res.permission === 'denied') {
      setPermFeedback(
        language === 'hi'
          ? 'ब्राउज़र में नोटिफिकेशन अनुमति बंद है। कृपया ब्राउज़र की साइट सेटिंग्स से अनुमति दें।'
          : language === 'pa'
          ? 'ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਨੋਟੀਫਿਕੇਸ਼ਨ ਆਗਿਆ ਬੰਦ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਸੈਟਿੰਗਾਂ ਤੋਂ ਚਾਲੂ ਕਰੋ।'
          : 'Browser notification permission is blocked. Enable notifications in browser site settings to receive alerts.',
      );
    } else if (res.permission === 'default') {
      setPermFeedback(
        language === 'hi'
          ? 'सूचना अनुमति नहीं दी गई। अलर्ट अभी बंद हैं।'
          : language === 'pa'
          ? 'ਨੋਟੀਫਿਕੇਸ਼ਨ ਆਗਿਆ ਨਹੀਂ ਦਿੱਤੀ ਗਈ। ਅਲਰਟ ਅਜੇ ਬੰਦ ਹਨ।'
          : 'Notification permission prompt dismissed. Alerts remain disabled.',
      );
    }
    void refreshNotifications();
  };

  const handleAckNotification = async (id: number) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, delivered: true } : n)));
    try {
      await api.ackNotification(id);
    } catch {
      // ignore
    }
  };

  const getLatestPrice = (cropCode: string) => {
    return priceRecords.find((r) => r.commodityCode?.toUpperCase() === cropCode.toUpperCase());
  };

  const getLatestMandiPrice = (mandiCode: string) => {
    return priceRecords.find((r) => r.mandiCode?.toUpperCase() === mandiCode.toUpperCase());
  };

  const browserPerm = getBrowserNotificationPermission();
  const alertsTrulyOperational = alertSettings.enabled && browserPerm === 'granted';
  const unackCount = notifications.filter((n) => !n.delivered).length;

  const cropWord = language === 'hi' ? 'फसलें' : language === 'pa' ? 'ਫ਼ਸਲਾਂ' : 'crops';
  const mandiWord = language === 'hi' ? 'मंडियां' : language === 'pa' ? 'ਮੰਡੀਆਂ' : 'mandis';
  const addWord = language === 'hi' ? 'जोड़ें' : language === 'pa' ? 'ਸ਼ਾਮਲ ਕਰੋ' : 'Add';

  return (
    <section
      aria-label={
        language === 'hi'
          ? 'मेरी फसल एवं मंडी वॉचलिस्ट'
          : language === 'pa'
          ? 'ਮੇਰੀ ਫ਼ਸਲ ਅਤੇ ਮੰਡੀ ਵਾਚਲਿਸਟ'
          : 'Farmer Watchlist and Price Alerts'
      }
      data-testid="watchlist-bar"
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
                  ? 'मेरी फसल एवं मंडी वॉचलिस्ट'
                  : language === 'pa'
                  ? 'ਮੇਰੀ ਫ਼ਸਲ ਅਤੇ ਮੰਡੀ ਵਾਚਲਿਸਟ'
                  : 'Personal Watchlist & Opt-In Alerts'}
              </h2>
              <span className="text-xs font-mono tnum text-ink-muted">
                · {savedCrops.length.toLocaleString('en-IN')} {cropWord} / {savedMandis.length.toLocaleString('en-IN')}{' '}
                {mandiWord}
              </span>
            </div>
            <p className="text-xs text-ink-muted">
              {language === 'hi'
                ? 'स्वयं अपनी फसलें और मंडियां चुनें — केवल आपकी सहमति से ही अलर्ट सक्रिय होंगे।'
                : language === 'pa'
                ? 'ਆਪਣੀਆਂ ਫ਼ਸਲਾਂ ਤੇ ਮੰਡੀਆਂ ਖੁਦ ਚੁਣੋ — ਸਿਰਫ਼ ਤੁਹਾਡੀ ਸਹਿਮਤੀ ਨਾਲ ਹੀ ਅਲਰਟ ਚੱਲਣਗੇ।'
                : 'Select the crops and mandis you want to monitor. Notifications remain off until you explicitly opt in.'}
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            data-testid="watchlist-add-toggle"
            onClick={() => setShowAddControls((v) => !v)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-surface-subtle text-ink border border-line hover:border-canopy/50 cursor-pointer"
          >
            <Plus weight="bold" className="w-3.5 h-3.5 text-canopy dark:text-canopy-bright" />
            <span>
              {language === 'hi' ? 'फ़सल / मंडी जोड़ें' : language === 'pa' ? 'ਫ਼ਸਲ / ਮੰਡੀ ਜੋੜੋ' : 'Manage List'}
            </span>
          </button>

          {notifications.length > 0 && (
            <button
              type="button"
              data-testid="watchlist-inbox-toggle"
              onClick={() => setShowAlertInbox((v) => !v)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-saffron-soft text-saffron-ink dark:text-saffron border border-saffron/30 cursor-pointer"
            >
              <Bell weight="duotone" className="w-3.5 h-3.5" />
              <span>
                {language === 'hi' ? 'सूचनाएं' : language === 'pa' ? 'ਸੂਚਨਾਵਾਂ' : 'Alerts'} (
                {unackCount || notifications.length})
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="watchlist-alerts-toggle"
            onClick={handleToggleAlerts}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer border whitespace-nowrap shrink-0 ${
              alertsTrulyOperational
                ? 'bg-canopy text-white border-canopy'
                : 'bg-surface-subtle text-ink-muted border-line hover:text-ink'
            }`}
          >
            {alertsTrulyOperational ? (
              <Bell weight="fill" className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <BellSlash weight="duotone" className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {alertsTrulyOperational
                ? language === 'hi'
                  ? `अलर्ट सक्रिय (${alertSettings.percentageChangeThreshold}%)`
                  : language === 'pa'
                  ? `ਅਲਰਟ ਚਾਲੂ (${alertSettings.percentageChangeThreshold}%)`
                  : `Alerts Active (${alertSettings.percentageChangeThreshold}%)`
                : language === 'hi'
                ? 'अलर्ट बंद हैं (चालू करें)'
                : language === 'pa'
                ? 'ਅਲਰਟ ਬੰਦ ਹਨ (ਚਾਲੂ ਕਰੋ)'
                : 'Enable Price Alerts'}
            </span>
          </button>

          {alertsTrulyOperational && (
            <button
              type="button"
              data-testid="watchlist-unsubscribe"
              onClick={() => void unsubscribeFromAlerts().then(() => refreshWatchlistLocal())}
              className="text-xs font-semibold text-ink-muted hover:text-red-600 underline cursor-pointer px-1"
            >
              {language === 'hi' ? 'अलर्ट बंद करें' : language === 'pa' ? 'ਅਲਰਟ ਬੰਦ ਕਰੋ' : 'Unsubscribe'}
            </button>
          )}
        </div>
      </div>

      {permFeedback && (
        <div
          role="status"
          className="flex items-center gap-2 text-xs text-saffron-text bg-saffron-soft border border-saffron/30 rounded-xl px-3 py-2"
        >
          <WarningCircle weight="fill" className="w-4 h-4 shrink-0" />
          <span>{permFeedback}</span>
        </div>
      )}

      {/* Explicit User Selection & Threshold Management Panel */}
      {showAddControls && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-surface-subtle/70 border border-line text-xs">
          <div className="space-y-1">
            <label htmlFor="watchlist-add-crop" className="font-semibold text-ink-muted block">
              {language === 'hi' ? 'फ़सल चुनें' : language === 'pa' ? 'ਫ਼ਸਲ ਚੁਣੋ' : 'Add Crop to Watchlist'}
            </label>
            <div className="flex gap-1.5">
              <select
                id="watchlist-add-crop"
                value={cropToAdd}
                onChange={(e) => setCropToAdd(e.target.value)}
                className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-surface border border-line text-xs text-ink"
              >
                <option value="">
                  -- {language === 'hi' ? 'फ़सल चुनें' : language === 'pa' ? 'ਫ਼ਸਲ ਚੁਣੋ' : 'Select Crop'} --
                </option>
                {commodities.map((c) => (
                  <option key={c.code} value={c.code}>
                    {getCommodityName(c.code, c.nameEn)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!cropToAdd}
                onClick={() => {
                  if (cropToAdd) {
                    if (!savedCrops.includes(cropToAdd)) toggleSavedCrop(cropToAdd);
                    setCropToAdd('');
                  }
                }}
                className="px-3 rounded-xl bg-canopy text-white font-semibold disabled:opacity-40 cursor-pointer shrink-0"
              >
                {addWord}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="watchlist-add-mandi" className="font-semibold text-ink-muted block">
              {language === 'hi' ? 'मंडी चुनें' : language === 'pa' ? 'ਮੰਡੀ ਚੁਣੋ' : 'Add Mandi Yard'}
            </label>
            <div className="flex gap-1.5">
              <select
                id="watchlist-add-mandi"
                value={mandiToAdd}
                onChange={(e) => setMandiToAdd(e.target.value)}
                className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-surface border border-line text-xs text-ink"
              >
                <option value="">
                  -- {language === 'hi' ? 'मंडी चुनें' : language === 'pa' ? 'ਮੰਡੀ ਚੁਣੋ' : 'Select Mandi'} --
                </option>
                {mandis.map((m) => (
                  <option key={m.code} value={m.code}>
                    {getMandiName(m.code, m.nameEn)} ({localizeStateName(m.state, language)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!mandiToAdd}
                onClick={() => {
                  if (mandiToAdd) {
                    if (!savedMandis.includes(mandiToAdd)) toggleSavedMandi(mandiToAdd);
                    setMandiToAdd('');
                  }
                }}
                className="px-3 rounded-xl bg-canopy text-white font-semibold disabled:opacity-40 cursor-pointer shrink-0"
              >
                {addWord}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="watchlist-threshold" className="font-semibold text-ink-muted block">
              {language === 'hi'
                ? 'भाव बदलाव सीमा (%)'
                : language === 'pa'
                ? 'ਭਾਅ ਤਬਦੀਲੀ ਸੀਮਾ (%)'
                : 'Price Change Alert Threshold (%)'}
            </label>
            <div className="flex gap-2">
              <select
                id="watchlist-threshold"
                value={alertSettings.percentageChangeThreshold}
                onChange={(e) =>
                  void updatePriceAlertSettings({ percentageChangeThreshold: Number(e.target.value) })
                }
                className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-surface border border-line text-xs text-ink"
              >
                {[2, 5, 10, 15].map((pct) => (
                  <option key={pct} value={pct}>
                    {language === 'hi'
                      ? `≥ ${pct}% बदलाव`
                      : language === 'pa'
                      ? `≥ ${pct}% ਫ਼ਰਕ`
                      : `≥ ${pct}% change`}
                  </option>
                ))}
              </select>
              <select
                aria-label={language === 'hi' ? 'अलर्ट समय' : language === 'pa' ? 'ਅਲਰਟ ਸਮਾਂ' : 'Alert Frequency'}
                value={alertSettings.frequency}
                onChange={(e) =>
                  void updatePriceAlertSettings({
                    frequency: e.target.value === 'INSTANT_FILING' ? 'INSTANT_FILING' : 'DAILY_MORNING',
                  })
                }
                className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-surface border border-line text-xs text-ink"
              >
                <option value="INSTANT_FILING">
                  {language === 'hi' ? 'नया भाव आते ही' : language === 'pa' ? 'ਨਵਾਂ ਭਾਅ ਆਉਂਦੇ ਹੀ' : 'On New Filing'}
                </option>
                <option value="DAILY_MORNING">
                  {language === 'hi' ? 'दैनिक सुबह' : language === 'pa' ? 'ਰੋਜ਼ਾਨਾ ਸਵੇਰੇ' : 'Daily Digest'}
                </option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Delivered / Pending Notification Events */}
      {showAlertInbox && notifications.length > 0 && (
        <div className="p-3 rounded-2xl bg-surface-subtle/60 border border-line space-y-2 text-xs">
          <div className="font-semibold text-ink">
            {language === 'hi'
              ? 'आपकी मंडी भाव सूचनाएं'
              : language === 'pa'
              ? 'ਤੁਹਾਡੀਆਂ ਮੰਡੀ ਭਾਅ ਸੂਚਨਾਵਾਂ'
              : 'Watchlist Price Alerts'}
          </div>
          <div className="divide-y divide-line">
            {notifications.slice(0, 5).map((ev) => (
              <div key={ev.id} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-ink truncate">{ev.title}</div>
                  <div className="text-ink-muted truncate">{ev.body}</div>
                </div>
                {ev.delivered ? (
                  <span className="inline-flex items-center gap-1 text-canopy dark:text-canopy-bright font-medium shrink-0">
                    <CheckCircle weight="fill" className="w-3.5 h-3.5" />{' '}
                    {language === 'hi' ? 'पठित' : language === 'pa' ? 'ਪੜ੍ਹਿਆ' : 'Read'}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleAckNotification(ev.id)}
                    className="px-2.5 py-1 rounded-full bg-canopy text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    {language === 'hi' ? 'ठीक है' : language === 'pa' ? 'ਠੀਕ ਹੈ' : 'Acknowledge'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Two-column Watchlist Chips */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-line lg:divide-x lg:divide-line">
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
                      ₹{Number(latest.modalPrice).toLocaleString('en-IN')}{' '}
                      <span className="font-sans font-normal text-ink-muted">
                        {formatPriceUnit(latest.unit, language)} · {formatFarmerRelativeDate(latest.priceDate, language)}
                      </span>
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSavedCrop(cropCode)}
                  aria-label={
                    language === 'hi'
                      ? `${getCommodityName(cropCode)} हटाएं`
                      : language === 'pa'
                      ? `${getCommodityName(cropCode)} ਹਟਾਓ`
                      : `Remove ${cropCode} from saved crops`
                  }
                  className="p-1 rounded-full text-ink-muted hover:text-red-500 transition-colors cursor-pointer"
                >
                  <X weight="bold" className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {savedCrops.length === 0 && (
            <button
              type="button"
              onClick={() => setShowAddControls(true)}
              className="text-xs font-medium text-canopy dark:text-canopy-bright hover:underline cursor-pointer"
            >
              {language === 'hi'
                ? '+ पसंदीदा फसल चुनें'
                : language === 'pa'
                ? '+ ਪਸੰਦੀਦਾ ਫ਼ਸਲ ਚੁਣੋ'
                : '+ Pin a crop you grow'}
            </button>
          )}
        </div>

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
                      ₹{Number(latestMandi.modalPrice).toLocaleString('en-IN')}{' '}
                      <span className="font-sans font-normal text-ink-muted">
                        {formatPriceUnit(latestMandi.unit, language)} ·{' '}
                        {formatFarmerRelativeDate(latestMandi.priceDate, language)}
                      </span>
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSavedMandi(mandiCode)}
                  aria-label={
                    language === 'hi'
                      ? `${getMandiName(mandiCode)} हटाएं`
                      : language === 'pa'
                      ? `${getMandiName(mandiCode)} ਹਟਾਓ`
                      : `Remove ${mandiCode} from saved mandis`
                  }
                  className="p-1 rounded-full text-ink-muted hover:text-red-500 transition-colors cursor-pointer"
                >
                  <X weight="bold" className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {savedMandis.length === 0 && (
            <button
              type="button"
              onClick={() => setShowAddControls(true)}
              className="text-xs font-medium text-canopy dark:text-canopy-bright hover:underline cursor-pointer"
            >
              {language === 'hi'
                ? '+ अपनी नजदीकी मंडी चुनें'
                : language === 'pa'
                ? '+ ਆਪਣੀ ਨੇੜਲੀ ਮੰਡੀ ਚੁਣੋ'
                : '+ Pin your local APMC mandi'}
            </button>
          )}
        </div>
      </div>

      {alertsTrulyOperational && (
        <div className="pt-2.5 border-t border-line flex items-center justify-between flex-wrap gap-2 text-xs text-ink-muted">
          <span>
            {language === 'hi'
              ? `ब्राउज़र भाव अलर्ट सक्रिय (${alertSettings.frequency === 'INSTANT_FILING' ? 'नया भाव आते ही' : 'दैनिक सुबह'} · ≥${alertSettings.percentageChangeThreshold}% बदलाव)`
              : language === 'pa'
              ? `ਬ੍ਰਾਊਜ਼ਰ ਭਾਅ ਅਲਰਟ ਚਾਲੂ (${alertSettings.frequency === 'INSTANT_FILING' ? 'ਨਵਾਂ ਭਾਅ ਆਉਂਦੇ ਹੀ' : 'ਰੋਜ਼ਾਨਾ ਸਵੇਰੇ'} · ≥${alertSettings.percentageChangeThreshold}% ਫ਼ਰਕ)`
              : `Browser notifications enabled (${alertSettings.frequency === 'INSTANT_FILING' ? 'Instant Filing' : 'Daily Digest'} · ≥${alertSettings.percentageChangeThreshold}% threshold)`}
          </span>
        </div>
      )}
    </section>
  );
};
