import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Spacing } from '@/constants/theme';

type EmptyStateProps = {
  title: string;
  body: string;
  showArch?: boolean;
};

export function EmptyState({ title, body }: EmptyStateProps) {
  return (
    <View style={styles.wrap} accessibilityRole="summary">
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
  body: {
    lineHeight: 24,
  },
});
