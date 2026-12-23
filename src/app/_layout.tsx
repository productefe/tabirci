import {
  DefaultTheme,
  Stack,
  ThemeProvider,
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
import { EbruTransitionProvider } from '@/components/ebru-transition';
import { Colors, Fonts } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { ProfileProvider, useProfile } from '@/providers/profile-provider';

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

function RootNavigator() {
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
              <Stack.Screen name="dream" options={{ headerShown: false }} />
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
              options={{ title: 'Gizlilik & metodoloji' }}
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
        <RootNavigator />
      </ProfileProvider>
    </AuthProvider>
  );
}
