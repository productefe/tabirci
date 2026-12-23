import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { hasUnseenPatternInsight } from '@/lib/pattern-insight-seen';
import { buildPrimaryInsight, fetchPatternsSnapshot } from '@/lib/patterns';

/** True when Patterns has a new insight the user has not claimed yet. */
export function usePatternInsightBadge(): boolean {
  const [unseen, setUnseen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const snapshot = await fetchPatternsSnapshot();
        if (cancelled || snapshot.error || snapshot.dreamCount === 0) {
          if (!cancelled) setUnseen(false);
          return;
        }
        const insight = buildPrimaryInsight(snapshot);
        const next = await hasUnseenPatternInsight(insight.title, insight.body);
        if (!cancelled) setUnseen(next);
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  return unseen;
}
