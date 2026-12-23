import { useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { sourceLine, sourceName, sourceRef } from '@/lib/source-label';
import type { AnalysisSource } from '@/lib/traditions';

const SHEET_OFFSET = 320;

/** Muted one-line source note; opens the symbol → source list from the bottom. */
export function SourceLine({ sources }: { sources?: AnalysisSource[] | null }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [offset] = useState(() => new Animated.Value(0));

  // Analyses saved before sources existed have no field at all.
  if (!Array.isArray(sources) || sources.length === 0) return null;

  const line = sourceLine(sources);
  const close = () => setOpen(false);

  function show() {
    offset.setValue(reduced ? 0 : SHEET_OFFSET);
    setOpen(true);
  }

  function slideIn() {
    Animated.timing(offset, {
      toValue: 0,
      duration: reduced ? 0 : 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={line}
        accessibilityHint="Kaynak listesini açar"
        hitSlop={HIT_SLOP}
        onPress={show}
        style={({ pressed }) => [styles.line, { opacity: pressed ? 0.6 : 1 }]}>
        <AppText variant="meta" tone="mist" numberOfLines={1} style={styles.lineText}>
          {line}
        </AppText>
      </Pressable>

      <Modal
        visible={open}
        transparent
        statusBarTranslucent
        animationType={reduced ? 'none' : 'fade'}
        onShow={slideIn}
        onRequestClose={close}>
        <View style={styles.root}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kaynak listesini kapat"
            onPress={close}
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}
          />
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                backgroundColor: theme.background,
                paddingBottom: insets.bottom + Spacing.three,
                transform: [{ translateY: offset }],
              },
            ]}>
            <View style={styles.header}>
              <AppText variant="subtitle">Kaynaklar</AppText>
              <Pressable
                accessibilityRole="button"
                hitSlop={HIT_SLOP}
                onPress={close}
                style={styles.close}>
                <AppText variant="label" tone="primary">
                  Kapat
                </AppText>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.list}>
              {sources.map((source, index) => {
                const ref = sourceRef(source);
                return (
                  <View
                    key={`${source.sembol}-${index}`}
                    style={[styles.item, { borderTopColor: theme.border }]}>
                    <AppText variant="bodyBold">{source.sembol}</AppText>
                    <AppText variant="caption">{sourceName(source)}</AppText>
                    {ref ? (
                      <AppText variant="caption" tone="mist">
                        {ref}
                      </AppText>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  line: { paddingTop: Spacing.two },
  lineText: { fontSize: 12, lineHeight: 16 },
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: MaxContentWidth,
    maxHeight: '70%',
    alignSelf: 'center',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: MIN_TOUCH,
  },
  close: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  list: { paddingBottom: Spacing.two },
  item: {
    gap: Spacing.half,
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
