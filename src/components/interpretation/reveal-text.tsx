import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui/app-text';
import { Fonts, Spacing } from '@/constants/theme';
import { paragraphs, revealTiming } from '@/lib/analysis-requests';

const REDUCED_FADE_MS = 150;

function Paragraph({
  text,
  animate,
  delay,
  duration,
}: {
  text: string;
  animate: boolean;
  delay: number;
  duration: number;
}) {
  const shown = useSharedValue(animate ? 0 : 1);

  useEffect(() => {
    if (animate) shown.value = withDelay(delay, withTiming(1, { duration }));
  }, [animate, delay, duration, shown]);

  const style = useAnimatedStyle(() => ({ opacity: shown.value }));

  return (
    <Animated.View style={style}>
      <AppText variant="body" style={styles.text}>
        {text}
      </AppText>
    </Animated.View>
  );
}

type RevealTextProps = {
  text: string;
  /** True for a text that has just been written; saved ones appear at once. */
  fresh: boolean;
  reduced: boolean;
  onShown?: () => void;
};

/** Interpretation text; a new one appears softly, paragraph by paragraph. */
export function RevealText({ text, fresh, reduced, onShown }: RevealTextProps) {
  // Fixed at mount: marking the text as seen must not cut the fade short.
  const [animate] = useState(fresh);
  const [still] = useState(reduced);
  const parts = paragraphs(text);

  useEffect(() => {
    if (fresh) onShown?.();
  }, [fresh, onShown]);

  return (
    <View style={styles.wrap}>
      {parts.map((part, index) => (
        <Paragraph
          key={index}
          text={part}
          animate={animate}
          {...(still
            ? { delay: 0, duration: REDUCED_FADE_MS }
            : revealTiming(index, parts.length))}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  text: { fontFamily: Fonts.serif, fontSize: 17, lineHeight: 28 },
});
