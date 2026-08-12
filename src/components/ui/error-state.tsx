import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ErrorStateProps = {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
};

export function ErrorState({
  message,
  onRetry,
  retryLabel = 'Tekrar dene',
}: ErrorStateProps) {
  const theme = useTheme();
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <AppText variant="body" style={{ color: theme.danger, textAlign: 'center' }}>
        {message}
      </AppText>
      {onRetry ? (
        <AppButton label={retryLabel} variant="secondary" onPress={onRetry} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.five,
  },
});
