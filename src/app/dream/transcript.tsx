import { usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { BottomActionBar } from '@/components/ui/bottom-action-bar';
import { LoadingState } from '@/components/ui/loading-state';
import { Screen } from '@/components/ui/screen';
import { TextArea } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import {
  ensureDreamDraft,
  getDreamDraft,
  hydrateDreamDraft,
  type DreamDraft,
} from '@/lib/dream-draft';

/** Transkript inceleme — editable text already supported; no audio playback exists */
export default function TranscriptScreen() {
  const router = useRouter();
  const [draft, setDraft] = useState<DreamDraft | null>(() => getDreamDraft());
  const initial = draft?.editedTranscript ?? draft?.transcript ?? '';
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(() => getDreamDraft()?.inputType === 'voice');
  const initialRef = useRef(initial);
  const [allowLeave, setAllowLeave] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const hydrated = (await hydrateDreamDraft()) ?? getDreamDraft();
      if (cancelled) return;
      setDraft(hydrated);
      if (hydrated?.inputType === 'voice') {
        const next = hydrated.editedTranscript ?? hydrated.transcript ?? '';
        setText((current) => (current.trim() ? current : next));
        initialRef.current = next;
        setReady(true);
        return;
      }
      router.replace('/');
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  usePreventRemove(
    text.trim() !== initialRef.current.trim() && !allowLeave,
    ({ repeat }) => {
      Alert.alert('Düzenlemeyi bırak', 'Değişiklikler kaydedilmedi. Çıkmak istediğine emin misin?', [
        { text: 'Kal', style: 'cancel' },
        {
          text: 'Çık',
          style: 'destructive',
          onPress: () => {
            setAllowLeave(true);
            repeat();
          },
        },
      ]);
    },
  );

  function handleApprove() {
    const trimmed = text.trim();
    if (trimmed.length < 3) {
      setError('Transkript çok kısa. Düzenleyip onayla.');
      return;
    }
    setAllowLeave(true);
    ensureDreamDraft({
      inputType: draft?.inputType ?? 'voice',
      transcript: draft?.transcript ?? trimmed,
      editedTranscript: trimmed,
      durationSeconds: draft?.durationSeconds,
    });
    router.replace('/dream/tags');
  }

  if (!ready) {
    return (
      <Screen edges={['bottom']} contentStyle={styles.loading}>
        <LoadingState label="Transkript hazırlanıyor…" />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']} padded={false} style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
        style={styles.flex}>
        <View style={styles.body}>
          <AppText variant="body" tone="mist" style={styles.hint}>
            Transkripti kontrol et ve düzelt. Onayladığın metin yorumlar için kullanılacak.
          </AppText>
          {draft?.durationSeconds ? (
            <AppText variant="meta" tone="mist">
              Kayıt süresi: {draft.durationSeconds} sn
            </AppText>
          ) : null}
          <TextArea
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (error) setError(null);
            }}
            style={styles.area}
            error={error}
            accessibilityLabel="Düzenlenebilir transkript"
          />
        </View>
        <BottomActionBar>
          <AppButton
            label="Onayla ve etiketle"
            accessibilityLabel="Transkripti onayla ve etiketlemeye geç"
            onPress={handleApprove}
          />
        </BottomActionBar>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  loading: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  hint: {
    lineHeight: 24,
  },
  area: {
    flex: 1,
    minHeight: 280,
  },
});
