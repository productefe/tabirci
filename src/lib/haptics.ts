import { AccessibilityInfo, Platform, Vibration } from 'react-native';

async function motionAllowed(): Promise<boolean> {
  try {
    return !(await AccessibilityInfo.isReduceMotionEnabled());
  } catch {
    return true;
  }
}

/**
 * Haptics via platform Vibration — no extra dependency.
 * iOS has limited Vibration support; Android gets short pulses.
 */

export async function hapticLight(): Promise<void> {
  if (!(await motionAllowed())) return;
  if (Platform.OS === 'web') return;
  try {
    Vibration.vibrate(Platform.OS === 'android' ? 12 : 1);
  } catch {
    // ignore
  }
}

export async function hapticSelection(): Promise<void> {
  if (!(await motionAllowed())) return;
  if (Platform.OS === 'web') return;
  try {
    Vibration.vibrate(Platform.OS === 'android' ? 8 : 1);
  } catch {
    // ignore
  }
}

export async function hapticSuccess(): Promise<void> {
  if (!(await motionAllowed())) return;
  if (Platform.OS === 'web') return;
  try {
    if (Platform.OS === 'android') {
      Vibration.vibrate([0, 20, 40, 20]);
    } else {
      Vibration.vibrate(1);
    }
  } catch {
    // ignore
  }
}

export async function hapticWarning(): Promise<void> {
  if (!(await motionAllowed())) return;
  if (Platform.OS === 'web') return;
  try {
    if (Platform.OS === 'android') {
      Vibration.vibrate([0, 30, 50, 30]);
    } else {
      Vibration.vibrate([0, 40]);
    }
  } catch {
    // ignore
  }
}
