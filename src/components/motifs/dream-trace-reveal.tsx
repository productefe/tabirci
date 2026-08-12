import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { DreamTraceArtwork } from '@/components/motifs/dream-trace';
import { Motion } from '@/constants/motion';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

type DreamTraceRevealProps = {
  width?: number;
  tone?: 'plum' | 'gold';
  onFinished?: () => void;
};

/**
 * Save-success motif. No Reanimated — Expo Go worklets stub cannot drive reveal
 * callbacks reliably, so we show the artwork and finish via timeout.
 */
export function DreamTraceReveal({
  width = 168,
  tone = 'gold',
  onFinished,
}: DreamTraceRevealProps) {
  const reduced = useReducedMotion();
  const finishedRef = useRef(false);

  useEffect(() => {
    finishedRef.current = false;
    const delay = reduced ? 0 : Motion.traceReveal + 50;
    const timeout = setTimeout(() => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onFinished?.();
    }, delay);
    return () => clearTimeout(timeout);
  }, [onFinished, reduced]);

  return (
    <View style={styles.wrap} accessibilityElementsHidden pointerEvents="none">
      <DreamTraceArtwork width={width} tone={tone} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
});
