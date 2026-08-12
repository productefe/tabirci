import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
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
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTabScreenBottomInset } from '@/hooks/use-tab-screen-bottom-inset';
import { useTheme } from '@/hooks/use-theme';
import { fetchArchiveDreams, filterArchiveDreams } from '@/lib/archive';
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

function formatDisplayDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
  });
}

function inputTypeLabel(dream: DreamRow): string {
  if (dream.input_type === 'feeling_only') return 'Sadece his';
  if (dream.input_type === 'voice') return 'Ses';
  return 'Yazı';
}

function entryTitle(dream: DreamRow): string {
  if (dream.input_type === 'feeling_only') {
    if (!dream.main_emotion) return 'His kaydı';
    return `${dream.main_emotion.charAt(0).toLocaleUpperCase('tr-TR')}${dream.main_emotion.slice(1)}`;
  }
  const fromTitle = dream.title?.trim();
  if (fromTitle && fromTitle !== 'Rüya kaydı' && fromTitle !== 'Rüya') {
    return fromTitle;
  }
  const line = (dream.edited_transcript ?? dream.transcript)?.trim();
  if (line) {
    return line.length > 72 ? `${line.slice(0, 72).trim()}…` : line;
  }
  return 'Rüya';
}

function entryMeta(dream: DreamRow): string {
  const parts = [inputTypeLabel(dream)];
  if (dream.main_emotion) parts.push(dream.main_emotion);
  if (dream.is_nightmare) parts.push('kâbus');
  return parts.join(' · ');
}

function entryPreview(dream: DreamRow): string | null {
  if (dream.input_type === 'feeling_only') return null;
  const text = (dream.edited_transcript ?? dream.transcript)?.trim();
  if (!text) return null;
  const title = entryTitle(dream);
  if (text === title) return null;
  if (title.length > 0 && text.startsWith(title.replace(/…$/, ''))) {
    const rest = text.slice(title.replace(/…$/, '').length).trim();
    return rest ? rest.slice(0, 110) : null;
  }
  return text.slice(0, 90);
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
        title={entryTitle(item)}
        date={formatDisplayDate(item.dream_date)}
        meta={entryMeta(item)}
        preview={entryPreview(item)}
        entryKind={item.input_type === 'feeling_only' ? 'feeling' : 'dream'}
        onPress={() => openDream(item)}
      />
    ),
    [openDream],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: SectionListData<DreamRow, ArchiveSection> }) => (
      <View style={[styles.sectionHeader, { backgroundColor: theme.background }]}>
        <AppText variant="label" tone="mist" style={styles.sectionTitle}>
          {section.title}
        </AppText>
      </View>
    ),
    [theme.background],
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
            <AppText variant="brand">Arşiv</AppText>
            <AppText variant="body" tone="mist">
              Kronolojik rüya günlüğü
            </AppText>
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
            <HeaderAction
              accessibilityLabel="Ayarlar"
              onPress={() => router.push('/profile')}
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
            label={item}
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
              <AppText
                variant="label"
                style={{ color: theme.primary, textTransform: 'capitalize' }}>
                {emotion} ×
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
            ListEmptyComponent={listEmpty}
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
    paddingLeft: GUTTER,
    paddingRight: GUTTER,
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
    paddingTop: Spacing.three,
    paddingBottom: Spacing.one,
  },
  sectionTitle: {
    textTransform: 'capitalize',
  },
});
