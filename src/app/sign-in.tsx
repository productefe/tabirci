import { Link } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { SegmentedControl } from '@/components/ui/chip';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { FORGOT_PASSWORD_URL, PRIVACY_URL, SUPPORT_EMAIL, TERMS_URL } from '@/constants/links';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { authErrorMessage } from '@/lib/auth-errors';
import { useAuth } from '@/providers/auth-provider';

export default function SignInScreen() {
  const theme = useTheme();
  const { signInWithEmail, signUpWithEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setLoading(true);
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('E-posta ve şifre gerekli.');
      setLoading(false);
      return;
    }

    if (password.length < 6) {
      setError('Şifre en az 6 karakter olmalı.');
      setLoading(false);
      return;
    }

    const result =
      mode === 'sign-in'
        ? await signInWithEmail(trimmedEmail, password)
        : await signUpWithEmail(trimmedEmail, password);

    if (result.error) {
      setError(authErrorMessage(result.error));
    }

    setLoading(false);
  }

  async function handleForgotPassword() {
    try {
      await Linking.openURL(FORGOT_PASSWORD_URL);
    } catch {
      setError(`E-posta uygulaması açılamadı. Bize ${SUPPORT_EMAIL} adresinden yazabilirsin.`);
    }
  }

  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
        style={styles.form}>
        <View style={styles.hero}>
          <AppText variant="brand">Tabirci</AppText>
          <AppText variant="body" tone="mist" style={styles.heroBody}>
            Kişisel rüya arşivin — kaydet, geleneklere göre incele, zamanla tekrarlarını gör.
          </AppText>
        </View>

        <SegmentedControl
          value={mode}
          onChange={(next) => {
            setMode(next);
            setError(null);
          }}
          options={[
            { value: 'sign-in', label: 'Giriş' },
            { value: 'sign-up', label: 'Kayıt' },
          ]}
        />

        <TextField
          label="E-posta"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            if (error) setError(null);
          }}
          placeholder="ornek@posta.com"
          editable={!loading}
        />

        <View style={styles.passwordWrap}>
          <TextField
            label="Şifre"
            autoCapitalize="none"
            autoComplete={mode === 'sign-in' ? 'password' : 'new-password'}
            textContentType={mode === 'sign-in' ? 'password' : 'newPassword'}
            secureTextEntry={!showPassword}
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (error) setError(null);
            }}
            placeholder="En az 6 karakter"
            editable={!loading}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
            hitSlop={HIT_SLOP}
            disabled={loading}
            onPress={() => setShowPassword((v) => !v)}
            style={styles.passwordToggle}>
            <AppText variant="label" tone="primary">
              {showPassword ? 'Gizle' : 'Göster'}
            </AppText>
          </Pressable>
        </View>

        {error ? (
          <AppText
            variant="caption"
            style={{ color: theme.danger }}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}

        <AppButton
          label={mode === 'sign-in' ? 'Giriş yap' : 'Kayıt ol'}
          loading={loading}
          disabled={loading}
          onPress={() => void handleSubmit()}
        />

        {mode === 'sign-in' ? (
          <Pressable
            accessibilityRole="link"
            accessibilityHint="Destek ekibine e-posta yazmak için posta uygulamasını açar"
            disabled={loading}
            hitSlop={HIT_SLOP}
            onPress={() => void handleForgotPassword()}
            style={styles.toggle}>
            <AppText variant="link" style={styles.toggleText}>
              Şifremi unuttum
            </AppText>
          </Pressable>
        ) : null}

        <Pressable
          disabled={loading}
          hitSlop={HIT_SLOP}
          onPress={() => {
            setMode((current) => (current === 'sign-in' ? 'sign-up' : 'sign-in'));
            setError(null);
          }}
          style={styles.toggle}>
          <AppText variant="link" style={styles.toggleText}>
            {mode === 'sign-in'
              ? 'Hesabın yok mu? Kayıt ol'
              : 'Zaten hesabın var mı? Giriş yap'}
          </AppText>
        </Pressable>

        <View style={styles.legalRow}>
          <Link href={PRIVACY_URL} accessibilityLabel="Gizlilik Politikası">
            <AppText variant="link">Gizlilik Politikası</AppText>
          </Link>
          <AppText variant="caption" tone="mist">
            {' · '}
          </AppText>
          <Link href={TERMS_URL} accessibilityLabel="Kullanım Koşulları">
            <AppText variant="link">Kullanım Koşulları</AppText>
          </Link>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  form: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  hero: {
    gap: Spacing.two,
    marginBottom: Spacing.two,
    alignItems: 'flex-start',
  },
  heroBody: {
    lineHeight: 24,
  },
  passwordWrap: {
    gap: Spacing.one,
  },
  passwordToggle: {
    alignSelf: 'flex-end',
    minHeight: MIN_TOUCH - 8,
    justifyContent: 'center',
    paddingHorizontal: Spacing.one,
  },
  toggle: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
  },
  toggleText: {
    textAlign: 'center',
  },
  legalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing.two,
  },
});
