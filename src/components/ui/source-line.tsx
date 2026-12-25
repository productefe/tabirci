import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { sourceLine, sourceName, sourceRef } from '@/lib/source-label';
import type { AnalysisSource } from '@/lib/traditions';

/** Muted one-line source note; opens the symbol → source list from the bottom. */
export function SourceLine({ sources }: { sources?: AnalysisSource[] | null }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  // Analyses saved before sources existed have no field at all.
  if (!Array.isArray(sources) || sources.length === 0) return null;

  const line = sourceLine(sources);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={line}
        accessibilityHint="Kaynak listesini açar"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.line, { opacity: pressed ? 0.6 : 1 }]}>
        <AppText variant="meta" tone="mist" numberOfLines={1} style={styles.lineText}>
          {line}
        </AppText>
      </Pressable>

      <BottomSheet
        visible={open}
        title="Kaynaklar"
        closeLabel="Kaynak listesini kapat"
        onClose={() => setOpen(false)}>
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
                  {/* A leading mark keeps "«حية» maddesi" left to right. */}
                  {`\u200E${ref}`}
                </AppText>
              ) : null}
            </View>
          );
        })}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  lineText: { fontSize: 12, lineHeight: 16 },
  item: {
    gap: Spacing.half,
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
