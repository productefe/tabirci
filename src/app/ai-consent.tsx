import { Link, Stack, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TezhipDivider } from '@/components/tezhip-divider';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { WatercolorWash } from '@/components/watercolor-wash';
import { PRIVACY_HREF } from '@/constants/links';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { consentStore } from '@/lib/consent-store';
import { useAiConsent } from '@/providers/ai-consent-provider';

const POINTS = [
  { title: 'Ne gönderilir', body: 'Sesle anlatırsan ses kaydın, rüya metnin, seçtiğin duygu ve yoğunluğu.' },
  { title: 'Kime', body: 'OpenAI.' },
  { title: 'Neden', body: 'Sesini yazıya çevirmek ve rüyanın tabirini hazırlamak için.' },
];

/** Asked once, before the first recording or interpretation. Raise CONSENT_VERSION with the text. */
export default function AiConsentScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { settle } = useAiConsent();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => settle, [settle]);
  // An answer on its way to the account is not left half-given.
  usePreventRemove(saving, () => {});

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function accept() {
    setSaving(true);
    setFailed(false);
    try {
      await consentStore.grant();
    } catch {
      setSaving(false);
      setFailed(true);
      return;
    }
    setSaving(false);
    // One frame later, so leaving is allowed again.
    requestAnimationFrame(leave);
  }

  function decline() {
    void consentStore.decline();
    leave();
  }

  return (
    <Screen scroll edges={['top', 'bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <View style={styles.washTop} pointerEvents="none">
        <WatercolorWash size={360} color={theme.secondary} seed="consent-lilac" opacity={0.3} />
      </View>
      <View style={styles.washBottom} pointerEvents="none">
        <WatercolorWash size={260} color={theme.gold} seed="consent-gold" opacity={0.14} />
      </View>

      <View style={styles.head}>
        <TezhipDivider />
        <AppText variant="title" style={styles.centered} accessibilityRole="header">
          Rüyan yapay zekâya gönderilsin mi?
        </AppText>
      </View>

      <View style={[styles.points, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {POINTS.map((point) => (
          <View key={point.title} accessible style={styles.point}>
            <AppText variant="label" tone="gold">
              {point.title}
            </AppText>
            <AppText variant="body">{point.body}</AppText>
          </View>
        ))}
      </View>

      <AppText variant="caption" tone="mist" style={styles.centered}>
        {
          'Kabul etmezsen rüyalarını yazarak kaydetmeye devam edebilirsin. Onayını Profil > Gizlilik bölümünden geri çekebilirsin.'
        }
      </AppText>

      <Link href={PRIVACY_HREF} accessibilityRole="link" style={styles.link}>
        <AppText variant="link">Gizlilik & metodoloji</AppText>
      </Link>

      <View style={styles.actions}>
        {failed ? (
          <AppText
            variant="caption"
            tone="danger"
            style={styles.centered}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite">
            Onayın kaydedilemedi. Bağlantına bakıp yeniden dene.
          </AppText>
        ) : null}
        <AppButton label="Kabul ediyorum" loading={saving} onPress={() => void accept()} />
        <AppButton label="Şimdi değil" variant="secondary" disabled={saving} onPress={decline} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: Spacing.five },
  washTop: { position: 'absolute', top: -Spacing.four, right: -150 },
  washBottom: { position: 'absolute', bottom: 40, left: -130 },
  head: { alignItems: 'center', gap: Spacing.three },
  centered: { textAlign: 'center' },
  points: {
    gap: Spacing.three,
    padding: Spacing.four,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  point: { gap: Spacing.half },
  link: { alignSelf: 'center', minHeight: MIN_TOUCH, paddingVertical: Spacing.two + 4 },
  actions: { marginTop: 'auto', gap: Spacing.two },
});
