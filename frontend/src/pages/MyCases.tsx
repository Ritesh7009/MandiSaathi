import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderOpen, ArrowRight, Trash, Printer, ShieldCheck } from '@phosphor-icons/react';
import { useLanguage } from '../context/LanguageContext';
import { useHealthCapabilities } from '../hooks/useHealthCapabilities';
import { serviceApi } from '../services/serviceApi';
import {
  formatFriendlyReadinessLabel,
  formatFriendlyStageStep,
} from '../components/service/ReadinessChecklistPanel';
import {
  clearLocalServiceDraft,
  getStoredActiveSessionId,
  listAllLocalDrafts,
  type LocalServiceDraft,
} from '../utils/serviceOfflineDrafts';
import type { ServiceJourneySummary, ServiceSessionSnapshot } from '../types/service';
import { LoadingSpinner } from '../components/LoadingSpinner';

export const MyCases: React.FC = () => {
  const { language } = useLanguage();
  const capabilities = useHealthCapabilities();

  const [sessions, setSessions] = useState<ServiceSessionSnapshot[]>([]);
  const [journeys, setJourneys] = useState<ServiceJourneySummary[]>([]);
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
        const [journeyRes, sessRes] = await Promise.all([
          serviceApi.listJourneys().catch(() => ({ journeys: [], allowDevDemoJourney: false })),
          serviceApi.listUserSessions(),
        ]);
        if (!cancelled) {
          setJourneys(journeyRes.journeys);
          setSessions(sessRes.sessions);
          setAuthNotice(null);
        }
      } catch {
        if (!cancelled) {
          const journeyRes = await serviceApi.listJourneys().catch(() => ({ journeys: [] }));
          if (!cancelled) {
            setJourneys(journeyRes.journeys);
            setAuthNotice(
              language === 'hi'
                ? 'सभी उपकरणों पर सहेजे गए सत्र देखने के लिए सेटिंग्स में साइन इन करें। इस फ़ोन पर आपका सक्रिय सत्र नीचे उपलब्ध है।'
                : language === 'pa'
                ? 'ਸਾਰੇ ਡਿਵਾਈਸਾਂ ਦੇ ਸੈਸ਼ਨ ਵੇਖਣ ਲਈ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਸਾਈਨ ਇਨ ਕਰੋ। ਤੁਹਾਡਾ ਮੌਜੂਦਾ ਸੈਸ਼ਨ ਹੇਠਾਂ ਹੈ।'
                : 'Sign in via Settings to view cross-device saved cases. Your active browser session appears below.',
            );
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [capabilities.serviceNavigatorEnabled, language]);

  const getJourneyTitle = (journeyCode: string): string => {
    const match = journeys.find((j) => j.journeyCode === journeyCode);
    if (!match) {
      return language === 'hi'
        ? 'किसान सेवा तैयारी सत्र'
        : language === 'pa'
        ? 'ਕਿਸਾਨ ਸੇਵਾ ਤਿਆਰੀ ਸੈਸ਼ਨ'
        : 'Farmer Public Service Guidance';
    }
    return language === 'hi'
      ? match.titleHi
      : language === 'pa' && match.titlePa
      ? match.titlePa
      : match.titleEn;
  };

  const copy =
    language === 'hi'
      ? {
          title: 'मेरे सेवा मामले और नोट्स',
          subtitle: 'अपने सक्रिय सेवा सत्र, प्रिंट करने योग्य सारांश और ऑफ़लाइन नोट्स यहाँ देखें।',
          openNavigator: 'सेवा मार्गदर्शक खोलें',
          activeBrowserTitle: 'इस डिवाइस पर सक्रिय सत्र',
          activeBrowserHint: 'अपनी चल रही बातचीत या दस्तावेज़ सूची यहीं से आगे बढ़ाएं।',
          resumeSession: 'सत्र खोलें',
          savedSessionsTitle: 'खाते से जुड़े सत्र',
          noSaved: 'कोई अतिरिक्त सहेजा गया सत्र नहीं मिला।',
          localDraftsTitle: 'स्थानीय ऑफ़लाइन नोट्स',
          noDrafts: 'कोई स्थानीय ऑफ़लाइन नोट सहेजा नहीं गया है।',
          clearDraft: 'हटाएं',
          openPrintable: 'प्रिंट सारांश',
          privacyLink: 'सत्र हटाने या गोपनीयता नियंत्रण के लिए सेटिंग्स खोलें',
          stepLabel: (n: number) => `चरण ${n} / 5`,
        }
      : language === 'pa'
      ? {
          title: 'ਮੇਰੇ ਸੇਵਾ ਕੇਸ ਅਤੇ ਨੋਟ',
          subtitle: 'ਆਪਣੇ ਸਰਗਰਮ ਸੇਵਾ ਸੈਸ਼ਨ, ਪ੍ਰਿੰਟਯੋਗ ਸਾਰ ਅਤੇ ਆਫ਼ਲਾਈਨ ਨੋਟ ਇੱਥੇ ਵੇਖੋ।',
          openNavigator: 'ਸੇਵਾ ਮਾਰਗਦਰਸ਼ਕ ਖੋਲ੍ਹੋ',
          activeBrowserTitle: 'ਇਸ ਡਿਵਾਈਸ ਤੇ ਸਰਗਰਮ ਸੈਸ਼ਨ',
          activeBrowserHint: 'ਆਪਣੀ ਚੱਲ ਰਹੀ ਗੱਲਬਾਤ ਜਾਂ ਦਸਤਾਵੇਜ਼ ਸੂਚੀ ਇੱਥੋਂ ਜਾਰੀ ਰੱਖੋ।',
          resumeSession: 'ਸੈਸ਼ਨ ਖੋਲ੍ਹੋ',
          savedSessionsTitle: 'ਖਾਤੇ ਨਾਲ ਜੁੜੇ ਸੈਸ਼ਨ',
          noSaved: 'ਕੋਈ ਹੋਰ ਸੰਭਾਲਿਆ ਸੈਸ਼ਨ ਨਹੀਂ ਮਿਲਿਆ।',
          localDraftsTitle: 'ਲੋਕਲ ਆਫ਼ਲਾਈਨ ਨੋਟ',
          noDrafts: 'ਕੋਈ ਲੋਕਲ ਨੋਟ ਨਹੀਂ ਹੈ।',
          clearDraft: 'ਮਿਟਾਓ',
          openPrintable: 'ਪ੍ਰਿੰਟ ਸਾਰ',
          privacyLink: 'ਸੈਸ਼ਨ ਮਿਟਾਉਣ ਜਾਂ ਗੋਪਨੀਯਤਾ ਲਈ ਸੈਟਿੰਗਾਂ ਖੋਲ੍ਹੋ',
          stepLabel: (n: number) => `ਪੜਾਅ ${n} / 5`,
        }
      : {
          title: 'My Citizen Service Cases & Notes',
          subtitle: 'Resume your active guidance session, print prepared summaries, or review saved offline notes.',
          openNavigator: 'Open Service Navigator',
          activeBrowserTitle: 'Active Session on This Device',
          activeBrowserHint: 'Continue your ongoing conversation and checklist right where you left off.',
          resumeSession: 'Resume Session',
          savedSessionsTitle: 'Account-Linked Sessions',
          noSaved: 'No account-linked sessions found.',
          localDraftsTitle: 'Local Offline Notes',
          noDrafts: 'No local offline notes stored.',
          clearDraft: 'Clear',
          openPrintable: 'Printable Summary',
          privacyLink: 'Manage session privacy or erase data in Settings',
          stepLabel: (n: number) => `Step ${n} of 5`,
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
            <div className="space-y-0.5">
              <p className="text-xs text-ink-muted">{copy.activeBrowserHint}</p>
              <span className="font-mono text-[11px] text-ink-subtle">
                Ref #{activeBrowserSessionId.slice(-6)}
              </span>
            </div>
            <Link
              to={`/service?session=${encodeURIComponent(activeBrowserSessionId)}`}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-canopy-soft text-canopy dark:text-canopy-bright text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <span>{copy.resumeSession}</span>
              <ArrowRight weight="bold" className="w-4 h-4" />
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
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-canvas/30"
              >
                <div className="space-y-0.5">
                  <div className="text-xs sm:text-sm font-semibold text-ink">
                    {getJourneyTitle(s.journeyCode)}
                  </div>
                  <div className="text-xs text-ink-muted">
                    {copy.stepLabel(formatFriendlyStageStep(s.currentStage))} ·{' '}
                    {formatFriendlyReadinessLabel(s.readinessSummary.readinessStatus, language)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {s.latestCaseFileRef && (
                    <a
                      href={serviceApi.getPrintableCaseUrl(s.latestCaseFileRef)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-3.5 rounded-lg border border-line bg-surface text-xs font-medium text-ink inline-flex items-center gap-1.5"
                    >
                      <Printer weight="duotone" className="w-4 h-4" />
                      <span>{copy.openPrintable}</span>
                    </a>
                  )}
                  <Link
                    to={`/service?session=${encodeURIComponent(s.sessionPublicId)}`}
                    className="min-h-[44px] px-4 rounded-lg bg-canopy text-white text-xs font-semibold inline-flex items-center gap-1"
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
                    Ref #{d.sessionPublicId.slice(-6)}
                  </div>
                  <p className="text-xs text-ink break-words">{d.noteText}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearLocalServiceDraft(d.sessionPublicId);
                    setDrafts(listAllLocalDrafts());
                  }}
                  className="min-h-[44px] px-3.5 rounded-lg border border-line text-xs text-danger inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Trash weight="duotone" className="w-3.5 h-3.5" />
                  <span>{copy.clearDraft}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex items-center gap-2 text-xs text-ink-muted px-1">
        <ShieldCheck weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
        <Link to="/settings#service-privacy" className="hover:underline">
          {copy.privacyLink}
        </Link>
      </div>
    </div>
  );
};
