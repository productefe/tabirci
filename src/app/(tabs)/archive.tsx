import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
  type SectionListData,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Chip } from '@/components/ui/chip';
import { DreamListItem } from '@/components/ui/dream-list-item';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { HeaderAction } from '@/components/ui/header-action';
import { LoadingState } from '@/components/ui/loading-state';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { EMOTIONS, type Emotion } from '@/constants/taxonomies';
import { Border, MaxContentWidth, Spacing, Type } from '@/constants/theme';
import { useTabScreenBottomInset } from '@/hooks/use-tab-screen-bottom-inset';
import { useTheme } from '@/hooks/use-theme';
import { fetchArchiveDreams, filterArchiveDreams } from '@/lib/archive';
import { capitalizeTr, dreamEmotionLabel, dreamPreview, dreamTitle } from '@/lib/dream-display';
import type { DreamRow } from '@/lib/dreams';

type ArchiveSection = {
  title: string;
  monthKey: string;
  data: DreamRow[];
};

function monthKeyFromDate(date: string): string {
  return date.slice(0, 7);
}

function monthTitle(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('tr-TR', {
    month: 'long',
    year: 'numeric',
  });
}

function dateColumn(date: string): { day: string; month: string } {
  const [y, m, d] = date.split('-').map(Number);
  const month = new Date(y, m - 1, d)
    .toLocaleDateString('tr-TR', { month: 'short' })
    .replace('.', '')
    .toLocaleUpperCase('tr-TR');
  return { day: String(d), month };
}

function groupByMonth(dreams: DreamRow[]): ArchiveSection[] {
  const map = new Map<string, DreamRow[]>();
  for (const dream of dreams) {
    const key = monthKeyFromDate(dream.dream_date);
    const list = map.get(key);
    if (list) list.push(dream);
    else map.set(key, [dream]);
  }
  return [...map.entries()].map(([key, data]) => ({
    monthKey: key,
    title: monthTitle(key),
    data,
  }));
}

