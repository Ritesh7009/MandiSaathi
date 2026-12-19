import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { BrandLogo } from './ui/BrandLogo';
import { formatIndianDateNumeric, getIstTodayIso } from '../utils/format';
import { ShieldCheck, Plant, Scales, TrendUp, Bank, BookOpenText, HandsPraying, FolderOpen } from '@phosphor-icons/react';
import { useHealthCapabilities } from '../hooks/useHealthCapabilities';

export const Footer: React.FC = () => {
  const { language, t } = useLanguage();
  const { serviceNavigatorEnabled } = useHealthCapabilities();
  const todayLabel = formatIndianDateNumeric(getIstTodayIso());

  const labels =
    language === 'hi'
      ? {
          navAria: 'फ़ुटर नेविगेशन',
          crops: 'फसल ज्ञान',
          sources: 'स्रोत: Agmarknet (data.gov.in) · राज्य कृषि विपणन बोर्ड · Open-Meteo · ICAR',
          disclaimer: 'भाव सांकेतिक हैं; अंतिम सौदा मंडी की प्रत्यक्ष नीलामी एवं तौल पर निर्भर करता है।',
          privacy: 'गोपनीयता नीति',
          terms: 'नियम एवं शर्तें',
          disclosures: 'डेटा प्रकटीकरण',
          support: 'सहायता',
          updated: `अंतिम अपडेट: ${todayLabel}`,
        }
      : language === 'pa'
      ? {
          navAria: 'ਫੁੱਟਰ ਨੈਵੀਗੇਸ਼ਨ',
          crops: 'ਫ਼ਸਲ ਗਿਆਨ',
          sources: 'ਸਰੋਤ: Agmarknet (data.gov.in) · ਰਾਜ ਮੰਡੀ ਬੋਰਡ · Open-Meteo · ICAR',
          disclaimer: 'ਭਾਅ ਸੰਕੇਤਕ ਹਨ; ਅੰਤਿਮ ਸੌਦਾ ਮੰਡੀ ਦੀ ਸਿੱਧੀ ਬੋਲੀ ਅਤੇ ਤੋਲ ਉੱਤੇ ਨਿਰਭਰ ਕਰਦਾ ਹੈ।',
          privacy: 'ਗੋਪਨੀਯਤਾ ਨੀਤੀ',
          terms: 'ਨਿਯਮ ਅਤੇ ਸ਼ਰਤਾਂ',
          disclosures: 'ਡੇਟਾ ਖੁਲਾਸਾ',
          support: 'ਸਹਾਇਤਾ',
          updated: `ਆਖ਼ਰੀ ਅੱਪਡੇਟ: ${todayLabel}`,
        }
      : {
          navAria: 'Footer navigation',
          crops: 'All Crops',
          sources: 'Sources: Agmarknet (data.gov.in) · State APMC Boards · Open-Meteo · ICAR',
          disclaimer: 'Prices are indicative; final trade depends on live APMC auction and weighment.',
          privacy: 'Privacy Policy',
          terms: 'Terms',
          disclosures: 'Disclosures',
          support: 'Support',
          updated: `Updated: ${todayLabel}`,
        };

  return (
    <footer className="mt-6 border-t border-line bg-surface-subtle/70 text-xs text-ink-muted py-6 mb-20 md:mb-0">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-5 border-b border-line">
          <div className="space-y-1.5 max-w-lg">
            <div className="flex items-center gap-2 text-ink font-display font-bold text-sm">
              <BrandLogo size={24} className="w-6 h-6 rounded-md shrink-0" />
              <span>{t('appTitle')}</span>
              <span aria-hidden="true" className="text-ink-subtle font-normal">·</span>
              <span className="text-xs font-mono font-normal text-ink-muted">
                APMC · ICAR · IMD
              </span>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              {t('footerNotice')} {labels.disclaimer}
            </p>
          </div>

          <nav aria-label={labels.navAria} className="flex flex-wrap items-center gap-4 text-xs font-medium">
            <Link to="/" data-testid="footer-nav-home" className="inline-flex items-center gap-1.5 hover:text-canopy dark:hover:text-canopy-bright transition-colors">
              <Plant weight="duotone" className="w-3.5 h-3.5" />
              <span>{t('navHome')}</span>
            </Link>
            <Link to="/prices" data-testid="footer-nav-prices" className="inline-flex items-center gap-1.5 hover:text-canopy dark:hover:text-canopy-bright transition-colors">
              <TrendUp weight="duotone" className="w-3.5 h-3.5" />
              <span>{t('navPrices')}</span>
            </Link>
            <Link to="/compare" data-testid="footer-nav-compare" className="inline-flex items-center gap-1.5 hover:text-canopy dark:hover:text-canopy-bright transition-colors">
              <Scales weight="duotone" className="w-3.5 h-3.5" />
              <span>{t('navCompare')}</span>
            </Link>
            <Link to="/crops" data-testid="footer-nav-crops" className="inline-flex items-center gap-1.5 hover:text-canopy dark:hover:text-canopy-bright transition-colors">
              <BookOpenText weight="duotone" className="w-3.5 h-3.5" />
              <span>{labels.crops}</span>
            </Link>
            <Link to="/schemes" data-testid="footer-nav-schemes" className="inline-flex items-center gap-1.5 hover:text-canopy dark:hover:text-canopy-bright transition-colors">
              <Bank weight="duotone" className="w-3.5 h-3.5" />
              <span>{t('navSchemes')}</span>
            </Link>
            {serviceNavigatorEnabled && (
              <>
                <Link to="/service" data-testid="footer-nav-service" className="inline-flex items-center gap-1.5 hover:text-canopy dark:hover:text-canopy-bright transition-colors">
                  <HandsPraying weight="duotone" className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'सेवाएं' : language === 'pa' ? 'ਸੇਵਾਵਾਂ' : 'Service'}</span>
                </Link>
                <Link to="/cases" data-testid="footer-nav-cases" className="inline-flex items-center gap-1.5 hover:text-canopy dark:hover:text-canopy-bright transition-colors">
                  <FolderOpen weight="duotone" className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'मामले' : language === 'pa' ? 'ਕੇਸ' : 'Cases'}</span>
                </Link>
              </>
            )}
          </nav>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-center sm:text-left">
            <ShieldCheck weight="duotone" className="w-4 h-4 text-canopy dark:text-canopy-bright shrink-0" />
            <span>{labels.sources}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 font-medium shrink-0">
            <Link to="/privacy" className="hover:text-canopy dark:hover:text-canopy-bright hover:underline">
              {labels.privacy}
            </Link>
            <Link to="/terms" className="hover:text-canopy dark:hover:text-canopy-bright hover:underline">
              {labels.terms}
            </Link>
            <Link to="/disclosures" className="hover:text-canopy dark:hover:text-canopy-bright hover:underline">
              {labels.disclosures}
            </Link>
            <a href="mailto:7009allthings@gmail.com" className="hover:text-canopy dark:hover:text-canopy-bright hover:underline">
              {labels.support}
            </a>
            <span className="font-mono text-ink-muted tnum">{labels.updated}</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
