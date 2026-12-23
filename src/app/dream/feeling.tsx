import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { setDreamDraft } from '@/lib/dream-draft';

/** His ekle — valid journal entry path (/dream/feeling → /dream/tags) */
export default function FeelingOnlyScreen() {
  const router = useRouter();

  function handleContinue() {
    setDreamDraft({
      inputType: 'feeling_only',
    });
    router.replace('/dream/tags');
  }

  return (
    <Screen edges={['bottom']} contentStyle={styles.content}>
      <View style={styles.copy}>
        <AppText variant="editorial">His ekle</AppText>
        <AppText variant="body" tone="mist" style={styles.body}>
          Rüyayı hatırlamasan da uyanış hali bir kayıttır. Ana duygunu işaretle — bu da günlükte
          yerini alır.
        </AppText>
      </View>

      <View style={styles.footer}>
        <AppButton
          label="Devam"
          accessibilityLabel="His kaydına devam et ve etiketle"
          onPress={handleContinue}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: Spacing.three,
  },
  copy: {
    gap: Spacing.three,
    marginTop: Spacing.four,
  },
  body: {
    lineHeight: 26,
  },
  footer: {
    gap: Spacing.two,
  },
});
