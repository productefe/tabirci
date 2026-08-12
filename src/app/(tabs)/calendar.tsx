import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThresholdArchArtwork } from '@/components/motifs/threshold-arch';
import { AppText } from '@/components/ui/app-text';
import {
  CalendarDayCell,
  type CalendarDayMarker,
} from '@/components/ui/calendar-day-cell';
import { DreamListItem } from '@/components/ui/dream-list-item';
import { HeaderAction } from '@/components/ui/header-action';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { ScreenHeader } from '@/components/ui/screen-header';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchDreamsForMonth, type DreamRow } from '@/lib/dreams';

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const CELL_GAP = 4;

function monthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('tr-TR', {
    month: 'long',
    year: 'numeric',
  });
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

function formatListDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
  });
}

function calendarPreview(dream: DreamRow): string | null {
  if (dream.input_type === 'feeling_only') return null;
  const text = (dream.edited_transcript ?? dream.transcript)?.trim();
  if (!text) return null;
  return text.length > 72 ? `${text.slice(0, 72).trim()}…` : text;
}

function calendarTitle(dream: DreamRow): string {
  if (dream.input_type === 'feeling_only') {
    if (dream.main_emotion) {
      const e = dream.main_emotion;
      return `${e.charAt(0).toLocaleUpperCase('tr-TR')}${e.slice(1)}`;
    }
    return 'His kaydı';
  }
  const title = dream.title?.trim();
  if (title && title !== 'Rüya kaydı' && title !== 'Rüya') return title;
  return 'Rüya';
}

function entryMeta(dream: DreamRow): string {
  const parts: string[] = [];
  if (dream.input_type === 'feeling_only') parts.push('Sadece his');
  else if (dream.input_type === 'voice') parts.push('Ses');
  else parts.push('Yazı');
  if (dream.main_emotion) parts.push(dream.main_emotion);
  if (dream.is_nightmare) parts.push('kâbus');
  return parts.join(' · ');
}

function openDream(router: ReturnType<typeof useRouter>, dream: DreamRow) {
  if (dream.input_type === 'feeling_only') {
    router.push(`/dream/day/${dream.dream_date}`);
  } else {
    router.push(`/dream/interpretation/${dream.id}`);
  }
}

