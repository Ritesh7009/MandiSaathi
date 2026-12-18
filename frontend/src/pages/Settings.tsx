import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@astryxdesign/core/Card';
import { Button } from '@astryxdesign/core/Button';
import { Divider } from '@astryxdesign/core/Divider';
import { TextInput } from '@astryxdesign/core/TextInput';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { useToast } from '@astryxdesign/core/Toast';
import { useLanguage, ALL_RECOGNIZED_LANGUAGES, type Language } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useNetwork } from '../context/NetworkContext';
import { api } from '../services/apiClient';
import { auth, isFirebaseAuthConfigured, signInWithGoogle, logOut } from '../lib/firebase';
import type { User as FirebaseUser } from 'firebase/auth';
import { useWebCmdPage } from '../services/webcmdBridge';
import { getCachedPrices, clearOfflineCache } from '../services/offlineStorage';
import { serviceApi } from '../services/serviceApi';
import {
  clearLocalServiceDraft,
  getStoredActiveSessionId,
  setStoredActiveSessionId,
} from '../utils/serviceOfflineDrafts';
import {
  Globe,
  MagnifyingGlass,
  TextAa,
  Sun,
  Moon,
  SpeakerHigh,
  Database,
  Trash,
  Check,
  Cpu,
  ShieldCheck,
  WifiHigh,
  WifiSlash,
  UserCircle,
  SignOut,
} from '@phosphor-icons/react';

