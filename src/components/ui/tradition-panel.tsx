import { useState } from 'react';
import {
  ActivityIndicator,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { TraditionalLensMark } from '@/components/motifs/traditional-lens-mark';
import { SourceLine } from '@/components/ui/source-line';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AnalysisSource, MatchedTerm } from '@/lib/traditions';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type TraditionPanelProps = {
  title: string;
  creditLabel: string;
  open: boolean;
  loading: boolean;
  error: string | null;
  interpretation?: string | null;
  matchRationale?: string | null;
  matchedTerms?: MatchedTerm[];
  sources?: AnalysisSource[] | null;
  ready?: boolean;
  disabled?: boolean;
  highlightedTerm?: string | null;
  /** Traditional / Sufi lens mark only. */
  showTraditionalMark?: boolean;
  onToggle: () => void;
};

/**
 * One tradition lens — AI text secondary; sources collapsed by default.
 */
export function TraditionPanel({
  title,
  creditLabel,
  open,
  loading,
  error,
  interpretation,
  matchRationale,
  matchedTerms,
  sources,
  ready,
  disabled,
  highlightedTerm,
  showTraditionalMark = false,
  onToggle,
}: TraditionPanelProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);
  const [sourcesOpen, setSourcesOpen] = useState(() => Boolean(highlightedTerm));

  return (
    <View
      style={[
        styles.wrap,
        {
          borderColor: open ? theme.ink : theme.border,
          borderWidth: 1,
          backgroundColor: open ? theme.surfaceElevated : 'transparent',
        },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{
          expanded: open,
          disabled: isDisabled,
          busy: loading,
        }}
        disabled={isDisabled}
        hitSlop={HIT_SLOP}
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          onToggle();
        }}
        style={({ pressed }) => [
          styles.header,
          { opacity: isDisabled ? 0.45 : pressed ? 0.8 : 1 },
        ]}>
        <View style={styles.headerText}>
          <View style={styles.titleRow}>
            {showTraditionalMark ? (
              <TraditionalLensMark size={20} tone="plum" />
            ) : null}
            <AppText variant="bodyBold" style={styles.titleText}>
              {title}
            </AppText>
          </View>
          <AppText variant="meta" tone="mist">
            {ready ? 'Hazır' : loading ? 'Analiz ediliyor…' : creditLabel}
          </AppText>
        </View>
        <AppText variant="label" tone="mist">
          {open ? '−' : '+'}
        </AppText>
      </Pressable>

      {open ? (
        <View style={styles.body}>
          <AppText variant="label" tone="mist">
            Yapay zekâ yorumu
          </AppText>
          {loading ? (
            <View style={styles.loadingBlock} accessibilityLabel="Analiz hazırlanıyor">
              <View style={[styles.placeholder, { backgroundColor: theme.surface }]} />
              <View
                style={[
                  styles.placeholder,
                  styles.placeholderShort,
                  { backgroundColor: theme.surface },
                ]}
              />
              <View style={styles.loadingRow}>
                <ActivityIndicator color={theme.primary} />
                <AppText variant="caption" tone="mist">
                  Analiz hazırlanıyor…
                </AppText>
              </View>
            </View>
          ) : error ? (
            <AppText variant="body" style={{ color: theme.danger }}>
              {error}
            </AppText>
          ) : interpretation ? (
            <AppText variant="summary" style={styles.text}>
              {interpretation}
            </AppText>
          ) : (
            <AppText variant="caption" tone="mist">
              Açarak bu geleneğe göre analiz başlat.
            </AppText>
          )}

          {!loading && !error && ((matchedTerms && matchedTerms.length > 0) || matchRationale) ? (
            <View style={[styles.sources, { borderTopColor: theme.border }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: sourcesOpen }}
                accessibilityLabel="Eşleşen semboller ve gerekçe"
                hitSlop={HIT_SLOP}
                onPress={() => {
                  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  setSourcesOpen((v) => !v);
                }}
                style={styles.sourcesHeader}>
                <AppText variant="label" tone="mist">
                  Eşleşen semboller ve gerekçe
                </AppText>
                <AppText variant="meta" tone="mist">
                  {sourcesOpen ? 'Gizle' : 'Göster'}
                </AppText>
              </Pressable>

              {sourcesOpen ? (
                <View style={styles.sourcesBody}>
                  {matchedTerms && matchedTerms.length > 0
                    ? matchedTerms.map((term, index) => {
                        const active =
                          highlightedTerm &&
                          term.terim.toLocaleLowerCase('tr-TR') ===
                            highlightedTerm.toLocaleLowerCase('tr-TR');
                        return (
                          <View
                            key={`${term.terim}-${index}`}
                            style={[
                              styles.termBlock,
                              {
                                borderColor: active ? theme.primary : theme.border,
                                backgroundColor: active ? theme.accentMuted : 'transparent',
                              },
                            ]}>
                            <AppText variant="bodyBold">{term.terim}</AppText>
                            <AppText variant="caption" tone="mist" style={styles.text}>
                              {term.hassas ? term.anlam : `Sözlük: ${term.anlam}`}
                            </AppText>
                            {term.anlayis ? (
                              <AppText variant="caption" tone="mist" style={styles.text}>
                                Anlayış: {term.anlayis}
                              </AppText>
                            ) : null}
                            {term.reason ? (
                              <AppText variant="caption" tone="mist" style={styles.text}>
                                AI gerekçe: {term.reason}
                              </AppText>
                            ) : null}
                          </View>
                        );
                      })
                    : matchRationale ? (
                        <AppText variant="caption" tone="mist" style={styles.text}>
                          {matchRationale}
                        </AppText>
                      ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {!loading && !error && interpretation ? <SourceLine sources={sources} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 12,
    overflow: 'hidden',
    padding: Spacing.three,
    gap: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: MIN_TOUCH,
  },
  headerText: { flex: 1, gap: 2, minWidth: 0 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  titleText: {
    flex: 1,
    minWidth: 0,
  },
  body: { gap: Spacing.two, marginTop: Spacing.one },
  text: { lineHeight: 26 },
  loadingBlock: { gap: Spacing.two },
  loadingArt: {
    alignSelf: 'center',
    marginBottom: Spacing.one,
  },
  placeholder: {
    height: 14,
    borderRadius: 6,
    width: '100%',
  },
  placeholderShort: {
    width: '72%',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  sources: {
    marginTop: Spacing.two,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
  },
  sourcesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: MIN_TOUCH - 8,
  },
  sourcesBody: {
    gap: Spacing.three,
  },
  termBlock: {
    gap: Spacing.one,
    padding: Spacing.two,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
