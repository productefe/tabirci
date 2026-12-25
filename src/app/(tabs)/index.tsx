import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DreamlessButton } from '@/components/dreamless-button';
import { pressOrigin, useDropTransition } from '@/components/drop-transition';
import { HomeScene, LAKE_EDGE_Y, SCENE_SOURCE } from '@/components/home-scene';
import { TezhipDivider } from '@/components/tezhip-divider';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Pill } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { HIT_SLOP } from '@/components/ui/tokens';
import { CREDITS_UI_ENABLED } from '@/constants/features';
import { MaxContentWidth, Radius, Spacing, Type } from '@/constants/theme';
import { useCredits } from '@/hooks/use-credits';
import { TabBarChromeHeight } from '@/hooks/use-tab-screen-bottom-inset';
import { useTheme } from '@/hooks/use-theme';
import { homeSceneWidth } from '@/lib/capture';
import { lastNightMoonLabel } from '@/lib/moon-phase';
import { requestMicrophonePermission } from '@/lib/permissions';
import { useAiConsent } from '@/providers/ai-consent-provider';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/providers/profile-provider';
import { useVoiceRecorder } from '@/providers/voice-recorder-provider';

const MIC_SIZE = 76;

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
  const theme = useTheme();
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const drop = useDropTransition();
  const voice = useVoiceRecorder();
  const consent = useAiConsent();
  const credits = useCredits();
  const { user } = useAuth();
  const { profile } = useProfile();

  const now = new Date();
  const greeting = greetingForHour(now.getHours());
  const name = firstName(profile?.display_name);
  const moonLabel = useMemo(() => lastNightMoonLabel(new Date()), []);

  const sceneWidth = homeSceneWidth({
    width: Math.min(screen.width, MaxContentWidth),
    height: screen.height - insets.top - insets.bottom - TabBarChromeHeight,
    source: { width: SCENE_SOURCE.width, lakeEdge: LAKE_EDGE_Y },
  });
  const sceneScale = sceneWidth / SCENE_SOURCE.width;
  // Pull the mic up so its centre sits on the lake's lower edge.
  const micOverlap =
    (SCENE_SOURCE.height - LAKE_EDGE_Y) * sceneScale + MIC_SIZE / 2 + Spacing.three;

  const sceneRef = useRef<View>(null);
  const pearl = useSharedValue(0);
  const [micDenied, setMicDenied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const askingMic = useRef(false);

  const originOf = (event: GestureResponderEvent) =>
    pressOrigin(event, { x: screen.width / 2, y: screen.height * 0.7 });

  async function openVoice(event: GestureResponderEvent) {
    if (askingMic.current) return;
    const origin = originOf(event);
    askingMic.current = true;
    setConsentError(null);
    // Known from this session: nothing to wait for. It is read again before sending.
    if (consent.status !== 'granted') {
      setChecking(consent.status === 'unknown');
      let agreed = false;
      try {
        agreed = await consent.ensure();
      } catch (e) {
        setConsentError((e as Error).message);
      }
      setChecking(false);
      if (!agreed) {
        askingMic.current = false;
        return;
      }
    }
    const granted = await requestMicrophonePermission().catch(() => false);
    askingMic.current = false;
    setMicDenied(!granted);
    // Recording starts with the tap, not when its page has opened.
    if (granted && drop.trigger({ kind: 'voice', origin, href: '/dream/record' })) {
      void voice.start();
    }
  }

  return (
    <Screen scroll edges={['top']} tabBar padded={false} contentStyle={styles.screen}>
      <View style={styles.header} accessibilityRole="header">
        <AppText variant="subtitle" tone="primary">
          Tabirci
        </AppText>
        {CREDITS_UI_ENABLED ? <Pill label={`${credits.balance} kredi`} gold /> : null}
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
        <View ref={sceneRef} collapsable={false}>
          <HomeScene width={sceneWidth} pearl={pearl} />
        </View>
      </View>

      <View style={[styles.capture, { marginTop: -micOverlap }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sesle anlat"
          accessibilityState={{ busy: checking }}
          hitSlop={HIT_SLOP}
          onPress={(event) => void openVoice(event)}
          style={({ pressed }) => [
            styles.mic,
            { backgroundColor: pressed ? theme.primaryPressed : theme.primary },
          ]}>
          {checking ? (
            <ActivityIndicator color={theme.accentContrast} />
          ) : (
            <Icon name="mic" size={28} color={theme.accentContrast} />
          )}
        </Pressable>
        <AppText variant="label" tone="primary">
          Sesle anlat
        </AppText>
        {micDenied || consentError || voice.error ? (
          <AppText
            variant="caption"
            tone="danger"
            style={styles.centered}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite">
            {micDenied
              ? 'Mikrofon izni gerekli. İzni açıp yeniden dene.'
              : (consentError ?? voice.error)}
          </AppText>
        ) : null}
        {micDenied ? (
          <AppButton
            label="Ayarları aç"
            variant="ghost"
            accessibilityLabel="Sistem ayarlarını aç"
            onPress={() => void Linking.openSettings()}
          />
        ) : null}
      </View>

      {user ? (
        <DreamlessButton key={user.id} userId={user.id} sceneRef={sceneRef} pearl={pearl} />
      ) : null}

      <AppText variant="meta" tone="mist" style={styles.centered}>
        {`Dün gece: ${moonLabel}`}
      </AppText>

      <View style={styles.secondary}>
        <AppButton
          label="Yazarak anlat"
          variant="pill"
          icon="pencil"
          accessibilityLabel="Yazarak rüya anlat"
          onPress={(event) =>
            drop.trigger({ kind: 'text', origin: originOf(event), href: '/dream/text' })
          }
        />
        <AppButton
          label="His ekle"
          variant="pill"
          icon="heart"
          accessibilityLabel="His kaydı ekle"
          onPress={(event) =>
            drop.trigger({ kind: 'feeling', origin: originOf(event), href: '/dream/feeling' })
          }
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
    paddingTop: Spacing.one,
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
    marginTop: -Spacing.two,
  },
  capture: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  mic: {
    width: MIC_SIZE,
    height: MIC_SIZE,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: {
    textAlign: 'center',
  },
  secondary: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
});
