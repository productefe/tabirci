import { useNavigation, useRouter } from 'expo-router';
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
import { Screen } from '@/components/ui/screen';
import { TextArea } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { setDreamDraft } from '@/lib/dream-draft';

/** Yaz — text dream capture (/dream/text) */
export default function TextDreamScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const textRef = useRef(text);
  const allowLeaveRef = useRef(false);

  useEffect(() => {
    textRef.current = text;
  }, [text]);

  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', (e) => {
      if (allowLeaveRef.current) return;
      if (textRef.current.trim().length === 0) return;
      e.preventDefault();
      Alert.alert('Yazıyı bırak', 'Kaydedilmemiş metin var. Çıkmak istediğine emin misin?', [
        { text: 'Kal', style: 'cancel' },
        {
          text: 'Çık',
          style: 'destructive',
          onPress: () => {
            allowLeaveRef.current = true;
            navigation.dispatch(e.data.action);
          },
        },
      ]);
    });
    return unsub;
  }, [navigation]);

  function handleContinue() {
    const trimmed = text.trim();
    if (trimmed.length < 3) {
      setError('Biraz daha yaz — en az birkaç kelime.');
      return;
    }
    allowLeaveRef.current = true;
    setDreamDraft({
      inputType: 'text',
      transcript: trimmed,
      editedTranscript: trimmed,
    });
    router.replace('/dream/tags');
  }

  return (
    <Screen edges={['bottom']} padded={false} style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
        style={styles.flex}>
        <View style={styles.body}>
          <AppText variant="body" tone="mist" style={styles.hint}>
            Rüyanı kendi kelimelerinle yaz. Sonra duygu ve yoğunluk ekleyeceksin.
          </AppText>
          <TextArea
            placeholder="Dün gece..."
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (error) setError(null);
            }}
            style={styles.area}
            error={error}
            accessibilityLabel="Rüya metni"
          />
        </View>
        <BottomActionBar>
          <AppButton
            label="Devam"
            accessibilityLabel="Metni kaydet ve devam et"
            onPress={handleContinue}
          />
        </BottomActionBar>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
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
