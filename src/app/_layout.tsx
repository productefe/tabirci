import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  type Theme,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { BrandedSplashOverlay } from '@/components/branded-splash';
import { Colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { ProfileProvider, useProfile } from '@/providers/profile-provider';

SplashScreen.preventAutoHideAsync();

function buildNavTheme(scheme: 'light' | 'dark'): Theme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = Colors[scheme];
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: c.primary,
      background: c.background,
      card: c.background,
      text: c.ink,
      border: c.border,
      notification: c.primary,
    },
  };
}

function RootNavigator() {
  const { session, initializing } = useAuth();
  const { profile, loading: profileLoading } = useProfile();
  const colorScheme = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const bootstrapping = initializing || (!!session && profileLoading);
  const onboardingCompleted = profile?.onboarding_completed === true;

  return (
    <>
      {!bootstrapping ? (
        <ThemeProvider value={buildNavTheme(scheme)}>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerTintColor: Colors[scheme].primary,
              headerTitleStyle: { color: Colors[scheme].ink, fontWeight: '600' },
              headerStyle: { backgroundColor: Colors[scheme].background },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: Colors[scheme].background },
            }}>
            <Stack.Protected guard={!!session && onboardingCompleted}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="dream" options={{ headerShown: false }} />
              <Stack.Screen
                name="profile/methodology"
                options={{ title: 'Gizlilik & metodoloji' }}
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
          </Stack>
        </ThemeProvider>
      ) : null}
      <BrandedSplashOverlay blocking={bootstrapping} />
    </>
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
