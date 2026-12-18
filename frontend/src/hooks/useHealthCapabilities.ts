import { useQuery } from '@tanstack/react-query';
import { api } from '../services/apiClient';
import type { HealthResponse } from '../types';

export function useHealthCapabilities() {
  const query = useQuery<HealthResponse | null>({
    queryKey: ['health-capabilities'],
    queryFn: async () => {
      try {
        return await api.checkHealth();
      } catch {
        return null;
      }
    },
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  const serviceNavigator = query.data?.services?.serviceNavigator;
  return {
    isLoading: query.isLoading,
    serviceNavigatorEnabled: Boolean(serviceNavigator?.enabled),
    allowDevDemoJourney: Boolean(serviceNavigator?.allowDevDemoJourney),
    geminiNluConfigured: Boolean(serviceNavigator?.geminiNluConfigured),
  };
}
