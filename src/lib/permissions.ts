import { requestRecordingPermissionsAsync } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export async function requestMicrophonePermission(): Promise<boolean> {
  const result = await requestRecordingPermissionsAsync();
  return result.granted;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('morning-reminder', {
      name: 'Sabah hatırlatması',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export type NotificationPermissionState = 'granted' | 'denied' | 'undetermined';

/** Read-only permission snapshot for settings UI. */
export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return 'granted';
  }
  if (current.status === Notifications.PermissionStatus.DENIED || current.canAskAgain === false) {
    return 'denied';
  }
  return 'undetermined';
}
