import React from 'react';
import { WifiSlash } from '@phosphor-icons/react';
import { useNetwork } from '../context/NetworkContext';
import { useLanguage } from '../context/LanguageContext';

export const NetworkStatusBadge: React.FC = () => {
  const { isOnline } = useNetwork();
  const { t } = useLanguage();

  if (isOnline) {
    return null;
  }

  return (
    <div
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-saffron-soft text-saffron-ink dark:text-saffron border border-saffron/30 whitespace-nowrap shrink-0"
      title="Offline Mode · Serving Cached Mandi Data"
      data-testid="network-status-offline"
      role="status"
    >
      <WifiSlash weight="bold" className="w-3.5 h-3.5 shrink-0" />
      <span>{t('offline')}</span>
    </div>
  );
};
