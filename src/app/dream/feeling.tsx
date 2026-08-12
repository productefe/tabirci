import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { Surface } from '@/components/ui/surface';
import { Spacing } from '@/constants/theme';
import { setDreamDraft } from '@/lib/dream-draft';

/** Sadece his — valid journal entry path (/dream/feeling → /dream/tags) */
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
        <AppText variant="editorial">Sadece his</AppText>
        <AppText variant="body" tone="mist" style={styles.body}>
          Rüyayı hatırlamasan da uyanış hali bir kayıttır. Ana duygunu, yoğunluğunu ve uykunun
          nasıl geçtiğini işaretle — bu da günlükte yerini alır.
        </AppText>
      </View>

      <Surface variant="bordered" padded style={styles.note}>
        <AppText variant="label" tone="mist">
          Bu kayıtta
        </AppText>
        <AppText variant="body">
          Ses veya uzun metin yok. Duygu, yoğunluk, netlik ve isteğe bağlı kabus işareti yeterli.
        </AppText>
      </Surface>

      <View style={styles.footer}>
        <AppButton
          label="Hissi etiketle"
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
  note: {
    gap: Spacing.two,
  },
  footer: {
    gap: Spacing.two,
  },
});
