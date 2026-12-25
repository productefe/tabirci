import { requestRecordingPermissionsAsync } from 'expo-audio';
import {
  AndroidImportance,
  getPermissionsAsync,
  PermissionStatus,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { REMINDER_ID, type ReminderPermission } from '@/lib/reminder';

export async function requestMicrophonePermission(): Promise<boolean> {
  const result = await requestRecordingPermissionsAsync();
  return result.granted;
}

export async function ensureReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(REMINDER_ID, {
    name: 'Sabah hatırlatması',
    importance: AndroidImportance.DEFAULT,
  });
}

/** Asks at most once: after a refusal only the system settings can change it. */
export async function requestNotificationPermission(): Promise<ReminderPermission> {
  // Android 13 only shows the dialog once a channel exists.
  await ensureReminderChannel();
  const current = await getNotificationPermissionState();
  if (current !== 'undetermined') return current;
  const requested = await requestPermissionsAsync();
  return requested.granted ? 'granted' : 'denied';
}

/** Read-only permission snapshot; never opens a dialog. */
export async function getNotificationPermissionState(): Promise<ReminderPermission> {
  const current = await getPermissionsAsync();
  if (current.granted) {
    return 'granted';
  }
  if (current.status === PermissionStatus.DENIED || current.canAskAgain === false) {
    return 'denied';
  }
  return 'undetermined';
}