export const Settings: React.FC = () => {
  const { language, setLanguage, fontSize, setFontSize, t } = useLanguage();
  const { theme, setTheme } = useTheme();
  const { isOnline } = useNetwork();
  const showToast = useToast();

  const [langSearch, setLangSearch] = useState<string>('');
  const [cachedCount, setCachedCount] = useState<number>(0);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth?.currentUser ?? null);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [activeServiceSessionId, setActiveServiceSessionId] = useState<string | null>(() =>
    getStoredActiveSessionId(),
  );
  const [servicePrivacyBusy, setServicePrivacyBusy] = useState<boolean>(false);
  const [confirmDeleteServiceOpen, setConfirmDeleteServiceOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!auth) return;
    const unsub = auth.onAuthStateChanged((user: FirebaseUser | null) => {
      setFirebaseUser(user);
    });
    return () => unsub();
  }, []);

  const { data: health } = useQuery({
    queryKey: ['systemHealthSettings'],
    queryFn: () => api.checkHealth(),
    staleTime: 60000,
    enabled: isOnline,
  });

  const { data: languageSupportMap } = useQuery({
    queryKey: ['languageSupportSettings'],
    queryFn: () => api.getLanguageSupport(),
    staleTime: 300000,
    enabled: isOnline,
  });

  useEffect(() => {
    getCachedPrices()
      .then((res) => setCachedCount(res.records.length))
      .catch(() => setCachedCount(0));
  }, []);

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return ALL_RECOGNIZED_LANGUAGES;
    return ALL_RECOGNIZED_LANGUAGES.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.script.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    );
  }, [langSearch]);

  const activeLangMeta =
    ALL_RECOGNIZED_LANGUAGES.find((l) => l.code === language) || ALL_RECOGNIZED_LANGUAGES[0];

  const handleClearCache = async () => {
    try {
      await clearOfflineCache();
      setCachedCount(0);
      showToast({ body: copy.cacheClearedMsg, type: 'info' });
    } catch {
      // Ignore storage errors gracefully
    }
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      const cred = await signInWithGoogle();
      if (isOnline && cred.user) {
        await api.syncAuthSession(language, cred.user.displayName || undefined);
      }
      showToast({ body: 'Signed in & synced watchlist profile.', type: 'info' });
    } catch (err) {
      showToast({
        body: err instanceof Error ? err.message : 'Sign-in cancelled or unavailable.',
        type: 'info',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await logOut();
      showToast({ body: 'Signed out cleanly.', type: 'info' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRevokeServiceSession = async () => {
    if (!activeServiceSessionId) return;
    setServicePrivacyBusy(true);
    try {
      await serviceApi.revokeSession(activeServiceSessionId);
      setStoredActiveSessionId(null);
      clearLocalServiceDraft(activeServiceSessionId);
      setActiveServiceSessionId(null);
      showToast({
        body:
          language === 'hi'
            ? 'नागरिक सेवा सत्र एक्सेस बंद कर दिया गया।'
            : language === 'pa'
            ? 'ਸੇਵਾ ਸੈਸ਼ਨ ਪਹੁੰਚ ਬੰਦ ਕਰ ਦਿੱਤੀ ਗਈ।'
            : 'Service session access revoked.',
        type: 'info',
      });
    } catch (err) {
      showToast({
        body: err instanceof Error ? err.message : 'Unable to revoke session.',
        type: 'info',
      });
    } finally {
      setServicePrivacyBusy(false);
    }
  };

  const handleDeleteServiceSession = async () => {
    if (!activeServiceSessionId) return;
    setServicePrivacyBusy(true);
    try {
      await serviceApi.deleteSession(activeServiceSessionId);
      setStoredActiveSessionId(null);
      clearLocalServiceDraft(activeServiceSessionId);
      setActiveServiceSessionId(null);
      setConfirmDeleteServiceOpen(false);
      showToast({
        body:
          language === 'hi'
            ? 'सेवा सत्र और सारा इतिहास स्थायी रूप से हटा दिया गया।'
            : language === 'pa'
            ? 'ਸੇਵਾ ਸੈਸ਼ਨ ਅਤੇ ਇਤਿਹਾਸ ਪੱਕੇ ਤੌਰ ਤੇ ਮਿਟਾ ਦਿੱਤਾ ਗਿਆ।'
            : 'Service session and history permanently deleted.',
        type: 'info',
      });
    } catch (err) {
      showToast({
        body: err instanceof Error ? err.message : 'Unable to delete session.',
        type: 'info',
      });
    } finally {
      setServicePrivacyBusy(false);
    }
  };

  const copy = useMemo(() => {
    if (language === 'hi') {
      return {
        eyebrow: 'पहुंच और क्षेत्रीय विन्यास',
        searchLangPlaceholder: 'भाषा, लिपि या क्षेत्र खोजें (उदा. हिन्दी, ਪੰਜਾਬੀ, Tamil)...',
        themeTitle: 'रंग और थीम (Color Mode)',
        themeDesc: 'तेज़ धूप में स्पष्ट पढ़ने के लिए लाइट मोड या रात में आंखों की सुरक्षा के लिए डार्क मोड चुनें।',
        themeLightTitle: 'मिनरल डेलाइट (Light)',
        themeLightDesc: 'धूप में उच्च कंट्रास्ट और उजला कृषि इंटरफ़ेस',
        themeDarkTitle: 'ऑब्सीडियन ऑब्ज़र्वेटरी (Dark)',
        themeDarkDesc: 'कम रोशनी में आंखों के लिए आरामदायक गहरा मोड',
        voiceEngineTitle: 'ज्ञानी एआई वाक् संश्लेषण (TTS)',
        voiceEngineDesc: 'चयनित भाषा के अनुसार सर्वर से प्राकृतिक आवाज़ में भाव रिपोर्ट।',
        offlineStorageTitle: 'ऑफ़लाइन डेटा और IndexedDB कैशे',
        offlineRecordsSaved: 'स्थानीय रूप से सहेजे गए रिकॉर्ड',
        clearCacheBtn: 'कैशे साफ़ करें',
        cacheClearedMsg: 'स्थानीय मंडी कैशे साफ़ किया गया।',
        archStackTitle: 'तकनीकी स्टैक एवं डेटा सुरक्षा मानक',
      };
    }
    if (language === 'pa') {
      return {
        eyebrow: 'ਪਹੁੰਚ ਅਤੇ ਖੇਤਰੀ ਸੈਟਿੰਗਾਂ',
        searchLangPlaceholder: 'ਭਾਸ਼ਾ, ਲਿਪੀ ਜਾਂ ਖੇਤਰ ਖੋਜੋ (ਜਿਵੇਂ ਪੰਜਾਬੀ, हिन्दी, Tamil)...',
        themeTitle: 'ਰੰਗ ਅਤੇ ਥੀਮ (Color Mode)',
        themeDesc: 'ਧੁੱਪ ਵਿੱਚ ਸਪਸ਼ਟ ਪੜ੍ਹਨ ਲਈ ਲਾਈਟ ਮੋਡ ਜਾਂ ਰਾਤ ਨੂੰ ਅੱਖਾਂ ਦੇ ਆਰਾਮ ਲਈ ਡਾਰਕ ਮੋਡ ਚੁਣੋ।',
        themeLightTitle: 'ਮਿਨਰਲ ਡੇਲਾਈਟ (Light)',
        themeLightDesc: 'ਧੁੱਪ ਵਿੱਚ ਉੱਚ ਕੰਟ੍ਰਾਸਟ ਅਤੇ ਸਾਫ਼ ਇੰਟਰਫੇਸ',
        themeDarkTitle: 'ਓਬਸੀਡੀਅਨ ਡਾਰਕ (Dark)',
        themeDarkDesc: 'ਘੱਟ ਰੋਸ਼ਨੀ ਵਿੱਚ ਅੱਖਾਂ ਲਈ ਆਰਾਮਦਾਇਕ ਮੋਡ',
        voiceEngineTitle: 'ਗਿਆਨੀ ਏਆਈ ਵਾਇਸ ਆਉਟਪੁੱਟ (TTS)',
        voiceEngineDesc: 'ਚੁਣੀ ਭਾਸ਼ਾ ਅਨੁਸਾਰ ਸਰਵਰ ਤੋਂ ਕੁਦਰਤੀ ਆਵਾਜ਼ ਵਿੱਚ ਭਾਅ ਰਿਪੋਰਟ।',
        offlineStorageTitle: 'ਆਫ਼ਲਾਈਨ ਡੇਟਾ ਅਤੇ IndexedDB ਕੈਸ਼',
        offlineRecordsSaved: 'ਲੋਕਲ ਸੰਭਾਲੇ ਰਿਕਾਰਡ',
        clearCacheBtn: 'ਕੈਸ਼ ਸਾਫ਼ ਕਰੋ',
        cacheClearedMsg: 'ਲੋਕਲ ਮੰਡੀ ਕੈਸ਼ ਸਾਫ਼ ਹੋ ਗਿਆ।',
        archStackTitle: 'ਤਕਨੀਕੀ ਸਟੈਕ ਅਤੇ ਡੇਟਾ ਸੁਰੱਖਿਆ ਮਾਪਦੰਡ',
      };
    }
    return {
      eyebrow: 'Accessibility & Regional Preferences',
      searchLangPlaceholder: 'Search language, script, or region (e.g. Hindi, ਪੰਜਾਬੀ, Tamil)...',
      themeTitle: 'Appearance & Theme Mode',
      themeDesc: 'Switch between high-contrast Mineral Daylight for sunny field viewing or Obsidian Dark for low-light environments.',
      themeLightTitle: 'Mineral Daylight (Light)',
      themeLightDesc: 'High outdoor contrast emerald palette',
      themeDarkTitle: 'Obsidian Observatory (Dark)',
      themeDarkDesc: 'Low-glare dark canopy palette',
      voiceEngineTitle: 'Gnani Voice Profile (Prisma STT + Timbre TTS)',
      voiceEngineDesc: 'Active server voice pipeline paired with your selected regional dialect.',
      offlineStorageTitle: 'Offline IndexedDB Cache Storage',
      offlineRecordsSaved: 'Locally cached market records',
      clearCacheBtn: 'Clear Cache',
      cacheClearedMsg: 'Local IndexedDB cache cleared.',
      archStackTitle: 'Platform Stack & Governance',
    };
  }, [language]);

  useWebCmdPage({
    page: 'settings',
    path: '/settings',
    title: 'Language, Contrast & Accessibility Settings',
    state: {
      language,
      theme,
      fontSize,
      cachedCount,
      isOnline,
    },
    selectors: {
      languageSearch: '[data-testid="settings-language-search"]',
      clearCache: '[data-testid="settings-clear-cache"]',
    },
    tools: [
      {
        name: 'change_display_language',
        description: 'Change MandiSaathi interface and voice language.',
        inputSchema: {
          type: 'object',
          properties: {
            language: { type: 'string', enum: ALL_RECOGNIZED_LANGUAGES.map((l) => l.code) },
          },
          required: ['language'],
        },
        execute: ({ language: nextLang }) => {
          const code = String(nextLang || '').trim().toLowerCase() as Language;
          setLanguage(code);
          return { language: code };
        },
      },
      {
        name: 'change_theme_mode',
        description: 'Change display theme mode (light or dark).',
        inputSchema: {
          type: 'object',
          properties: {
            theme: { type: 'string', enum: ['light', 'dark'] },
          },
          required: ['theme'],
        },
        execute: ({ theme: nextTheme }) => {
          const mode = nextTheme === 'dark' ? 'dark' : 'light';
          setTheme(mode);
          return { theme: mode };
        },
      },
      {
        name: 'change_font_scale',
        description: 'Change font visibility scale (normal or large).',
        inputSchema: {
          type: 'object',
          properties: {
            fontSize: { type: 'string', enum: ['normal', 'large'] },
          },
          required: ['fontSize'],
        },
        execute: ({ fontSize: nextSize }) => {
          const size = nextSize === 'large' ? 'large' : 'normal';
          setFontSize(size);
          return { fontSize: size };
        },
      },
      {
        name: 'clear_offline_storage',
        description: 'Clear cached IndexedDB price records stored locally.',
        inputSchema: { type: 'object', properties: {} },
        execute: async () => {
          await handleClearCache();
          return { cleared: true };
        },
      },
    ],
  });

  return (
    <div className="space-y-6 pb-8">
      {/* Editorial Masthead */}
      <section className="space-y-1.5">
        <p className="text-xs font-semibold text-canopy dark:text-canopy-bright">
          {t('preferencesAndDisplay')} · {copy.eyebrow}
        </p>
        <h1 className="font-display font-semibold text-2xl sm:text-3xl text-ink tracking-tight">
          {t('settingsTitle')}
        </h1>
        <p className="text-sm text-ink-muted max-w-2xl leading-relaxed">{t('settingsSubtitle')}</p>
      </section>

      {/* Theme Mode & Font Size Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding={5} className="bg-surface">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-canopy-soft text-canopy dark:text-canopy-bright shrink-0">
                {theme === 'dark' ? (
                  <Moon weight="duotone" className="w-5 h-5" />
                ) : (
                  <Sun weight="duotone" className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="font-display font-semibold text-base text-ink">{copy.themeTitle}</h2>
                <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{copy.themeDesc}</p>
              </div>
            </div>

            <SegmentedControl
              value={theme}
              onChange={(val) => setTheme(val === 'dark' ? 'dark' : 'light')}
              label={copy.themeTitle}
              size="lg"
              layout="fill"
            >
              <SegmentedControlItem
                value="light"
                label={copy.themeLightTitle}
                icon={<Sun weight={theme === 'light' ? 'fill' : 'regular'} className="w-4 h-4" />}
              />
              <SegmentedControlItem
                value="dark"
                label={copy.themeDarkTitle}
                icon={<Moon weight={theme === 'dark' ? 'fill' : 'regular'} className="w-4 h-4" />}
              />
            </SegmentedControl>

            <p className="text-[11px] font-mono text-ink-muted px-1">
              {theme === 'light' ? copy.themeLightDesc : copy.themeDarkDesc}
            </p>
          </div>
        </Card>

        <Card padding={5} className="bg-surface">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-saffron-soft text-saffron-text shrink-0">
                <TextAa weight="duotone" className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-base text-ink">{t('fontSizeTitle')}</h2>
                <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{t('fontSizeDesc')}</p>
              </div>
            </div>

            <SegmentedControl
              value={fontSize}
              onChange={(val) => setFontSize(val === 'large' ? 'large' : 'normal')}
              label={t('fontSizeTitle')}
              size="lg"
              layout="fill"
            >
              <SegmentedControlItem value="normal" label={t('fontNormal')} />
              <SegmentedControlItem value="large" label={t('fontLarge')} />
            </SegmentedControl>

            <p className="text-[11px] font-mono text-ink-muted px-1">
              {fontSize === 'large' ? 'High-visibility 18px+ Indic scale active' : '16px editorial balanced base scale'}
            </p>
          </div>
        </Card>
      </div>

      {/* Regional Dialect & Language Directory */}
      <Card padding={6} className="bg-surface">
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-canopy-soft text-canopy dark:text-canopy-bright shrink-0">
                <Globe weight="duotone" className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-base text-ink">
                  {t('languageSectionTitle')}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{t('languageDesc')}</p>
                <p className="text-[11px] text-ink-muted mt-1">
                  Support disclosure: Hindi, Punjabi, and English have complete UI &amp; voice localization. Marathi, Gujarati, Bengali, Telugu, Tamil, Kannada, and Malayalam provide core navigation + Cloud STT with English fallback for secondary technical labels.
                </p>
              </div>
            </div>

            <span className="text-xs font-mono text-ink-muted shrink-0">
              {activeLangMeta?.label ?? language} ({activeLangMeta?.bcp47 ?? 'hi-IN'})
            </span>
          </div>

          <div data-testid="settings-language-search">
            <TextInput
              label={t('languageSectionTitle')}
              isLabelHidden
              value={langSearch}
              onChange={setLangSearch}
              placeholder={copy.searchLangPlaceholder}
              startIcon={<MagnifyingGlass weight="bold" className="w-4 h-4" />}
              hasClear
              size="lg"
              width="100%"
            />
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            role="radiogroup"
            aria-label={t('languageSectionTitle')}
          >
            {filteredLanguages.map((item) => {
              const active = language === item.code;
              const supportInfo = languageSupportMap?.[item.code];
              const isFullCoverage =
                supportInfo?.uiCoverage === 'COMPLETE' || ['hi', 'pa', 'en'].includes(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  role="radio"
                  data-testid={`settings-language-${item.code}`}
                  aria-checked={active}
                  onClick={() => setLanguage(item.code)}
                  className={`p-4 rounded-xl border text-left transition-colors duration-150 cursor-pointer space-y-1.5 ${
                    active
                      ? 'bg-canopy-soft border-canopy'
                      : 'bg-surface-subtle/60 border-line hover:border-canopy/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-display font-semibold text-sm text-ink truncate">
                        {item.label}
                      </span>
                      {active && (
                        <Check weight="bold" className="w-3.5 h-3.5 text-canopy dark:text-canopy-bright shrink-0" />
                      )}
                    </div>
                    <span
                      className={`font-mono text-xs shrink-0 ${
                        active ? 'text-canopy dark:text-canopy-bright font-semibold' : 'text-ink-muted'
                      }`}
                    >
                      {item.bcp47}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-canopy dark:text-canopy-bright">
                    {item.greeting}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                    <span className="truncate">
                      {item.name} · {item.script}
                    </span>
                    <span
                      className={`font-mono shrink-0 ${
                        isFullCoverage ? 'text-canopy dark:text-canopy-bright' : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {isFullCoverage ? 'Complete' : 'Core + STT'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Optional Account & Cross-Device Watchlist Sync */}
      <Card padding={5} className="bg-surface">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-canopy-soft text-canopy dark:text-canopy-bright shrink-0">
              <UserCircle weight="duotone" className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-base text-ink">
                {language === 'hi'
                  ? 'वॉचलिस्ट सिंक खाता (वैकल्पिक)'
                  : language === 'pa'
                  ? 'ਵਾਚਲਿਸਟ ਸਿੰਕ ਖਾਤਾ (ਵਿਕਲਪਿਕ)'
                  : 'Account & Watchlist Sync (Optional)'}
              </h2>
              <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                {firebaseUser
                  ? `Signed in as ${firebaseUser.displayName || firebaseUser.email}. Your saved crops and preferred mandis sync via PostgreSQL.`
                  : 'Browse mandis without login, or sign in with Google (Firebase Auth) to sync saved crops and alert rules across devices.'}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {firebaseUser ? (
              <Button
                label="Sign Out"
                variant="secondary"
                size="md"
                isLoading={authBusy}
                icon={<SignOut weight="bold" className="w-4 h-4" />}
                onClick={handleSignOut}
              />
            ) : (
              <Button
                label={isFirebaseAuthConfigured ? 'Sign In with Google' : 'Sign-In Unavailable'}
                variant="primary"
                size="md"
                isDisabled={!isFirebaseAuthConfigured}
                isLoading={authBusy}
                onClick={handleSignIn}
              />
            )}
          </div>
        </div>
      </Card>

      {/* Voice Profile & Offline Storage Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding={5} className="bg-surface">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-canopy-soft text-canopy dark:text-canopy-bright shrink-0">
                <SpeakerHigh weight="duotone" className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-base text-ink">
                  {copy.voiceEngineTitle}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                  {copy.voiceEngineDesc}
                </p>
              </div>
            </div>

            <Divider />

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Selected Voice Dialect</span>
                <span className="font-mono font-semibold text-ink">
                  {activeLangMeta?.name ?? 'Hindi'} ({activeLangMeta?.bcp47 ?? 'hi-IN'})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Gnani STT / TTS</span>
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    isOnline ? 'text-canopy dark:text-canopy-bright' : 'text-saffron-text'
                  }`}
                >
                  {isOnline ? (
                    <WifiHigh weight="bold" className="w-3.5 h-3.5" />
                  ) : (
                    <WifiSlash weight="bold" className="w-3.5 h-3.5" />
                  )}
                  <span>{health?.services?.gnaniVoice?.status || (isOnline ? t('connected') : t('offline'))}</span>
                </span>
              </div>
            </div>
          </div>
        </Card>

        <Card padding={5} className="bg-surface">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-surface-subtle border border-line text-ink shrink-0">
                  <Database weight="duotone" className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-semibold text-base text-ink">
                    {copy.offlineStorageTitle}
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {copy.offlineRecordsSaved}:{' '}
                    <span className="font-mono tnum font-semibold text-ink">{cachedCount}</span>
                  </p>
                </div>
              </div>
              <span className="font-mono tnum text-xs text-ink-muted shrink-0">
                {cachedCount} rows
              </span>
            </div>

            <div data-testid="settings-clear-cache">
              <Button
                label={copy.clearCacheBtn}
                variant="destructive"
                size="lg"
                width="100%"
                icon={<Trash weight="duotone" className="w-4 h-4" />}
                isDisabled={cachedCount === 0}
                onClick={handleClearCache}
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Citizen Service Session Privacy & Data Erasure */}
      <div id="service-privacy" data-testid="service-privacy-settings">
        <Card padding={5} className="bg-surface">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-surface-subtle border border-line text-ink shrink-0">
                <ShieldCheck weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright" />
              </div>
              <div className="space-y-0.5">
                <h2 className="font-display font-semibold text-base text-ink">
                  {language === 'hi'
                    ? 'नागरिक सेवा सत्र गोपनीयता और डेटा हटाना'
                    : language === 'pa'
                    ? 'ਨਾਗਰਿਕ ਸੇਵਾ ਸੈਸ਼ਨ ਗੋਪਨੀਯਤਾ ਅਤੇ ਡੇਟਾ ਮਿਟਾਉਣਾ'
                    : 'Citizen Service Session Privacy & Data Control'}
                </h2>
                <p className="text-xs text-ink-muted leading-relaxed">
                  {activeServiceSessionId
                    ? language === 'hi'
                      ? `सक्रिय सेवा सत्र (#${activeServiceSessionId.slice(-6)}) के लिए एक्सेस बंद करें या सारा इतिहास स्थायी रूप से हटाएं।`
                      : language === 'pa'
                      ? `ਸਰਗਰਮ ਸੇਵਾ ਸੈਸ਼ਨ (#${activeServiceSessionId.slice(-6)}) ਦੀ ਪਹੁੰਚ ਬੰਦ ਕਰੋ ਜਾਂ ਸਾਰਾ ਇਤਿਹਾਸ ਮਿਟਾਓ।`
                      : `Revoke access or permanently erase conversation history and prepared case summaries for your active session (#${activeServiceSessionId.slice(-6)}).`
                    : language === 'hi'
                    ? 'इस ब्राउज़र में अभी कोई सक्रिय नागरिक सेवा सत्र नहीं है।'
                    : language === 'pa'
                    ? 'ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਫਿਲਹਾਲ ਕੋਈ ਸਰਗਰਮ ਸੇਵਾ ਸੈਸ਼ਨ ਨਹੀਂ ਹੈ।'
                    : 'No active citizen service session is stored in this browser right now.'}
                </p>
              </div>
            </div>

            {activeServiceSessionId && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-testid="revoke-session-btn"
                    disabled={servicePrivacyBusy || !isOnline}
                    onClick={() => void handleRevokeServiceSession()}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-line-strong bg-surface-subtle text-xs sm:text-sm font-semibold text-ink cursor-pointer disabled:opacity-50"
                  >
                    {language === 'hi'
                      ? 'सत्र एक्सेस बंद करें'
                      : language === 'pa'
                      ? 'ਸੈਸ਼ਨ ਪਹੁੰਚ ਬੰਦ ਕਰੋ'
                      : 'Revoke Session Access'}
                  </button>

                  <button
                    type="button"
                    data-testid="delete-session-btn"
                    disabled={servicePrivacyBusy || !isOnline}
                    onClick={() => setConfirmDeleteServiceOpen(true)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-danger/35 bg-danger-soft text-xs sm:text-sm font-semibold text-danger inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash weight="duotone" className="w-4 h-4" />
                    <span>
                      {language === 'hi'
                        ? 'मेरा सेवा सत्र और इतिहास हटाएं'
                        : language === 'pa'
                        ? 'ਮੇਰਾ ਸੇਵਾ ਸੈਸ਼ਨ ਅਤੇ ਡੇਟਾ ਮਿਟਾਓ'
                        : 'Delete My Session & Data'}
                    </span>
                  </button>
                </div>

                {confirmDeleteServiceOpen && (
                  <div className="rounded-xl border border-danger/35 bg-danger-soft p-3.5 space-y-2.5 text-xs">
                    <p className="text-danger font-medium">
                      {language === 'hi'
                        ? 'क्या आप वाकई अपना सेवा सत्र, बातचीत और केस फ़ाइल स्थायी रूप से हटाना चाहते हैं?'
                        : language === 'pa'
                        ? 'ਕੀ ਤੁਸੀਂ ਪੱਕੇ ਤੌਰ ਤੇ ਆਪਣਾ ਸੇਵਾ ਸੈਸ਼ਨ ਅਤੇ ਕੇਸ ਫਾਈਲ ਮਿਟਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ?'
                        : 'Permanently delete your service session, conversation history, and prepared case summary?'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="confirm-delete-session-btn"
                        disabled={servicePrivacyBusy}
                        onClick={() => void handleDeleteServiceSession()}
                        className="min-h-[44px] px-4 rounded-lg bg-danger text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {language === 'hi'
                          ? 'हाँ, स्थायी रूप से हटाएं'
                          : language === 'pa'
                          ? 'ਹਾਂ, ਪੱਕੇ ਤੌਰ ਤੇ ਮਿਟਾਓ'
                          : 'Confirm Permanent Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteServiceOpen(false)}
                        className="min-h-[44px] px-4 rounded-lg border border-line bg-surface text-ink cursor-pointer"
                      >
                        {t('cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* System Architecture Summary */}
      <Card variant="muted" padding={5}>
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <Cpu weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright" />
            <span>{copy.archStackTitle}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border-y border-line py-3">
            <div className="space-y-0.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted block">
                Market Data Source
              </span>
              <span className="font-mono font-semibold text-ink">Agmarknet Live API &amp; Verified Catalog</span>
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted block">
                Application Runtime
              </span>
              <span className="font-mono font-semibold text-ink">Node.js + Express + React 19 PWA</span>
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted block">
                Offline &amp; Privacy
              </span>
              <span className="font-mono font-semibold text-ink">IndexedDB Cache + SHA-256 Tokens</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-ink-muted">
            <ShieldCheck weight="fill" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
            <span>{t('systemArchitecturePreview')}</span>
          </div>
        </div>
      </Card>
    </div>
  );
};
