import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const SLIDES = [
  {
    eyebrow: 'Kaydet',
    title: 'Rüyanı kaydet',
    body: 'Rüyanı sesle, yazıyla veya yalnızca hissinle kaydet.',
  },
  {
    eyebrow: 'Anla',
    title: 'Gelenekleri ayrı ayrı incele',
    body: 'Farklı yorum geleneklerini ayrı ayrı incele.',
  },
  {
    eyebrow: 'Keşfet',
    title: 'Tekrarlarını gör',
    body: 'Zamanla kendi tekrar eden sembol ve duygularını gör.',
  },
  {
    eyebrow: 'Gizlilik',
    title: 'Kişisel arşivin',
    body: 'Kayıtların kişisel arşivinin parçasıdır. Verilerin sana aittir; istediğin zaman dışa aktarabilir veya hesabını silebilirsin. Yorumlar sembolik farkındalık içindir — tıbbi değerlendirme değildir.',
  },
] as const;

/** Short product intro — no skip (product requires completing into permissions). */
export default function OnboardingIntroScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

  function handleNext() {
    if (isLast) {
      router.push('/onboarding/permissions');
      return;
    }
    setIndex((current) => current + 1);
  }

  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.screen}>
      <View style={styles.content}>
        <View style={styles.top}>
          <AppText variant="brand">Tabirci</AppText>
          <AppText variant="meta" tone="mist">
            {index + 1} / {SLIDES.length}
          </AppText>
        </View>

        <View style={styles.dots} accessibilityElementsHidden>
          {SLIDES.map((_, i) => (
            <View
              key={SLIDES[i].eyebrow}
              style={[
                styles.dot,
                {
                  backgroundColor: i === index ? theme.primary : theme.border,
                  width: i === index ? 18 : 8,
                },
              ]}
            />
          ))}
        </View>

        <View style={styles.copy}>
          <AppText variant="label" tone="primary">
            {slide.eyebrow}
          </AppText>
          <AppText variant="editorial">{slide.title}</AppText>
          <AppText variant="body" tone="mist" style={styles.body}>
            {slide.body}
          </AppText>
        </View>
      </View>

      <AppButton
        label={isLast ? 'Devam' : 'İleri'}
        accessibilityLabel={isLast ? 'İzinlere devam et' : 'Sonraki adım'}
        onPress={handleNext}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingBottom: Spacing.three,
    gap: Spacing.four,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.four,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: Spacing.three,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  dot: {
    height: 8,
    borderRadius: Radius.full,
  },
  copy: {
    gap: Spacing.three,
  },
  body: {
    lineHeight: 26,
  },
});
