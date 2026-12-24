import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { featured, MIN_DREAMS } from '@/lib/pattern-count';
import { hasUnseenPatternInsight } from '@/lib/pattern-insight-seen';
import { fetchRecentPatterns } from '@/lib/patterns';

/** True when the Patterns card names a symbol the user has not seen there yet. */
export function usePatternInsightBadge(): boolean {
  const [unseen, setUnseen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const { data } = await fetchRecentPatterns(new Date());
        const card =
          data && data.patterns.dreamCount >= MIN_DREAMS ? featured(data.patterns) : null;
        // Sentence only: the ratio below it changes with every new dream.
        const next = card?.hasSymbol ? await hasUnseenPatternInsight(card.sentence, '') : false;
        if (!cancelled) setUnseen(next);
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  return unseen;
}
