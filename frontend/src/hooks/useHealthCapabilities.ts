import { useQuery } from '@tanstack/react-query';
import { api } from '../services/apiClient';
import type { HealthResponse } from '../types';

const CAPABILITIES_CACHE_KEY = 'mandisaathi_service_caps_v1';

function readCachedCaps(): { serviceNavigatorEnabled: boolean; allowDevDemoJourney: boolean; geminiNluConfigured: boolean } | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(CAPABILITIES_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function useHealthCapabilities() {
  const cached = readCachedCaps();
  const query = useQuery<HealthResponse | null>({
    queryKey: ['health-capabilities'],
    queryFn: async () => {
      try {
        const res = await api.checkHealth();
        const sn = res?.services?.serviceNavigator;
        if (sn && typeof window !== 'undefined' && window.sessionStorage) {
          try {
            window.sessionStorage.setItem(
              CAPABILITIES_CACHE_KEY,
              JSON.stringify({
                serviceNavigatorEnabled: Boolean(sn.enabled),
                allowDevDemoJourney: Boolean(sn.allowDevDemoJourney),
                geminiNluConfigured: Boolean(sn.geminiNluConfigured),
              }),
            );
          } catch {
            // Ignore storage quota issues
          }
        }
        return res;
      } catch {
        return null;
      }
    },
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  const serviceNavigator = query.data?.services?.serviceNavigator;
  return {
    isLoading: query.isLoading && !cached,
    serviceNavigatorEnabled: serviceNavigator !== undefined ? Boolean(serviceNavigator.enabled) : Boolean(cached?.serviceNavigatorEnabled),
    allowDevDemoJourney: serviceNavigator !== undefined ? Boolean(serviceNavigator.allowDevDemoJourney) : Boolean(cached?.allowDevDemoJourney),
    geminiNluConfigured: serviceNavigator !== undefined ? Boolean(serviceNavigator.geminiNluConfigured) : Boolean(cached?.geminiNluConfigured),
  };
}
