import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BrandSplash } from '@/constants/theme';

const EXIT_MS = 350;

type BrandedSplashOverlayProps = {
  /** Keep the branded overlay visible while fonts/auth bootstrap. */
  blocking?: boolean;
};

/**
 * Boot splash with no react-native-reanimated / worklets imports.
 * Importing worklets at startup caused Expo Go EXC_BAD_ACCESS (toOptimizedObject).
 */
export function BrandedSplashOverlay({ blocking = false }: BrandedSplashOverlayProps) {
  const [dismissed, setDismissed] = useState(false);
  const [prevBlocking, setPrevBlocking] = useState(blocking);

  if (blocking !== prevBlocking) {
    setPrevBlocking(blocking);
    if (blocking) {
      setDismissed(false);
    }
  }

  useEffect(() => {
    if (blocking) return;
    void SplashScreen.hideAsync();
  }, [blocking]);

  useEffect(() => {
    if (blocking) return;

    const timeout = setTimeout(() => {
      setDismissed(true);
    }, EXIT_MS);

    return () => clearTimeout(timeout);
  }, [blocking]);

  if (!blocking && dismissed) return null;

  return (
    <View
      style={[styles.splashOverlay, blocking ? styles.splashBlocking : styles.splashFloating]}
      pointerEvents="none">
      <AppText variant="brand">Tabirci</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  splashOverlay: {
    backgroundColor: BrandSplash,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  splashBlocking: {
    flex: 1,
  },
  splashFloating: {
    ...StyleSheet.absoluteFill,
  },
});
