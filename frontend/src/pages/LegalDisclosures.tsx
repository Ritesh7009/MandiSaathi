import React, { useEffect, useMemo } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Card } from '@astryxdesign/core/Card';
import { Banner } from '@astryxdesign/core/Banner';
import { useLanguage } from '../context/LanguageContext';
import { useWebCmdPage } from '../services/webcmdBridge';
import {
  ShieldCheck,
  Database,
  Microphone,
  Trash,
  Scales,
  EnvelopeSimple,
  Plant,
} from '@phosphor-icons/react';

export const LegalDisclosures: React.FC = () => {
  const { language, t } = useLanguage();
  const location = useLocation();

  const activeSection = useMemo(() => {
    if (location.pathname === '/privacy') return 'privacy';
    if (location.pathname === '/terms') return 'terms';
    return 'disclosures';
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname === '/privacy') {
      document.getElementById('section-privacy')?.scrollIntoView({ behavior: 'smooth' });
    } else if (location.pathname === '/terms') {
      document.getElementById('section-terms')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.pathname]);

  useWebCmdPage({
    page: 'legal',
    path: location.pathname,
    title: 'Privacy Policy, Terms & Agricultural Disclosures',
    state: { activeSection },
    selectors: {},
    tools: [],
  });

  const heading =
    language === 'hi'
      ? 'गोपनीयता नीति, उपयोग की शर्तें एवं डेटा प्रकटीकरण'
      : language === 'pa'
      ? 'ਗੋਪਨੀਯਤਾ ਨੀਤੀ, ਵਰਤੋਂ ਦੀਆਂ ਸ਼ਰਤਾਂ ਅਤੇ ਡਾਟਾ ਖੁਲਾਸਾ'
      : 'Privacy Policy, Terms of Use & Data Disclosures';

  const subtitle =
    language === 'hi'
      ? 'मंडी साथी एक स्वतंत्र कृषि सूचना मंच है। यह भारत सरकार, AGMARKNET या CPGRAMS से संबद्ध नहीं है।'
      : language === 'pa'
      ? 'ਮੰਡੀ ਸਾਥੀ ਇੱਕ ਸੁਤੰਤਰ ਖੇਤੀਬਾੜੀ ਜਾਣਕਾਰੀ ਪਲੇਟਫਾਰਮ ਹੈ। ਇਹ ਭਾਰਤ ਸਰਕਾਰ, AGMARKNET ਜਾਂ CPGRAMS ਨਾਲ ਸਿੱਧਾ ਸੰਬੰਧਿਤ ਨਹੀਂ ਹੈ।'
      : 'MandiSaathi is an independent agricultural intelligence platform and is not an official portal of the Government of India, Agmarknet, or CPGRAMS.';

  return (
    <div className="space-y-6 pb-8 max-w-4xl mx-auto">
      <section className="space-y-2">
        <p className="text-xs font-semibold text-canopy dark:text-canopy-bright">
          MandiSaathi Governance · {activeSection.toUpperCase()}
        </p>
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-ink tracking-tight">
          {heading}
        </h1>
        <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">{subtitle}</p>
        <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
          <Link to="/privacy" className="text-canopy dark:text-canopy-bright hover:underline">
            Privacy Policy
          </Link>
          <span className="text-ink-subtle">·</span>
          <Link to="/terms" className="text-canopy dark:text-canopy-bright hover:underline">
            Terms of Use
          </Link>
          <span className="text-ink-subtle">·</span>
          <Link to="/disclosures" className="text-canopy dark:text-canopy-bright hover:underline">
            Data Provenance &amp; Safety Disclosures
          </Link>
        </div>
      </section>

      <Banner status="warning" collapsible={false} title={subtitle} />

      <div className="space-y-5">
        <div id="section-privacy">
          <Card padding={6} className="bg-surface">
            <div className="space-y-3 text-xs sm:text-sm text-ink-muted leading-relaxed">
              <div className="flex items-center gap-2 text-ink font-display font-bold text-base">
                <ShieldCheck weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright" />
                <h2>1. Privacy Policy &amp; Personal Data Protection</h2>
              </div>
              <p>
                Core mandi price lookup, crop advisories, weather checks, and comparison tools do not require user registration or personal identifiers. When you choose to sign in via Firebase Authentication, only your user ID, email, and language preference are stored to sync your watchlist and alert rules across sessions.
              </p>
              <p>
                If you choose to enter a contact phone number on the Mandi Grievance Desk, the platform masks the stored display value and hashes tracking tokens using server-side SHA-256 before persistence. Raw tracking tokens are shown only once upon creation and are never stored in browser <code>localStorage</code> or API responses on lookup.
              </p>
            </div>
          </Card>
        </div>

        <Card padding={6} className="bg-surface">
          <div className="space-y-3 text-xs sm:text-sm text-ink-muted leading-relaxed">
            <div className="flex items-center gap-2 text-ink font-display font-bold text-base">
              <Microphone weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright" />
              <h2>2. Microphone, Speech Recognition &amp; Audio Handling</h2>
            </div>
            <p>
              Microphone access is activated strictly when you tap the Speak or Test Mic button. Recorded 16 kHz mono audio clips are transmitted to the speech gateway solely to transcribe and answer your agricultural query. All active audio tracks and Web Audio analyzers are immediately closed when recording stops, cancels, errors, or when you navigate away.
            </p>
          </div>
        </Card>

        <Card padding={6} className="bg-surface">
          <div className="space-y-3 text-xs sm:text-sm text-ink-muted leading-relaxed">
            <div className="flex items-center gap-2 text-ink font-display font-bold text-base">
              <Trash weight="duotone" className="w-5 h-5 text-saffron" />
              <h2>3. Grievance Ledger Retention &amp; Deletion Policy</h2>
            </div>
            <p>
              Complaint records filed through <code>/complaints</code> generate internal MandiSaathi reference IDs (for example <code>MS-2026-...</code>). They do <strong>not</strong> constitute statutory filings with CPGRAMS or state APMC tribunals.
            </p>
            <p>
              <strong>Retention &amp; Deletion:</strong> Internal complaint records are retained for <strong>365 days</strong> for personal tracking and audit history. You may permanently delete your record at any time from the Track Grievance panel using your Reference Number and private tracking code.
            </p>
          </div>
        </Card>

        <div id="section-terms">
          <Card padding={6} className="bg-surface">
            <div className="space-y-3 text-xs sm:text-sm text-ink-muted leading-relaxed">
              <div className="flex items-center gap-2 text-ink font-display font-bold text-base">
                <Database weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright" />
                <h2>4. Data Provenance, Attribution &amp; Selling Return Disclaimer</h2>
              </div>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>APMC Market Prices:</strong> Sourced from Agmarknet via Open Government Data Platform India (<code>data.gov.in</code>) as <code>OFFICIAL_INGESTION</code>, or verified archival sources labeled <code>HISTORICAL_VERIFIED</code>. Any demonstration rows (<code>DEMO_REFERENCE</code>) are excluded by default from tables, voice answers, and market comparisons.
                </li>
                <li>
                  <strong>Weather Data:</strong> Live district meteorological observations and 3-day forecasts are retrieved from Open-Meteo with explicit observation timestamps. When weather endpoints are unreachable, unavailable/stale status is shown explicitly instead of fabricated temperatures.
                </li>
                <li>
                  <strong>MSP &amp; Welfare Schemes:</strong> Minimum Support Prices reference CACP declarations and public scheme portals linked directly for user verification.
                </li>
                <li>
                  <strong>Selling Return Calculator:</strong> Estimated gross selling amounts, freight deductions, and net selling returns are mathematical estimates based on user-supplied inputs and historical/reported modal rates. They are <strong>not</strong> guaranteed profits; final auction realization depends on grain moisture, quality grades, local APMC bye-laws, and weighment.
                </li>
              </ul>
            </div>
          </Card>
        </div>

        <Card padding={6} className="bg-surface">
          <div className="space-y-3 text-xs sm:text-sm text-ink-muted leading-relaxed">
            <div className="flex items-center gap-2 text-ink font-display font-bold text-base">
              <Plant weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright" />
              <h2>5. Agronomic &amp; Crop Protection Chemical Safety Disclaimer</h2>
            </div>
            <p>
              Varietal calendars, irrigation intervals, nutrient guidelines, and pest notes reference public ICAR / State Agricultural University (SAU) Package of Practices. Fertilizer dosages must be adapted using a recent district Soil Health Card test, and any pesticide or fungicide application must follow registered Central Insecticides Board &amp; Registration Committee (CIB&amp;RC) labels and local Krishi Vigyan Kendra (KVK) guidance.
            </p>
          </div>
        </Card>

        <Card padding={5} className="bg-surface">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5">
              <Scales weight="duotone" className="w-5 h-5 text-canopy dark:text-canopy-bright shrink-0" />
              <span className="font-semibold text-ink">{t('appTitle')} Independent Platform Support</span>
            </div>
            <a
              href="mailto:7009allthings@gmail.com"
              className="inline-flex items-center gap-1.5 font-mono text-canopy dark:text-canopy-bright hover:underline"
            >
              <EnvelopeSimple weight="duotone" className="w-4 h-4" />
              <span>7009allthings@gmail.com</span>
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
};
