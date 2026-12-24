import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Pearl, type PearlKind } from '@/components/pearl';
import { AppText } from '@/components/ui/app-text';
import { Border, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { nightStringLabel, streakTitle, type NightString } from '@/lib/pattern-count';

const PEARL = 22;
const SAG = 12;
const THREAD_TOP = PEARL / 2 + 1;
const HEIGHT = THREAD_TOP + SAG + PEARL / 2 + 1;
const SLIDE_MS = 450;
const WEEKDAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const LEGEND: { kind: PearlKind; label: string }[] = [
  { kind: 'dream', label: 'Rüya' },
  { kind: 'dreamless', label: 'Rüyasız gece' },
  { kind: 'empty', label: 'Boş gün' },
];

/** Today's pearl slides in once; undoing it lets the next one slide in again. */
let settledPearl: string | null = null;

function weekday(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}

/** Height of the hanging thread at `x`; the same parabola as the drawn curve. */
function threadY(x: number, width: number): number {
  'worklet';
  const t = x / width;
  return THREAD_TOP + 4 * SAG * t * (1 - t);
}

function TodayPearl({ id, kind, x, width }: { id: string; kind: PearlKind; x: number; width: number }) {
  const away = useSharedValue(settledPearl === id ? 0 : 1);

  useEffect(() => {
    settledPearl = id;
    away.set(
      withTiming(0, {
        duration: SLIDE_MS,
        easing: Easing.out(Easing.cubic),
        // Jumps straight into place when "Reduce Motion" is on.
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [away, id]);

  const style = useAnimatedStyle(() => {
    const at = x + (width - x) * away.value;
    return {
      opacity: 1 - away.value,
      transform: [{ translateX: at - x }, { translateY: threadY(at, width) - threadY(x, width) }],
    };
  });

  return (
    <Animated.View style={style}>
      <Pearl kind={kind} size={PEARL} />
    </Animated.View>
  );
}

type PearlStringProps = {
  /** Null when the string could not be loaded. */
  nights: NightString | null;
  userId: string;
  /** Outer width of the card. */
  width: number;
};

export function PearlString({ nights, userId, width }: PearlStringProps) {
  const theme = useTheme();
  const inner = width - 2 * (Spacing.three + Border.hairline);
  const todayEmpty = nights?.week[nights.week.length - 1].kind === 'empty';

  useEffect(() => {
    if (todayEmpty) settledPearl = null;
  }, [todayEmpty]);

  const card = [styles.card, { backgroundColor: theme.card, borderColor: theme.border }];
  if (!nights) {
    return (
      <View style={card}>
        <AppText variant="caption" tone="mist">
          Dizi yüklenemedi.
        </AppText>
      </View>
    );
  }

  const { week, streak } = nights;
  const last = week.length - 1;
  return (
    <View accessible accessibilityLabel={nightStringLabel(nights)} style={card}>
      <View style={styles.head}>
        <AppText variant="subtitle" style={styles.title}>
          {streakTitle(streak)}
        </AppText>
        <AppText variant="meta" tone="mist">
          Son 7 gün
        </AppText>
      </View>

      <View>
        <View style={{ width: inner, height: HEIGHT }}>
          <Svg width={inner} height={HEIGHT} style={styles.thread}>
            <Path
              d={`M0 ${THREAD_TOP} Q${inner / 2} ${THREAD_TOP + 2 * SAG} ${inner} ${THREAD_TOP}`}
              stroke={theme.gold}
              strokeWidth={1}
              fill="none"
            />
          </Svg>
          {week.map(({ date, kind }, i) => {
            const x = (inner * (i + 0.5)) / week.length;
            const position = { left: x - PEARL / 2, top: threadY(x, inner) - PEARL / 2 };
            const id = `${userId}:${date}`;
            return (
              <View key={date} style={[styles.pearl, position]}>
                {i === last && kind !== 'empty' ? (
                  <TodayPearl key={id} id={id} kind={kind} x={x} width={inner} />
                ) : (
                  <Pearl kind={i === last ? 'open' : kind} size={PEARL} />
                )}
              </View>
            );
          })}
        </View>
        <View style={styles.days}>
          {week.map(({ date }, i) => (
            <AppText
              key={date}
              variant="meta"
              tone={i === last ? 'primary' : 'mist'}
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
              style={styles.day}>
              {i === last ? 'Bugün' : weekday(date)}
            </AppText>
          ))}
        </View>
      </View>

      <View style={styles.legend}>
        {LEGEND.map(({ kind, label }) => (
          <View key={kind} style={styles.legendItem}>
            <Pearl kind={kind} size={12} />
            <AppText variant="meta" tone="mist">
              {label}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: Border.hairline,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  title: { flexShrink: 1 },
  thread: { position: 'absolute', top: 0, left: 0 },
  pearl: { position: 'absolute' },
  days: { flexDirection: 'row', marginTop: Spacing.one },
  day: { flex: 1, textAlign: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: Spacing.one },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
});
