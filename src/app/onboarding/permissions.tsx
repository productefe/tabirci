import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, StyleSheet, Switch, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { morningReminder } from '@/lib/morning-reminder';
import { requestMicrophonePermission, requestNotificationPermission } from '@/lib/permissions';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/providers/profile-provider';

function formatTimeForDb(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}:00`;
}

function formatTimeLabel(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function permissionLabel(value: boolean | null): string {
  if (value === null) return 'Henüz sorulmadı';
  return value ? 'Açık' : 'Kapalı';
}

export default function OnboardingPermissionsScreen() {
  const theme = useTheme();
  const { user } = useAuth();
  const { completeOnboarding } = useProfile();
  const [time, setTime] = useState(() => {
    const initial = new Date();
    initial.setHours(8, 0, 0, 0);
    return initial;
  });
  const [showPicker, setShowPicker] = useState(false);
  const [micGranted, setMicGranted] = useState<boolean | null>(null);
  const [reminderOn, setReminderOn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onTimeChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') {
      setShowPicker(false);
      if (event.type === 'dismissed') return;
    }
    if (selected) {
      setTime(selected);
    }
  }

  async function handleMicrophone() {
    setMicGranted(await requestMicrophonePermission());
  }

  async function handleFinish() {
    setLoading(true);
    setError(null);

    if (micGranted === null) await handleMicrophone();
    // Only with the switch left on, and at most once: a refusal is not asked again.
    if (reminderOn) await requestNotificationPermission();
    if (user) await morningReminder.setEnabled(user.id, reminderOn);

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul';
    const { error: completeError } = await completeOnboarding({
      notificationTime: formatTimeForDb(time),
      timezone,
    });

    if (completeError) {
      setError(completeError.message);
      setLoading(false);
    }
  }

  return (
    <Screen
      scroll
      edges={['top', 'bottom']}
      contentStyle={styles.screen}>
      <View style={styles.copy}>
        <AppText variant="editorial">Sabah ritüeli</AppText>
        <AppText variant="body" tone="mist" style={styles.body}>
          İstersen her sabah rüyanı anlatmanı hatırlatalım. Mikrofon ve bildirim iznini vermesen de
          uygulamayı kullanabilirsin.
        </AppText>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Hatırlatma" />
        <ListRow
          title="Sabah hatırlatması"
          subtitle="Açıksa, Başla’ya dokununca bildirim izni istenir."
          last={!reminderOn}
          right={
            <Switch
              accessibilityLabel="Sabah hatırlatması"
              value={reminderOn}
              onValueChange={setReminderOn}
              disabled={loading}
              trackColor={{ true: theme.primary, false: theme.border }}
              thumbColor={theme.surfaceElevated}
              ios_backgroundColor={theme.border}
            />
          }
        />
        {reminderOn ? (
          <ListRow
            title="Hatırlatma saati"
            subtitle="Dokunarak değiştir"
            meta={formatTimeLabel(time)}
            last
            onPress={() => setShowPicker((v) => !v)}
          />
        ) : null}
        {reminderOn && showPicker ? (
          <View style={styles.pickerWrap}>
            <DateTimePicker
              value={time}
              mode="time"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={onTimeChange}
            />
            {Platform.OS === 'ios' ? (
              <AppButton
                label="Tamam"
                variant="ghost"
                onPress={() => setShowPicker(false)}
              />
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.section}>
        <SectionHeader title="İzinler" />
        <ListRow
          title="Mikrofon"
          subtitle="Sesle anlatmak için"
          meta={permissionLabel(micGranted)}
          last
        />
        <AppButton
          label="Mikrofon iznini iste"
          variant="secondary"
          disabled={loading}
          onPress={() => void handleMicrophone()}
        />
      </View>

      {error ? (
        <AppText
          variant="caption"
          style={{ color: theme.danger }}
          accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}

      <AppButton
        label="Başla"
        loading={loading}
        disabled={loading}
        onPress={() => void handleFinish()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.four,
    paddingBottom: Spacing.five,
  },
  copy: {
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  body: {
    lineHeight: 26,
  },
  section: {
    gap: Spacing.two,
  },
  pickerWrap: {
    gap: Spacing.one,
  },
});