export default function CalendarScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [monthIndex, setMonthIndex] = useState(now.getMonth());
  const [dreams, setDreams] = useState<DreamRow[]>([]);
  const todayKey = dayKey(now.getFullYear(), now.getMonth(), now.getDate());
  const [selectedKey, setSelectedKey] = useState<string | null>(todayKey);

  const gridWidth = Math.min(windowWidth - Spacing.four * 2, MaxContentWidth);
  const cellSize = (gridWidth - CELL_GAP * 6) / 7;

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        setDreams(await fetchDreamsForMonth(year, monthIndex));
      })();
    }, [year, monthIndex, setDreams]),
  );

  const markers = useMemo(() => {
    const map = new Map<string, CalendarDayMarker>();
    for (const dream of dreams) {
      const existing = map.get(dream.dream_date);
      if (!existing) {
        map.set(dream.dream_date, {
          hasDream: true,
          isNightmare: dream.is_nightmare,
          isFeelingOnly: dream.input_type === 'feeling_only',
          multiple: false,
        });
      } else {
        existing.multiple = true;
        existing.isNightmare = existing.isNightmare || dream.is_nightmare;
        existing.isFeelingOnly =
          Boolean(existing.isFeelingOnly) && dream.input_type === 'feeling_only';
      }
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
      <View style={styles.topBar}>
        <AppText variant="label" tone="mist">
          Takvim
        </AppText>
        <HeaderAction
          accessibilityLabel="Ayarlar"
          onPress={() => router.push('/profile')}
        />
      </View>

      <ScreenHeader
        variant="compact"
        align="center"
        title={monthLabel(year, monthIndex)}
        left={
          <IconButton
            icon="chevronLeft"
            accessibilityLabel="Önceki ay"
            tinted={false}
            onPress={() => shiftMonth(-1)}
          />
        }
        right={
          <IconButton
            icon="chevronRight"
            accessibilityLabel="Sonraki ay"
            tinted={false}
            onPress={() => shiftMonth(1)}
          />
        }
      />

      <View
        style={[styles.weekRow, { width: gridWidth }]}
        accessibilityRole="header">
        {WEEKDAYS.map((d) => (
          <View key={d} style={{ width: cellSize, alignItems: 'center' }}>
            <AppText variant="meta" tone="mist">
              {d}
            </AppText>
          </View>
        ))}
      </View>

      <View style={[styles.gridShell, { width: gridWidth, minHeight: cellSize * 6 + CELL_GAP * 5 }]}>
        <View
          key={`${year}-${monthIndex}`}
          style={[styles.grid, { width: gridWidth, gap: CELL_GAP }]}
          accessibilityLabel={`${monthLabel(year, monthIndex)} takvimi`}>
          {cells.map((cell) => {
            if (cell.day === null) {
              return (
                <View
                  key={cell.key}
                  style={{ width: cellSize, height: Math.max(cellSize, 40) }}
                />
              );
            }
            return (
              <CalendarDayCell
                key={cell.key}
                day={cell.day}
                size={cellSize}
                isToday={cell.key === todayKey}
                selected={cell.key === selectedKey}
                marker={markers.get(cell.key)}
                onPress={() => setSelectedKey(cell.key)}
              />
            );
          })}
        </View>
      </View>

      <View
        style={[styles.legend, { width: gridWidth, borderTopColor: theme.border }]}
        accessibilityRole="summary"
        accessibilityLabel="Gösterge: dolu nokta rüya, halka sadece his, baklava kâbus, iki nokta birden fazla kayıt">
        <LegendItem shape="dot" label="Rüya" color={theme.secondary} />
        <LegendItem shape="ring" label="Sadece his" color={theme.warning} />
        <LegendItem shape="diamond" label="Kâbus" color={theme.danger} />
        <LegendItem shape="multi" label="Birden fazla" color={theme.mist} />
      </View>

      <View
        style={[
          styles.dayPanel,
          { width: gridWidth, borderTopColor: theme.border },
        ]}>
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
                <View style={styles.emptyArt} accessibilityElementsHidden>
                  <ThresholdArchArtwork size={72} tone="plum" opacity={0.9} />
                </View>
                <AppText variant="body" tone="mist">
                  Bu günde kayıt yok.
                </AppText>
                <AppText variant="caption" tone="mist">
                  Rüya veya his eklediğinde burada görünür.
                </AppText>
              </View>
            ) : (
              <View style={styles.list}>
                {selectedDreams.map((dream) => (
                  <DreamListItem
                    key={dream.id}
                    title={calendarTitle(dream)}
                    date={formatListDate(dream.dream_date)}
                    meta={entryMeta(dream)}
                    preview={calendarPreview(dream)}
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

function LegendItem({
  shape,
  label,
  color,
}: {
  shape: 'dot' | 'ring' | 'diamond' | 'multi';
  label: string;
  color: string;
}) {
  return (
    <View style={styles.legendItem} accessible accessibilityLabel={label}>
      {shape === 'dot' ? (
        <View style={[styles.legendDot, { backgroundColor: color }]} />
      ) : shape === 'ring' ? (
        <View style={[styles.legendRing, { borderColor: color }]} />
      ) : shape === 'diamond' ? (
        <View style={[styles.legendDiamond, { backgroundColor: color }]} />
      ) : (
        <AppText variant="meta" tone="mist" style={styles.legendMulti}>
          ··
        </AppText>
      )}
      <AppText variant="meta" tone="mist">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.one,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.one,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridShell: {
    overflow: 'hidden',
    alignSelf: 'center',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendRing: {
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
  },
  legendDiamond: {
    width: 6,
    height: 6,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
  legendMulti: {
    fontSize: 11,
    lineHeight: 12,
  },
  dayPanel: {
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
    alignSelf: 'stretch',
    minHeight: 96,
  },
  dayTitle: {
    textTransform: 'capitalize',
  },
  list: {
    gap: 0,
  },
  empty: {
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    alignItems: 'flex-start',
  },
  emptyArt: {
    alignSelf: 'center',
    marginBottom: Spacing.one,
  },
});
