import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSharedValue, withTiming } from 'react-native-reanimated';

import { DreamlessButton } from '@/components/dreamless-button';
import { HomeScene, LAKE_EDGE_Y, SCENE_SOURCE } from '@/components/home-scene';
import { TezhipDivider } from '@/components/tezhip-divider';
import { MIC_SIZE_EMBEDDED, VoiceCapture } from '@/components/voice-capture';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Pill } from '@/components/ui/chip';
import { Screen } from '@/components/ui/screen';
import { CREDIT_PLACEHOLDER, MaxContentWidth, Spacing, Type } from '@/constants/theme';
import { lastNightMoonLabel } from '@/lib/moon-phase';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/providers/profile-provider';

function greetingForHour(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Günaydın';
  if (hour >= 12 && hour < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

function firstName(displayName: string | null | undefined): string | null {
  const first = displayName?.trim().split(/\s+/)[0];
  if (!first) return null;
  return first.charAt(0).toLocaleUpperCase('tr-TR') + first.slice(1);
}

export default function TodayScreen() {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const { user } = useAuth();
  const { profile } = useProfile();

  const now = new Date();
  const greeting = greetingForHour(now.getHours());
  const name = firstName(profile?.display_name);
  const moonLabel = useMemo(() => lastNightMoonLabel(new Date()), []);

  const sceneWidth = Math.min(windowWidth, MaxContentWidth);
  const sceneScale = sceneWidth / SCENE_SOURCE.width;
  const sceneHeight = SCENE_SOURCE.height * sceneScale;
  // Pull the capture block up so the mic centre sits on the lake's lower edge.
  const captureOverlap =
    sceneHeight - LAKE_EDGE_Y * sceneScale + MIC_SIZE_EMBEDDED / 2 + Spacing.two;

  const level = useSharedValue(0);
  const [listening, setListening] = useState(false);
  const handleLevel = useCallback(
    (next: number | null) => {
      level.set(withTiming(next ?? 0, { duration: 180 }));
      setListening(next !== null);
    },
    [level],
  );

  return (
    <Screen scroll edges={['top']} tabBar padded={false} contentStyle={styles.screen}>
      <View style={styles.header} accessibilityRole="header">
        <AppText variant="subtitle" tone="primary">
          Tabirci
        </AppText>
        <Pill label={`${CREDIT_PLACEHOLDER} kredi`} gold accessibilityLabel={`${CREDIT_PLACEHOLDER} kredi`} />
      </View>

      <View style={styles.greeting}>
        <AppText style={styles.greetingLine} accessibilityRole="header">
          {name ? `${greeting}, ${name}` : greeting}
        </AppText>
        <AppText tone="primary" style={styles.promptLine}>
          Dün gece ne gördün?
        </AppText>
        <View style={styles.divider}>
          <TezhipDivider />
        </View>
      </View>

      <View style={styles.scene}>
        <HomeScene width={sceneWidth} level={level} active={listening} />
      </View>

      <View style={[styles.capture, { marginTop: -captureOverlap }]}>
        <VoiceCapture onLevel={handleLevel} />
      </View>

      {user ? <DreamlessButton key={user.id} userId={user.id} /> : null}

      <AppText variant="meta" tone="secondary" style={styles.moon}>
        {`Dün gece: ${moonLabel}`}
      </AppText>

      <View style={styles.secondary}>
        <AppButton
          label="Yazarak anlat"
          variant="pill"
          icon="pencil"
          accessibilityLabel="Yazarak rüya anlat"
          onPress={() => router.push('/dream/text')}
        />
        <AppButton
          label="His ekle"
          variant="pill"
          icon="heart"
          accessibilityLabel="His kaydı ekle"
          onPress={() => router.push('/dream/feeling')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    paddingTop: Spacing.two,
    paddingBottom: Spacing.four,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  greeting: {
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  greetingLine: {
    ...Type.greeting,
    textAlign: 'center',
  },
  promptLine: {
    ...Type.prompt,
    textAlign: 'center',
    marginTop: Spacing.one,
  },
  divider: {
    marginTop: Spacing.two + Spacing.one,
  },
  scene: {
    alignItems: 'center',
  },
  capture: {
    paddingHorizontal: Spacing.four,
  },
  moon: {
    textAlign: 'center',
  },
  secondary: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    marginTop: Spacing.two + Spacing.one,
  },
});
