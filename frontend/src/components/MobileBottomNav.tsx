import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Plant,
  TrendUp,
  Scales,
  SquaresFour,
  BookOpenText,
  HandsPraying,
  FolderOpen,
} from '@phosphor-icons/react';
import { useLanguage } from '../context/LanguageContext';
import { useHealthCapabilities } from '../hooks/useHealthCapabilities';

/**
 * Floating Mobile Bottom Dock.
 * Clean solid active pill without delayed layout animation overlap.
 */
export const MobileBottomNav: React.FC = () => {
  const { language, t } = useLanguage();
  const { serviceNavigatorEnabled } = useHealthCapabilities();
  const location = useLocation();

  const isHomeActive =
    location.pathname === '/' ||
    location.pathname === '/assistant' ||
    location.pathname === '/voice';

  const isPricesActive = location.pathname.startsWith('/prices');
  const isCompareActive = location.pathname.startsWith('/compare');
  const isCropsActive = location.pathname.startsWith('/crops');
  const isServiceActive = location.pathname.startsWith('/service');
  const isCasesActive = location.pathname.startsWith('/cases');
  const isMoreActive =
    location.pathname.startsWith('/more') ||
    location.pathname.startsWith('/schemes') ||
    location.pathname.startsWith('/complaints') ||
    location.pathname.startsWith('/settings') ||
    (serviceNavigatorEnabled && (isCompareActive || isCropsActive));

  const items = serviceNavigatorEnabled
    ? [
        { to: '/', label: t('navHome'), icon: Plant, active: isHomeActive, testId: 'mobile-nav-home' },
        { to: '/prices', label: t('navPrices'), icon: TrendUp, active: isPricesActive, testId: 'mobile-nav-prices' },
        {
          to: '/service',
          label: language === 'hi' ? 'सेवा' : language === 'pa' ? 'ਸੇਵਾ' : 'Service',
          icon: HandsPraying,
          active: isServiceActive,
          testId: 'mobile-nav-service',
        },
        {
          to: '/cases',
          label: language === 'hi' ? 'मामले' : language === 'pa' ? 'ਕੇਸ' : 'Cases',
          icon: FolderOpen,
          active: isCasesActive,
          testId: 'mobile-nav-cases',
        },
        { to: '/more', label: t('navMore'), icon: SquaresFour, active: isMoreActive, testId: 'mobile-nav-more' },
      ]
    : [
        { to: '/', label: t('navHome'), icon: Plant, active: isHomeActive, testId: 'mobile-nav-home' },
        { to: '/prices', label: t('navPrices'), icon: TrendUp, active: isPricesActive, testId: 'mobile-nav-prices' },
        { to: '/compare', label: t('navCompare'), icon: Scales, active: isCompareActive, testId: 'mobile-nav-compare' },
        {
          to: '/crops',
          label: language === 'hi' ? 'फसलें' : language === 'pa' ? 'ਫ਼ਸਲਾਂ' : 'Crops',
          icon: BookOpenText,
          active: isCropsActive,
          testId: 'mobile-nav-crops',
        },
        { to: '/more', label: t('navMore'), icon: SquaresFour, active: isMoreActive, testId: 'mobile-nav-more' },
      ];

  return (
    <nav
      aria-label={t('mainNavigation')}
      className="md:hidden fixed bottom-3 left-3 right-3 z-50 ms-glass-dock rounded-2xl shadow-dock p-1.5 pb-[calc(env(safe-area-inset-bottom)+0.35rem)] select-none"
    >
      <div className="grid grid-cols-5 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              data-testid={item.testId}
              className={`relative flex flex-col items-center justify-center min-h-[48px] py-1.5 px-1 rounded-xl transition-colors ${
                item.active ? 'bg-canopy text-white font-semibold shadow-subtle' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon
                weight={item.active ? 'duotone' : 'regular'}
                className="w-5 h-5 relative z-10"
              />
              <span className="text-[11px] mt-0.5 truncate max-w-full px-1 relative z-10">
                {item.label}
              </span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};
