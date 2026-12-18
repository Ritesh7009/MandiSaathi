import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderOpen, ArrowRight, Trash, Printer } from '@phosphor-icons/react';
import { useLanguage } from '../context/LanguageContext';
import { useHealthCapabilities } from '../hooks/useHealthCapabilities';
import { serviceApi } from '../services/serviceApi';
import {
  clearLocalServiceDraft,
  getStoredActiveSessionId,
  listAllLocalDrafts,
  type LocalServiceDraft,
} from '../utils/serviceOfflineDrafts';
import type { ServiceSessionSnapshot } from '../types/service';
import { LoadingSpinner } from '../components/LoadingSpinner';

export const MyCases: React.FC = () => {
  const { language } = useLanguage();
  const capabilities = useHealthCapabilities();

  const [sessions, setSessions] = useState<ServiceSessionSnapshot[]>([]);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<LocalServiceDraft[]>([]);
  const activeBrowserSessionId = getStoredActiveSessionId();

  useEffect(() => {
    setDrafts(listAllLocalDrafts());
    if (!capabilities.serviceNavigatorEnabled) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await serviceApi.listUserSessions();
        if (!cancelled) {
          setSessions(res.sessions);
          setAuthNotice(null);
        }
      } catch {
        if (!cancelled) {
          setAuthNotice(
            language === 'hi'
              ? 'केवल लॉग-इन उपयोगकर्ता सभी उपकरणों पर सहेजे गए सत्र देख सकते हैं। आपका सक्रिय ब्राउज़र सत्र नीचे उपलब्ध है।'
              : language === 'pa'
              ? 'ਸਿਰਫ਼ ਲੌਗ-ਇਨ ਵਰਤੋਂਕਾਰ ਸਾਰੇ ਡਿਵਾਈਸਾਂ ਦੇ ਸੈਸ਼ਨ ਵੇਖ ਸਕਦੇ ਹਨ। ਤੁਹਾਡਾ ਮੌਜੂਦਾ ਬ੍ਰਾਊਜ਼ਰ ਸੈਸ਼ਨ ਹੇਠਾਂ ਹੈ।'
              : 'Sign in for cross-device saved sessions. Active browser session and local drafts appear below.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [capabilities.serviceNavigatorEnabled, language]);

  const copy =
    language === 'hi'
      ? {
          title: 'मेरे सेवा मामले और ड्राफ़्ट',
          subtitle: 'अपने सक्रिय सेवा सत्र, केस फ़ाइलें और ऑफ़लाइन नोट्स यहाँ देखें।',
          openNavigator: 'सेवा मार्गदर्शक खोलें',
          activeBrowserTitle: 'इस डिवाइस पर सक्रिय सत्र',
          resumeSession: 'सत्र खोलें',
          savedSessionsTitle: 'खाते से जुड़े सत्र',
          noSaved: 'कोई अतिरिक्त सहेजा गया सत्र नहीं मिला।',
          localDraftsTitle: 'स्थानीय ऑफ़लाइन ड्राफ़्ट',
          noDrafts: 'कोई स्थानीय ड्राफ़्ट सहेजा नहीं गया है।',
          clearDraft: 'हटाएं',
          openPrintable: 'प्रिंट डोज़ियर',
        }
      : language === 'pa'
      ? {
          title: 'ਮੇਰੇ ਸੇਵਾ ਕੇਸ ਅਤੇ ਡਰਾਫਟ',
          subtitle: 'ਆਪਣੇ ਸਰਗਰਮ ਸੇਵਾ ਸੈਸ਼ਨ, ਕੇਸ ਫਾਈਲਾਂ ਅਤੇ ਆਫ਼ਲਾਈਨ ਨੋਟ ਇੱਥੇ ਵੇਖੋ।',
          openNavigator: 'ਸੇਵਾ ਮਾਰਗਦਰਸ਼ਕ ਖੋਲ੍ਹੋ',
          activeBrowserTitle: 'ਇਸ ਡਿਵਾਈਸ ਤੇ ਸਰਗਰਮ ਸੈਸ਼ਨ',
          resumeSession: 'ਸੈਸ਼ਨ ਖੋਲ੍ਹੋ',
          savedSessionsTitle: 'ਖਾਤੇ ਨਾਲ ਜੁੜੇ ਸੈਸ਼ਨ',
          noSaved: 'ਕੋਈ ਹੋਰ ਸੰਭਾਲਿਆ ਸੈਸ਼ਨ ਨਹੀਂ ਮਿਲਿਆ।',
          localDraftsTitle: 'ਲੋਕਲ ਆਫ਼ਲਾਈਨ ਡਰਾਫਟ',
          noDrafts: 'ਕੋਈ ਲੋਕਲ ਡਰਾਫਟ ਨਹੀਂ ਹੈ।',
          clearDraft: 'ਮਿਟਾਓ',
          openPrintable: 'ਪ੍ਰਿੰਟ ਡੋਜ਼ੀਅਰ',
        }
      : {
          title: 'My Citizen Service Cases & Drafts',
          subtitle: 'Resume active guidance sessions, open printable case dossiers, or clear local notes.',
          openNavigator: 'Open Service Navigator',
          activeBrowserTitle: 'Current Browser Session',
          resumeSession: 'Resume Session',
          savedSessionsTitle: 'Account-Linked Sessions',
          noSaved: 'No account-linked sessions found.',
          localDraftsTitle: 'Local Offline Drafts',
          noDrafts: 'No local offline drafts stored.',
          clearDraft: 'Clear',
          openPrintable: 'Printable Dossier',
        };

  if (capabilities.isLoading || loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="space-y-6 pb-8 max-w-5xl" data-testid="my-cases-page">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1">
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-ink tracking-tight inline-flex items-center gap-2">
            <FolderOpen weight="duotone" className="w-7 h-7 text-canopy dark:text-canopy-bright" />
            <span>{copy.title}</span>
          </h1>
          <p className="text-sm text-ink-muted">{copy.subtitle}</p>
        </div>

        <Link
          to="/service"
          className="min-h-[44px] px-4 py-2 rounded-xl bg-canopy text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <span>{copy.openNavigator}</span>
          <ArrowRight weight="bold" className="w-4 h-4" />
        </Link>
      </header>

      {activeBrowserSessionId && (
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-2 shadow-subtle">
          <h2 className="text-sm font-semibold text-ink">{copy.activeBrowserTitle}</h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs text-ink-muted">{activeBrowserSessionId}</span>
            <Link
              to={`/service?session=${encodeURIComponent(activeBrowserSessionId)}`}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-canopy-soft text-canopy dark:text-canopy-bright text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <span>{copy.resumeSession}</span>
              <ArrowRight weight="bold" className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3 shadow-subtle">
        <h2 className="text-sm font-semibold text-ink">{copy.savedSessionsTitle}</h2>
        {authNotice && <p className="text-xs text-ink-muted">{authNotice}</p>}
        {!authNotice && sessions.length === 0 && (
          <p className="text-xs text-ink-muted">{copy.noSaved}</p>
        )}
        {sessions.length > 0 && (
          <div className="divide-y divide-line border border-line rounded-xl overflow-hidden">
            {sessions.map((s) => (
              <div
                key={s.sessionPublicId}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-canvas/30"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-ink">
                    {s.journeyCode} · {s.currentStage}
                  </div>
                  <div className="font-mono text-[11px] text-ink-muted">
                    {s.sessionPublicId} · v{s.version} · {s.readinessSummary.readinessStatus}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {s.latestCaseFileRef && (
                    <a
                      href={serviceApi.getPrintableCaseUrl(s.latestCaseFileRef)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 rounded-lg border border-line bg-surface text-xs font-medium text-ink inline-flex items-center gap-1"
                    >
                      <Printer weight="duotone" className="w-3.5 h-3.5" />
                      <span>{copy.openPrintable}</span>
                    </a>
                  )}
                  <Link
                    to={`/service?session=${encodeURIComponent(s.sessionPublicId)}`}
                    className="min-h-[38px] px-3 rounded-lg bg-canopy text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <span>{copy.resumeSession}</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3 shadow-subtle">
        <h2 className="text-sm font-semibold text-ink">{copy.localDraftsTitle}</h2>
        {drafts.length === 0 ? (
          <p className="text-xs text-ink-muted">{copy.noDrafts}</p>
        ) : (
          <div className="divide-y divide-line border border-line rounded-xl overflow-hidden">
            {drafts.map((d) => (
              <div key={d.sessionPublicId} className="p-3 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="font-mono text-[11px] text-ink-muted">
                    {d.sessionPublicId} · base v{d.baseSessionVersion}
                  </div>
                  <p className="text-xs text-ink break-words">{d.noteText}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearLocalServiceDraft(d.sessionPublicId);
                    setDrafts(listAllLocalDrafts());
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-line text-xs text-danger inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Trash weight="duotone" className="w-3.5 h-3.5" />
                  <span>{copy.clearDraft}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
