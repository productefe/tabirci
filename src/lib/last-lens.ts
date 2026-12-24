import AsyncStorage from '@react-native-async-storage/async-storage';

import { TRADITIONS, type TraditionId } from '@/lib/traditions';

const KEY = 'tabirci.interpretation.lastLens.v1';

export const DEFAULT_LENS: TraditionId = 'turk_islam';

/** Last lens the user picked on this device; default when missing or unknown. */
export async function loadLastLens(): Promise<TraditionId> {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    return TRADITIONS.find((t) => t.id === saved)?.id ?? DEFAULT_LENS;
  } catch {
    return DEFAULT_LENS;
  }
}

/** Remembered lens if it has a saved analysis, else the first that has one, else remembered. */
export function pickInitialLens(remembered: TraditionId, saved: Set<TraditionId>): TraditionId {
  if (saved.has(remembered)) return remembered;
  return TRADITIONS.find((t) => saved.has(t.id))?.id ?? remembered;
}

export function saveLastLens(lens: TraditionId): void {
  void AsyncStorage.setItem(KEY, lens).catch(() => {});
}
