import { useSyncExternalStore } from 'react';

import { createAnalysisRequests, type RequestState } from '@/lib/analysis-requests';
import { consentStore } from '@/lib/consent-store';
import { analyzeTradition, fetchAnalysis, type TraditionId } from '@/lib/traditions';

export const traditionRequests = createAnalysisRequests({
  authorize: consentStore.assertFresh,
  generate: async (dreamId, tradition) => {
    const { data, error } = await analyzeTradition(dreamId, tradition);
    if (error) throw error;
    if (!data) throw new Error('empty response');
    return data;
  },
  loadSaved: fetchAnalysis,
});

export function useTraditionRequest(dreamId: string, tradition: TraditionId): RequestState {
  return useSyncExternalStore(traditionRequests.subscribe, () =>
    traditionRequests.get(dreamId, tradition),
  );
}
