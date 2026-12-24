import {
  DefaultTheme,
  Stack,
  ThemeProvider,
  useSegments,
  type Theme,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import {
  Lora_400Regular,
  Lora_500Medium,
  Lora_600SemiBold,
} from '@expo-google-fonts/lora';
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
} from '@expo-google-fonts/dm-sans';
import { useEffect, useState } from 'react';

import { BrandedSplashOverlay } from '@/components/branded-splash';
import { DropTransitionProvider, useDropTransition } from '@/components/drop-transition';
import { EbruTransitionProvider } from '@/components/ebru-transition';
import { Colors, Fonts } from '@/constants/theme';
import { AiConsentProvider } from '@/providers/ai-consent-provider';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { ProfileProvider, useProfile } from '@/providers/profile-provider';
import { VoiceRecorderProvider } from '@/providers/voice-recorder-provider';

SplashScreen.preventAutoHideAsync();

const SPLASH_TIMEOUT_MS = 4000;

const navTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Colors.primary,
    background: Colors.background,
    card: Colors.background,
    text: Colors.ink,
    border: Colors.border,
    notification: Colors.primary,
  },
};

/** Pages the home screen opens with a drop; they fade back instead of sliding. */
const DROP_PAGES = ['record', 'text', 'feeling'];

/** Only for those pages: a dream opened from the archive keeps the default slide. */
function useDreamAnimation() {
  const { dropping, reduced } = useDropTransition();
  const [root, page]: string[] = useSegments();
  if (dropping && !reduced) return { animation: 'none' } as const;
  if (dropping || (root === 'dream' && DROP_PAGES.includes(page))) {
    return { animation: 'fade', animationDuration: reduced ? 150 : 180 } as const;
  }
  return {};
}

function RootNavigator() {
  const dreamAnimation = useDreamAnimation();
  const { session, initializing } = useAuth();
  const { profile, loading: profileLoading } = useProfile();
  const [fontsLoaded, fontError] = useFonts({
    Lora_400Regular,
    Lora_500Medium,
    Lora_600SemiBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
  });
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timeout = setTimeout(() => setTimedOut(true), SPLASH_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, []);

  const fontsReady = fontsLoaded || Boolean(fontError);
  const bootstrapping = initializing || (!!session && profileLoading);
  const blocking = !timedOut && (!fontsReady || bootstrapping);
  const onboardingCompleted = profile?.onboarding_completed === true;

  return (
    <EbruTransitionProvider>
      {!blocking ? (
        <ThemeProvider value={navTheme}>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerTintColor: Colors.primary,
              headerTitleStyle: {
                color: Colors.ink,
                fontFamily: Fonts.sansSemiBold,
              },
              headerStyle: { backgroundColor: Colors.background },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: Colors.background },
            }}>
            <Stack.Protected guard={!!session && onboardingCompleted}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="dream" options={{ headerShown: false, ...dreamAnimation }} />
              <Stack.Screen
                name="ai-consent"
                options={{ headerShown: false, animation: 'fade' }}
              />
              {__DEV__ ? (
                <Stack.Screen
                  name="dev/motif-gallery"
                  options={{ title: 'Motif galerisi' }}
                />
              ) : null}
            </Stack.Protected>
            <Stack.Protected guard={!!session && !onboardingCompleted}>
              <Stack.Screen name="onboarding" options={{ headerShown: false }} />
            </Stack.Protected>
            <Stack.Protected guard={!session}>
              <Stack.Screen name="sign-in" options={{ headerShown: false }} />
            </Stack.Protected>
            <Stack.Screen
              name="profile/methodology"
              options={{ title: 'Gizlilik & metodoloji', headerBackTitle: 'Geri' }}
            />
          </Stack>
        </ThemeProvider>
      ) : null}
      <BrandedSplashOverlay blocking={blocking} />
    </EbruTransitionProvider>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <ProfileProvider>
        <AiConsentProvider>
          <VoiceRecorderProvider>
            <DropTransitionProvider>
              <RootNavigator />
            </DropTransitionProvider>
          </VoiceRecorderProvider>
        </AiConsentProvider>
      </ProfileProvider>
    </AuthProvider>
  );
}
