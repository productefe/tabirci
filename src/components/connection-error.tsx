import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Covers the app while the account cannot be read, so nothing is guessed about it. */
export function ConnectionError({ onRetry }: { onRetry: () => Promise<void> }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);

  async function retry() {
    setBusy(true);
    await onRetry();
    setBusy(false);
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]} accessibilityViewIsModal>
      <View style={styles.content}>
        <AppText variant="title" style={styles.centered} accessibilityRole="header">
          Bağlantı kurulamadı
        </AppText>
        <AppText variant="body" tone="mist" style={styles.centered}>
          Hesabına ulaşamadık. Rüyaların yerinde duruyor; internetini kontrol edip yeniden dene.
        </AppText>
        <AppButton label="Yeniden dene" loading={busy} disabled={busy} onPress={() => void retry()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  content: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  centered: { textAlign: 'center' },
});
