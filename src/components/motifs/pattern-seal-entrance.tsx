import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

type PatternSealEntranceProps = {
  children: ReactNode;
  /** Kept for API compatibility; celebrate is a no-op while Reanimated is stubbed. */
  celebrate?: boolean;
};

/**
 * Seal wrapper — static under Expo Go worklets stub (no opacity/scale animation).
 */
export function PatternSealEntrance({ children }: PatternSealEntranceProps) {
  return <View style={styles.anchor}>{children}</View>;
}

const styles = StyleSheet.create({
  anchor: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
