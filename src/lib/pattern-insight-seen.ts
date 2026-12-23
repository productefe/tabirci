import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'tabirci.patternInsight.fingerprint.v1';

/** Stable fingerprint for the personal-pattern insight copy. */
export function insightFingerprint(title: string, body: string): string {
  return `${title.trim()}::${body.trim()}`.toLocaleLowerCase('tr-TR');
}

/** True when this insight has not been claimed yet. Does not persist. */
export async function hasUnseenPatternInsight(
  title: string,
  body: string,
): Promise<boolean> {
  const next = insightFingerprint(title, body);
  try {
    const prev = await AsyncStorage.getItem(KEY);
    return prev !== next;
  } catch {
    return false;
  }
}

/**
 * Returns true once when this insight content has never been shown before
 * (first discovery or content change). Persists after claim so it does not repeat.
 */
export async function claimNewPatternInsight(
  title: string,
  body: string,
): Promise<boolean> {
  const next = insightFingerprint(title, body);
  try {
    const prev = await AsyncStorage.getItem(KEY);
    if (prev === next) return false;
    await AsyncStorage.setItem(KEY, next);
    return true;
  } catch {
    return false;
  }
}
