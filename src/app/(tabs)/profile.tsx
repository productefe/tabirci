import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import {
  INTERPRETATION_PREFERENCES,
  INTERPRETATION_PREFERENCE_LABELS,
  type InterpretationPreference,
} from '@/constants/taxonomies';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteAccount, exportUserData } from '@/lib/account';
import { hapticWarning } from '@/lib/haptics';
import {
  getNotificationPermissionState,
  requestNotificationPermission,
  type NotificationPermissionState,
} from '@/lib/permissions';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/providers/profile-provider';

const PREFERENCE_HINTS: Record<InterpretationPreference, string> = {
  traditional: 'Geleneksel tabir vurgusu',
  psychological: 'İç dünya ve duygu',
  balanced: 'Dengeli karışım',
  patterns: 'Tekrarlayan semboller',
};

function parseTime(value: string | null | undefined): Date {
  const date = new Date();
  const [h, m] = (value ?? '08:00:00').split(':').map(Number);
  date.setHours(h || 8, m || 0, 0, 0);
  return date;
}

function formatTimeForDb(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:00`;
}

function formatTimeLabel(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function permissionLabel(state: NotificationPermissionState): string {
  switch (state) {
    case 'granted':
      return 'İzin verildi';
    case 'denied':
      return 'İzin yok';
    default:
      return 'Henüz sorulmadı';
  }
}

export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, signOut } = useAuth();
  const { profile, updateProfileSettings } = useProfile();

  const [time, setTime] = useState(() => parseTime(profile?.notification_time));
  const [showPicker, setShowPicker] = useState(false);
  const [preference, setPreference] = useState<InterpretationPreference>(
    profile?.interpretation_preference ?? 'balanced',
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<'ok' | 'error'>('ok');
  const [notifPermission, setNotifPermission] =
    useState<NotificationPermissionState>('undetermined');

  useFocusEffect(
    useCallback(() => {
      if (profile?.notification_time) {
        setTime(parseTime(profile.notification_time));
      }
      if (profile?.interpretation_preference) {
        setPreference(profile.interpretation_preference);
      }
      void getNotificationPermissionState().then(setNotifPermission);
    }, [profile]),
  );

  async function persistSettings(
    nextTime: Date,
    nextPreference: InterpretationPreference,
  ) {
    setBusy(true);
    setMessage(null);
    const notificationTime = formatTimeForDb(nextTime);
    const { error } = await updateProfileSettings({
      notificationTime,
      interpretationPreference: nextPreference,
    });
    if (error) {
      setMessageTone('error');
      setMessage(error.message);
    } else {
      setMessageTone('ok');
      setMessage('Ayarlar kaydedildi.');
    }
    setBusy(false);
  }

  function onTimeChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') {
      setShowPicker(false);
      if (event.type === 'dismissed') return;
    }
    if (!selected) return;
    setTime(selected);
    void persistSettings(selected, preference);
  }

  async function handlePermissionAction() {
    if (notifPermission === 'denied') {
      await Linking.openSettings();
      return;
    }
    const granted = await requestNotificationPermission();
    setNotifPermission(granted ? 'granted' : 'denied');
    if (!granted) {
      setMessageTone('error');
      setMessage('Bildirim izni verilmedi. Sabah hatırlatması çalışmayabilir.');
    }
  }

  async function handleExport() {
    setBusy(true);
    setMessage(null);
    const { data, error } = await exportUserData();
    if (error || !data) {
      setBusy(false);
      setMessageTone('error');
      setMessage(error?.message ?? 'Dışa aktarma başarısız.');
      return;
    }

    const json = JSON.stringify(data, null, 2);
    const path = `${FileSystem.cacheDirectory}tabirci-export-${Date.now()}.json`;
    await FileSystem.writeAsStringAsync(path, json, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(path, {
        mimeType: 'application/json',
        dialogTitle: 'Tabirci verilerini dışa aktar',
      });
      setMessageTone('ok');
      setMessage('Dışa aktarma hazır.');
    } else {
      setMessageTone('error');
      setMessage('Paylaşım bu cihazda kullanılamıyor.');
    }
    setBusy(false);
  }

  function handleDelete() {
    void hapticWarning();
    Alert.alert(
      'Hesabı sil',
      'Tüm rüyaların, yorumların ve profilin silinir. Bu işlem geri alınamaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusy(true);
              const { error } = await deleteAccount();
              setBusy(false);
              if (error) {
                setMessageTone('error');
                setMessage(error.message);
              }
            })();
          },
        },
      ],
    );
  }

  return (
    <Screen scroll edges={['top']} tabBar>
      <View style={styles.summary} accessibilityRole="header">
        <AppText variant="title">Profil</AppText>
        <AppText variant="meta" tone="mist" numberOfLines={2}>
          {user?.email ?? 'Hesap'}
        </AppText>
      </View>

      <View style={[styles.section, styles.sectionFirst]}>
        <View style={styles.sectionHead}>
          <SectionHeader title="Bildirimler" subtitle="Sabah hatırlatma saati" />
        </View>
        <ListRow
          title="Hatırlatma saati"
          subtitle={
            profile?.timezone
              ? `Saat dilimi: ${profile.timezone}`
              : 'Yerel saate göre kaydedilir'
          }
          meta={formatTimeLabel(time)}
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
                accessibilityLabel="Saat seçimini kapat"
                onPress={() => setShowPicker(false)}
              />
            ) : null}
          </View>
        ) : null}

        <ListRow
          title="Bildirim izni"
          subtitle={
            notifPermission === 'denied'
              ? 'İzin kapalı — hatırlatma gelmez. Ayarlardan açabilirsin.'
              : notifPermission === 'granted'
                ? 'Hatırlatmalar için izin açık.'
                : 'İzin istenmedi veya henüz seçilmedi.'
          }
          meta={permissionLabel(notifPermission)}
          last
          onPress={() => void handlePermissionAction()}
        />
      </View>

      <View style={[styles.section, { borderTopColor: theme.border }]}>
        <View style={styles.sectionHead}>
          <SectionHeader
            title="Yorum tercihi"
            subtitle="Tercih kaydedilir; mevcut değerler korunur"
          />
        </View>
        <View style={styles.prefList}>
          {INTERPRETATION_PREFERENCES.map((item, index) => {
            const selected = preference === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled: busy }}
                accessibilityLabel={INTERPRETATION_PREFERENCE_LABELS[item]}
                hitSlop={HIT_SLOP}
                disabled={busy}
                onPress={() => {
                  setPreference(item);
                  void persistSettings(time, item);
                }}
                style={[
                  styles.prefRow,
                  {
                    borderColor: selected ? theme.primary : theme.border,
                    backgroundColor: selected ? theme.accentMuted : 'transparent',
                    borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
                  },
                  index === INTERPRETATION_PREFERENCES.length - 1 && styles.prefLast,
                ]}>
                <View style={styles.prefCopy}>
                  <AppText variant="bodyBold">
                    {INTERPRETATION_PREFERENCE_LABELS[item]}
                  </AppText>
                  <AppText variant="meta" tone="mist">
                    {PREFERENCE_HINTS[item]}
                  </AppText>
                </View>
                <View
                  style={[
                    styles.radio,
                    {
                      borderColor: selected ? theme.primary : theme.border,
                      backgroundColor: selected ? theme.primary : 'transparent',
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.section, { borderTopColor: theme.border }]}>
        <View style={styles.sectionHead}>
          <SectionHeader title="Gizlilik" />
        </View>
        <ListRow
          title="Gizlilik & metodoloji"
          subtitle="Veri kullanımı ve ne yaptığımız / yapmadığımız"
          last={!__DEV__}
          right={
            <AppText variant="meta" tone="mist">
              ›
            </AppText>
          }
          onPress={() => router.push('/profile/methodology')}
        />
        {__DEV__ ? (
          <ListRow
            title="Motif galerisi"
            subtitle="Yalnızca geliştirme"
            last
            right={
              <AppText variant="meta" tone="mist">
                ›
              </AppText>
            }
            onPress={() => router.push('/dev/motif-gallery')}
          />
        ) : null}
      </View>

      <View style={[styles.section, { borderTopColor: theme.border }]}>
        <View style={styles.sectionHead}>
          <SectionHeader title="Verilerin" />
        </View>
        <AppButton
          label="Verileri dışa aktar (JSON)"
          variant="secondary"
          loading={busy}
          disabled={busy}
          accessibilityLabel="Verileri JSON olarak dışa aktar"
          onPress={() => void handleExport()}
        />
      </View>

      <View style={[styles.section, { borderTopColor: theme.border }]}>
        <View style={styles.sectionHead}>
          <SectionHeader title="Hesap" />
        </View>
        <AppButton
          label="Çıkış yap"
          variant="ghost"
          disabled={busy}
          onPress={() => void signOut()}
        />
        <View style={styles.accountDanger}>
          <AppText variant="caption" tone="mist" style={styles.dangerBody}>
            Hesabı silmek tüm rüyaları, yorumları ve profilini kalıcı olarak kaldırır.
          </AppText>
          <AppButton
            label="Hesabı sil"
            variant="destructive"
            disabled={busy}
            accessibilityLabel="Hesabı sil — onay gerekir"
            onPress={handleDelete}
            style={styles.deleteButton}
          />
        </View>
      </View>

      {message ? (
        <AppText
          variant="caption"
          style={{
            color: messageTone === 'error' ? theme.danger : theme.mist,
            textAlign: 'center',
          }}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert">
          {message}
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: Spacing.one,
    marginBottom: Spacing.three,
  },
  section: {
    gap: Spacing.two,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionFirst: {
    borderTopWidth: 0,
    paddingTop: Spacing.two,
  },
  sectionHead: {
    marginBottom: Spacing.one,
  },
  pickerWrap: {
    gap: Spacing.one,
    paddingBottom: Spacing.two,
  },
  prefList: {
    gap: Spacing.two,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: MIN_TOUCH,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
  },
  prefLast: {},
  prefCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    flexShrink: 0,
  },
  accountDanger: {
    marginTop: Spacing.two,
    gap: Spacing.two,
  },
  dangerBody: {
    lineHeight: 20,
  },
  deleteButton: {
    alignSelf: 'flex-start',
    minWidth: 140,
  },
});