export default function ArchiveScreen() {
  const router = useRouter();
  const theme = useTheme();
  const tabBottomInset = useTabScreenBottomInset();
  const [loading, setLoading] = useState(true);
  const [dreams, setDreams] = useState<DreamRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [emotion, setEmotion] = useState<Emotion | null>(null);
  const [nightmareOnly, setNightmareOnly] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await fetchArchiveDreams({ emotion, nightmareOnly });
    setDreams(result.data);
    setError(result.error);
    setLoading(false);
  }, [emotion, nightmareOnly]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filtered = useMemo(
    () => filterArchiveDreams(dreams, searchQuery),
    [dreams, searchQuery],
  );
  const sections = useMemo(() => groupByMonth(filtered), [filtered]);

  const hasActiveFilters = Boolean(emotion || nightmareOnly);
  const hasSearch = searchQuery.trim().length > 0;

  const openDream = useCallback(
    (dream: DreamRow) => {
      if (dream.input_type === 'feeling_only') {
        router.push(`/dream/day/${dream.dream_date}`);
      } else {
        router.push(`/dream/interpretation/${dream.id}`);
      }
    },
    [router],
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<DreamRow>) => (
      <DreamListItem
        title={dreamTitle(item)}
        preview={dreamPreview(item)}
        emotion={item.input_type === 'feeling_only' ? null : dreamEmotionLabel(item)}
        nightmare={item.is_nightmare}
        dateColumn={dateColumn(item.dream_date)}
        entryKind={item.input_type === 'feeling_only' ? 'feeling' : 'dream'}
        onPress={() => openDream(item)}
      />
    ),
    [openDream],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: SectionListData<DreamRow, ArchiveSection> }) => (
      <View style={[styles.sectionHeader, { backgroundColor: theme.background }]}>
        <Text style={[Type.sectionHeading, styles.sectionTitle, { color: theme.ink }]}>
          {section.title}
        </Text>
        <View style={[styles.sectionRule, { backgroundColor: theme.gold }]} />
      </View>
    ),
    [theme.background, theme.gold, theme.ink],
  );

  const keyExtractor = useCallback((item: DreamRow) => item.id, []);

  const listEmpty = !loading ? (
    error ? (
      <ErrorState message={error} onRetry={() => void load()} />
    ) : dreams.length === 0 && !hasActiveFilters ? (
      <EmptyState
        showArch
        title="Arşiv boş"
        body="İlk rüyanı veya hissini kaydettiğinde burada kronolojik olarak birikecek."
      />
    ) : hasSearch && filtered.length === 0 ? (
      <EmptyState
        showArch
        title="Arama sonucu yok"
        body={`“${searchQuery.trim()}” ile eşleşen kayıt bulunamadı.`}
      />
    ) : hasActiveFilters && filtered.length === 0 ? (
      <EmptyState
        showArch
        title="Filtreye uyan kayıt yok"
        body="Filtreleri kaldırıp yeniden dene."
      />
    ) : null
  ) : null;

  return (
    <Screen edges={['top']} padded={false} style={styles.root}>
      <View style={styles.chrome}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <AppText variant="title">Arşiv</AppText>
          </View>
          <View style={styles.headerActions}>
            <HeaderAction
              icon="search"
              accessibilityLabel={searchOpen ? 'Aramayı kapat' : 'Ara'}
              selected={searchOpen || hasSearch}
              onPress={() => {
                setSearchOpen((open) => {
                  if (open) setSearchQuery('');
                  return !open;
                });
              }}
            />
          </View>
        </View>

        {searchOpen ? (
          <TextField
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Başlık, metin veya duygu ara…"
            accessibilityLabel="Arşivde ara"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.filtersContent}
        style={styles.filterStrip}
        accessibilityRole="toolbar"
        accessibilityLabel="Arşiv filtreleri">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: nightmareOnly }}
          accessibilityLabel="Kâbus filtresi"
          hitSlop={HIT_SLOP}
          onPress={() => setNightmareOnly((v) => !v)}
          style={[
            styles.nightmareChip,
            {
              backgroundColor: nightmareOnly ? theme.danger : theme.surface,
              borderColor: nightmareOnly ? theme.danger : theme.border,
            },
          ]}>
          <AppText
            variant="label"
            style={{ color: nightmareOnly ? theme.accentContrast : theme.ink }}>
            Kâbus
          </AppText>
        </Pressable>
        {EMOTIONS.map((item) => (
          <Chip
            key={item}
            label={capitalizeTr(item)}
            selected={emotion === item}
            accessibilityLabel={`${item} filtresi`}
            onPress={() => setEmotion((current) => (current === item ? null : item))}
          />
        ))}
      </ScrollView>

      {hasActiveFilters ? (
        <View style={styles.activeFilters}>
          {nightmareOnly ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kâbus filtresini kaldır"
              hitSlop={HIT_SLOP}
              onPress={() => setNightmareOnly(false)}
              style={[
                styles.activeChip,
                { borderColor: theme.danger, backgroundColor: theme.dangerMuted },
              ]}>
              <AppText variant="label" style={{ color: theme.danger }}>
                Kâbus ×
              </AppText>
            </Pressable>
          ) : null}
          {emotion ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${emotion} filtresini kaldır`}
              hitSlop={HIT_SLOP}
              onPress={() => setEmotion(null)}
              style={[
                styles.activeChip,
                { borderColor: theme.primary, backgroundColor: theme.accentMuted },
              ]}>
              <AppText variant="label" style={{ color: theme.primary }}>
                {capitalizeTr(emotion)} ×
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.listShell}>
        {loading ? (
          <LoadingState label="Arşiv yükleniyor…" />
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            renderSectionHeader={renderSectionHeader}
            stickySectionHeadersEnabled
            ListEmptyComponent={listEmpty ?? undefined}
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: tabBottomInset },
              sections.length === 0 && styles.listEmptyGrow,
            ]}
            style={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={12}
            windowSize={8}
          />
        )}
      </View>
    </Screen>
  );
}

const GUTTER = Spacing.three; // 16px — single screen gutter for Archive
const FILTER_EDGE = Spacing.three + Spacing.one;

const styles = StyleSheet.create({
  root: { flex: 1 },
  listShell: { flex: 1 },
  chrome: {
    paddingHorizontal: GUTTER,
    paddingTop: Spacing.two,
    gap: Spacing.three,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.one,
  },
  headerActions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  filterStrip: {
    flexGrow: 0,
    flexShrink: 0,
    marginTop: Spacing.two,
  },
  filtersContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingLeft: FILTER_EDGE,
    paddingRight: FILTER_EDGE,
    paddingVertical: Spacing.one,
  },
  nightmareChip: {
    minHeight: MIN_TOUCH - 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    justifyContent: 'center',
  },
  activeFilters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    paddingHorizontal: GUTTER,
    paddingTop: Spacing.two,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  activeChip: {
    minHeight: 36,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
  },
  list: {
    flex: 1,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  listContent: {
    paddingHorizontal: GUTTER,
  },
  listEmptyGrow: {
    flexGrow: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.one,
  },
  sectionTitle: {
    textTransform: 'capitalize',
  },
  sectionRule: {
    flex: 1,
    height: Border.hairline,
    opacity: 0.4,
  },
});
