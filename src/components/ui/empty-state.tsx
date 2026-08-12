import { StyleSheet, View } from 'react-native';

import { MotifAppear } from '@/components/motifs/motif-appear';
import { ThresholdArchArtwork } from '@/components/motifs/threshold-arch';
import { AppText } from '@/components/ui/app-text';
import { Spacing } from '@/constants/theme';

type EmptyStateProps = {
  title: string;
  body: string;
  /** Complete threshold-arch illustration for empty compositions. */
  showArch?: boolean;
};

export function EmptyState({ title, body, showArch = false }: EmptyStateProps) {
  return (
    <View style={styles.wrap} accessibilityRole="summary">
      {showArch ? (
        <MotifAppear>
          <View style={styles.art} accessibilityElementsHidden>
            <ThresholdArchArtwork size={88} tone="plum" opacity={0.88} />
          </View>
        </MotifAppear>
      ) : null}
      <AppText variant="subtitle">{title}</AppText>
      <AppText variant="body" tone="mist" style={styles.body}>
        {body}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.two,
    paddingVertical: Spacing.five,
    alignItems: 'flex-start',
  },
  art: {
    alignSelf: 'center',
    marginBottom: Spacing.two,
  },
  body: {
    lineHeight: 24,
  },
});
