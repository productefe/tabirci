import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import {
  Alert,
  Linking,
  Platform,
  StyleSheet,
  Switch,
  View,
} from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { PRIVACY_URL, TERMS_URL } from '@/constants/links';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteAccount, exportUserData } from '@/lib/account';
import type { ConsentSnapshot } from '@/lib/ai-consent';
import { consentStore } from '@/lib/consent-store';
import { hapticWarning } from '@/lib/haptics';
import { morningReminder } from '@/lib/morning-reminder';
import { requestNotificationPermission } from '@/lib/permissions';
import type { ReminderPermission } from '@/lib/reminder';
import { useAiConsent } from '@/providers/ai-consent-provider';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/providers/profile-provider';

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

function permissionLabel(state: ReminderPermission): string {
  switch (state) {
    case 'granted':
      return 'İzin verildi';
    case 'denied':
      return 'İzin yok';
    default:
      return 'Henüz sorulmadı';
  }
}

function consentLabel({ status, record }: ConsentSnapshot): string {
  const date = record
    ? new Date(record.at).toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';
  switch (status) {
    case 'unknown':
      return 'Onay durumu okunamadı. Yeniden denemek için dokun.';
    case 'unasked':
      return 'Henüz sorulmadı.';
    case 'granted':
      return `Ses kaydın ve rüya metnin OpenAI’a gönderilebilir. ${date}`;
    case 'refused':
      return record?.status === 'withdrawn'
        ? `Geri çekildi, yeni gönderim yapılmaz. ${date}`
        : `Onay verilmedi, gönderim yapılmaz. ${date}`;
  }
}

export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, signOut } = useAuth();
  const { profile, updateProfileSettings } = useProfile();
  const consent = useAiConsent();

  const [time, setTime] = useState(() => parseTime(profile?.notification_time));
  const [showPicker, setShowPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<'ok' | 'error'>('ok');
  const { enabled: reminderOn, permission: notifPermission } = useSyncExternalStore(
    morningReminder.subscribe,
    morningReminder.getSnapshot,
  );

  useFocusEffect(
    useCallback(() => {
      if (profile?.notification_time) {
        setTime(parseTime(profile.notification_time));
      }
      void morningReminder.sync();
      // It may have changed on another phone.
      consentStore.refresh().catch(() => {});
    }, [profile]),
  );

  async function persistSettings(nextTime: Date) {
    setBusy(true);
    setMessage(null);
    const notificationTime = formatTimeForDb(nextTime);
    const { error } = await updateProfileSettings({
      notificationTime,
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
    void persistSettings(selected);
  }

  async function handlePermissionAction() {
    if (notifPermission === 'denied') {
      await Linking.openSettings();
      return;
    }
    const permission = await requestNotificationPermission();
    await morningReminder.sync();
    if (permission !== 'granted') {
      setMessageTone('error');
      setMessage('Bildirim izni verilmedi, sabah hatırlatması gelmez.');
    }
  }

  async function handleReminder(on: boolean) {
    if (!user) return;
    setMessage(null);
    const saved = await morningReminder.setEnabled(user.id, on);
    if (!saved) {
      setMessageTone('error');
      setMessage('Hatırlatma değiştirilemedi. Yeniden dene.');
      return;
    }
    // Turning it on is asking for it; a refusal given before is not asked again.
    if (on && morningReminder.getSnapshot().permission === 'undetermined') {
      await handlePermissionAction();
    }
  }

  function openPage(url: string) {
    Linking.openURL(url).catch(() => {
      setMessageTone('error');
      setMessage('Sayfa açılamadı.');
    });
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

  function handleConsent() {
    if (consent.status === 'unknown') {
      consentStore.refresh().catch((e: Error) => {
        setMessageTone('error');
        setMessage(e.message);
      });
      return;
    }
    if (consent.status !== 'granted') {
      void consent.ask();
      return;
    }
    Alert.alert(
      'Onayı geri çek',
      'Yeni ses kaydı ve rüya metni yapay zekâya gönderilmez. Önceki yorumların silinmez.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Geri çek',
          style: 'destructive',
          onPress: () => {
            consentStore.withdraw().then(
              () => {
                setMessageTone('ok');
                setMessage('Onayın geri çekildi.');
              },
              () => {
                setMessageTone('error');
                setMessage('Onayın geri çekilemedi, hâlâ geçerli. Bağlantına bakıp yeniden dene.');
              },
            );
          },
        },
      ],
    );
  }

  async function handleSignOut() {
    setBusy(true);
    await signOut();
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
        <AppText variant="brand">Profil</AppText>
        <AppText variant="meta" tone="mist" numberOfLines={2}>
          {user?.email ?? 'Hesap'}
        </AppText>
      </View>

      <View style={[styles.section, styles.sectionFirst]}>
        <View style={styles.sectionHead}>
          <SectionHeader title="Bildirimler" />
        </View>
        <ListRow
          title="Sabah hatırlatması"
          subtitle="Seçtiğin saatte her gün gelir"
          right={
            <Switch
              accessibilityLabel="Sabah hatırlatması"
              value={reminderOn}
              onValueChange={(on) => void handleReminder(on)}
              trackColor={{ true: theme.primary, false: theme.border }}
              thumbColor={theme.surfaceElevated}
              ios_backgroundColor={theme.border}
            />
          }
        />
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
          <SectionHeader title="Gizlilik" />
        </View>
        <ListRow
          title="Yapay zekâ onayı"
          subtitle={consentLabel(consent)}
          meta={
            consent.status === 'granted'
              ? 'Geri çek'
              : consent.status === 'unknown'
                ? undefined
                : 'Onay ver'
          }
          onPress={handleConsent}
        />
        {[
          { title: 'Gizlilik politikası', url: PRIVACY_URL },
          { title: 'Kullanım koşulları', url: TERMS_URL },
        ].map(({ title, url }) => (
          <ListRow
            key={url}
            title={title}
            right={
              <AppText variant="meta" tone="mist">
                ›
              </AppText>
            }
            onPress={() => openPage(url)}
          />
        ))}
        <ListRow
          title="Metodoloji"
          subtitle="Ne yaptığımız / yapmadığımız"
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
          onPress={() => void handleSignOut()}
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
