import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

/**
 * Runs `refresh` whenever the screen gains focus or the app returns to the
 * foreground, so a screen left open overnight does not keep showing yesterday.
 */
export function useFocusRefresh(refresh: () => Promise<void>): void {
  useFocusEffect(
    useCallback(() => {
      void refresh();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void refresh();
      });
      return () => subscription.remove();
    }, [refresh]),
  );
}
