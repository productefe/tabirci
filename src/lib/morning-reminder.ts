import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { ensureReminderChannel, getNotificationPermissionState } from '@/lib/permissions';
import { createReminder, REMINDER_ID, REMINDER_TEXT } from '@/lib/reminder';

const preferenceKey = (userId: string) => `tabirci.reminder.v1.${userId}`;

/** Local notifications do not exist on the web. */
const supported = Platform.OS !== 'web';

export const morningReminder = createReminder({
  readPermission: async () => (supported ? getNotificationPermissionState() : 'denied'),
  readEnabled: async (userId) => {
    const value = await AsyncStorage.getItem(preferenceKey(userId));
    return value === null ? null : value === 'on';
  },
  writeEnabled: (userId, enabled) =>
    AsyncStorage.setItem(preferenceKey(userId), enabled ? 'on' : 'off'),
  cancel: async () => {
    if (supported) await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  },
  schedule: async ({ hour, minute }) => {
    if (!supported) return;
    await ensureReminderChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: REMINDER_ID,
      content: { body: REMINDER_TEXT, sound: 'default' },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: REMINDER_ID,
      },
    });
  },
});
