import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { WatercolorWash } from '@/components/watercolor-wash';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import {
  CalendarDayCell,
  type CalendarDayMarker,
} from '@/components/ui/calendar-day-cell';
import { DreamListItem } from '@/components/ui/dream-list-item';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import {
  Border,
  EmotionWash,
  MaxContentWidth,
  Spacing,
  Type,
  emotionWashColor,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dreamEmotionLabel, dreamPreview, dreamTitle } from '@/lib/dream-display';
import { fetchDreamlessDates, unmarkDreamless } from '@/lib/dreamless';
import { fetchDreamsForMonth, type DreamRow } from '@/lib/dreams';
import { useAuth } from '@/providers/auth-provider';

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const CELL_GAP = 4;

function monthLabel(year: number, monthIndex: number): string {
  const label = new Date(year, monthIndex, 1).toLocaleDateString('tr-TR', {
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toLocaleUpperCase('tr-TR') + label.slice(1);
}

function dayKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function mondayFirstIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function formatSelectedLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function dominantEmotion(dreams: DreamRow[]): string | null {
  const counts = new Map<string, number>();
  for (const dream of dreams) {
    if (!dream.main_emotion) continue;
    counts.set(dream.main_emotion, (counts.get(dream.main_emotion) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [emotion, count] of counts) {
    if (count > bestCount) {
      best = emotion;
      bestCount = count;
    }
  }
  return best;
}

function openDream(router: ReturnType<typeof useRouter>, dream: DreamRow) {
  if (dream.input_type === 'feeling_only') {
    router.push(`/dream/day/${dream.dream_date}`);
  } else {
    router.push(`/dream/interpretation/${dream.id}`);
  }
}

function MonthArrow({
  direction,
  onPress,
}: {
  direction: 'left' | 'right';
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={direction === 'left' ? 'Önceki ay' : 'Sonraki ay'}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon
        name={direction === 'left' ? 'chevronLeft' : 'chevronRight'}
        size={16}
        color={theme.mist}
      />
    </Pressable>
  );
}

export default function CalendarScreen() {
  const router = useRouter();
  const theme = useTheme();
  const userId = useAuth().user?.id;
  const { width: windowWidth } = useWindowDimensions();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [monthIndex, setMonthIndex] = useState(now.getMonth());
  const [dreams, setDreams] = useState<DreamRow[]>([]);
  const [dreamless, setDreamless] = useState<ReadonlySet<string>>(new Set());
  const todayKey = dayKey(now.getFullYear(), now.getMonth(), now.getDate());
  const [selectedKey, setSelectedKey] = useState<string | null>(todayKey);
  const [removing, setRemoving] = useState(false);
  /** Night whose mark could not be removed. */
  const [removeFailed, setRemoveFailed] = useState<string | null>(null);

  const gridWidth = Math.min(windowWidth - Spacing.four * 2, MaxContentWidth);
  const cellSize = (gridWidth - CELL_GAP * 6) / 7;

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const nights = userId
          ? fetchDreamlessDates(
              userId,
              dayKey(year, monthIndex, 1),
              dayKey(year, monthIndex, new Date(year, monthIndex + 1, 0).getDate()),
            )
          : [];
        const entries = await fetchDreamsForMonth(year, monthIndex);
        if (cancelled) return;
        setDreams(entries);
        // After the dreams, so a pearl never flashes on a day that has one.
        const dates = await nights;
        if (!cancelled) setDreamless(new Set(dates));
      })();
      return () => {
        cancelled = true;
      };
    }, [year, monthIndex, userId, setDreams, setDreamless]),
  );

  const markers = useMemo(() => {
    const byDay = new Map<string, DreamRow[]>();
    for (const dream of dreams) {
      const list = byDay.get(dream.dream_date);
      if (list) list.push(dream);
      else byDay.set(dream.dream_date, [dream]);
    }
    const map = new Map<string, CalendarDayMarker>();
    for (const [key, list] of byDay) {
      const isNightmare = list.some((d) => d.is_nightmare);
      map.set(key, {
        washColor: emotionWashColor(dominantEmotion(list), isNightmare),
        isNightmare,
        isFeelingOnly: list.every((d) => d.input_type === 'feeling_only'),
        count: list.length,
      });
    }
    return map;
  }, [dreams]);

  const cells = useMemo(() => {
    const first = new Date(year, monthIndex, 1);
    const startOffset = mondayFirstIndex(first);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const result: { day: number | null; key: string }[] = [];

    for (let i = 0; i < startOffset; i += 1) {
      result.push({ day: null, key: `empty-${year}-${monthIndex}-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      result.push({ day, key: dayKey(year, monthIndex, day) });
    }
    while (result.length % 7 !== 0) {
      result.push({ day: null, key: `pad-${result.length}` });
    }
    return result;
  }, [year, monthIndex]);

  const selectedDreams = useMemo(() => {
    if (!selectedKey) return [];
    return dreams.filter((d) => d.dream_date === selectedKey);
  }, [dreams, selectedKey]);

  const selectedDreamless = selectedKey !== null && dreamless.has(selectedKey);

  async function removeDreamless(date: string) {
    if (!userId || removing) return;
    setRemoving(true);
    setRemoveFailed(null);
    const removed = await unmarkDreamless(userId, date);
    setRemoving(false);
    if (!removed) {
      setRemoveFailed(date);
      return;
    }
    setDreamless((current) => new Set([...current].filter((key) => key !== date)));
  }

  function shiftMonth(delta: number) {
    const next = new Date(year, monthIndex + delta, 1);
    setYear(next.getFullYear());
    setMonthIndex(next.getMonth());
    setSelectedKey(null);
  }

  return (
    <Screen
      scroll
      edges={['top']}
      tabBar
      contentStyle={{
        alignItems: 'center',
      }}>
      <View style={[styles.monthRow, { width: gridWidth }]} accessibilityRole="header">
        <MonthArrow direction="left" onPress={() => shiftMonth(-1)} />
        <Text style={[Type.monthHeading, { color: theme.ink }]}>
          {monthLabel(year, monthIndex)}
        </Text>
        <MonthArrow direction="right" onPress={() => shiftMonth(1)} />
      </View>

      <View style={[styles.weekRow, { width: gridWidth }]} accessibilityRole="header">
        {WEEKDAYS.map((d) => (
          <View key={d} style={{ width: cellSize, alignItems: 'center' }}>
            <AppText variant="meta" tone="mist">
              {d}
            </AppText>
          </View>
        ))}
      </View>

      <View
        key={`${year}-${monthIndex}`}
        style={[styles.grid, { width: gridWidth, columnGap: CELL_GAP }]}
        accessibilityLabel={`${monthLabel(year, monthIndex)} takvimi`}>
        {cells.map((cell) => {
          if (cell.day === null) {
            return (
              <View
                key={cell.key}
                style={{ width: cellSize, height: Math.max(cellSize, MIN_TOUCH - 4) }}
              />
            );
          }
          return (
            <CalendarDayCell
              key={cell.key}
              dateKey={cell.key}
              day={cell.day}
              size={cellSize}
              isToday={cell.key === todayKey}
              selected={cell.key === selectedKey}
              marker={markers.get(cell.key)}
              dreamless={dreamless.has(cell.key)}
              onPress={() => setSelectedKey(cell.key)}
            />
          );
        })}
      </View>

      <View
        style={[styles.legend, { width: gridWidth }]}
        accessibilityRole="summary"
        accessibilityLabel="Gösterge: renkli leke rüya, bordo leke kâbus">
        <LegendItem label="Rüya" color={EmotionWash.fallback} seed="legend-dream" />
        <LegendItem label="Kâbus" color={EmotionWash.nightmare} seed="legend-nightmare" />
      </View>

      <View style={[styles.dayPanel, { width: gridWidth, borderTopColor: theme.border }]}>
        {selectedKey ? (
          <View key={selectedKey}>
            <AppText
              variant="label"
              tone="mist"
              style={styles.dayTitle}
              accessibilityRole="header">
              {formatSelectedLabel(selectedKey)}
            </AppText>
            {selectedDreams.length === 0 ? (
              <View style={styles.empty} accessibilityRole="summary">
                <AppText variant="body" tone="mist">
                  {selectedDreamless ? 'Rüyasız bir gece.' : 'Bu günde kayıt yok.'}
                </AppText>
                {selectedDreamless ? (
                  <AppButton
                    label="Kaldır"
                    variant="ghost"
                    accessibilityLabel="Rüyasız gece işaretini kaldır"
                    disabled={removing}
                    style={styles.remove}
                    onPress={() => void removeDreamless(selectedKey)}
                  />
                ) : (
                  <AppText variant="caption" tone="mist">
                    Rüya veya his eklediğinde burada görünür.
                  </AppText>
                )}
                {selectedDreamless && removeFailed === selectedKey ? (
                  <AppText variant="meta" tone="danger" accessibilityRole="alert">
                    Kaldırılamadı, yeniden dene.
                  </AppText>
                ) : null}
              </View>
            ) : (
              <View>
                {selectedDreams.map((dream) => (
                  <DreamListItem
                    key={dream.id}
                    title={dreamTitle(dream)}
                    preview={dreamPreview(dream)}
                    emotion={dream.input_type === 'feeling_only' ? null : dreamEmotionLabel(dream)}
                    nightmare={dream.is_nightmare}
                    entryKind={dream.input_type === 'feeling_only' ? 'feeling' : 'dream'}
                    onPress={() => openDream(router, dream)}
                  />
                ))}
              </View>
            )}
          </View>
        ) : (
          <View style={styles.empty} accessibilityRole="summary">
            <AppText variant="body" tone="mist">
              Bir gün seç — o günün kayıtları burada açılır.
            </AppText>
          </View>
        )}
      </View>
    </Screen>
  );
}

function LegendItem({ label, color, seed }: { label: string; color: string; seed: string }) {
  return (
    <View style={styles.legendItem} accessible accessibilityLabel={label}>
      <WatercolorWash size={14} color={color} seed={seed} opacity={0.6} />
      <AppText variant="meta" tone="mist">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.three,
  },
  arrow: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.one,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'center',
  },
  legend: {
    flexDirection: 'row',
    gap: Spacing.four,
    marginTop: Spacing.one,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  dayPanel: {
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: Border.hairline,
    gap: Spacing.two,
    alignSelf: 'stretch',
    minHeight: 96,
  },
  dayTitle: {
    textTransform: 'capitalize',
  },
  remove: {
    paddingHorizontal: 0,
    minWidth: MIN_TOUCH,
  },
  empty: {
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    alignItems: 'flex-start',
  },
});
