import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  requestMicrophonePermission,
  requestNotificationPermission,
} from '@/lib/permissions';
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
  const { completeOnboarding } = useProfile();
  const [time, setTime] = useState(() => {
    const initial = new Date();
    initial.setHours(8, 0, 0, 0);
    return initial;
  });
  const [showPicker, setShowPicker] = useState(false);
  const [micGranted, setMicGranted] = useState<boolean | null>(null);
  const [notifGranted, setNotifGranted] = useState<boolean | null>(null);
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

  async function handleRequestPermissions() {
    const [mic, notif] = await Promise.all([
      requestMicrophonePermission(),
      requestNotificationPermission(),
    ]);
    setMicGranted(mic);
    setNotifGranted(notif);
  }

  async function handleFinish() {
    setLoading(true);
    setError(null);

    if (micGranted === null || notifGranted === null) {
      const [mic, notif] = await Promise.all([
        requestMicrophonePermission(),
        requestNotificationPermission(),
      ]);
      setMicGranted(mic);
      setNotifGranted(notif);
    }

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
          Her sabah “Dün gece ne gördün?” diye soralım. Saati seç; mikrofon ve bildirim izinleri
          kaydı kolaylaştırır — reddedersen de uygulamayı kullanmaya devam edebilirsin.
        </AppText>
        <AppText variant="caption" tone="mist">
          Ses yalnızca senin hesabında işlenir.
        </AppText>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Hatırlatma" subtitle="Yerel saat dilimine göre kaydedilir" />
        <ListRow
          title="Bildirim saati"
          subtitle="Dokunarak değiştir"
          meta={formatTimeLabel(time)}
          last
          onPress={() => setShowPicker((v) => !v)}
        />
        {showPicker ? (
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
        />
        <ListRow
          title="Bildirimler"
          subtitle="Sabah hatırlatması için"
          meta={permissionLabel(notifGranted)}
          last
        />
        <AppButton
          label="İzinleri iste"
          variant="secondary"
          disabled={loading}
          onPress={() => void handleRequestPermissions()}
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
