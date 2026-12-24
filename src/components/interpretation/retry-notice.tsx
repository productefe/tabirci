import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Spacing } from '@/constants/theme';

export function RetryNotice({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.wrap}>
      <AppText
        variant="body"
        tone="mist"
        style={styles.text}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite">
        {message}
      </AppText>
      <AppButton label="Yeniden dene" variant="secondary" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  text: { textAlign: 'center' },
});
