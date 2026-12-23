import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { Border, Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type FieldProps = TextInputProps & {
  label?: string;
  error?: string | null;
  avoidKeyboard?: boolean;
  disabled?: boolean;
};

export function TextField({
  label,
  error,
  style,
  avoidKeyboard = false,
  disabled,
  editable,
  ...rest
}: FieldProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled) || editable === false;

  const field = (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="label" tone="mist">
          {label}
        </AppText>
      ) : null}
      <TextInput
        editable={!isDisabled}
        placeholderTextColor={theme.mist}
        accessibilityLabel={label ?? rest.placeholder ?? 'Metin alanı'}
        style={[
          styles.input,
          {
            color: theme.ink,
            backgroundColor: theme.surfaceElevated,
            borderColor: error ? theme.danger : theme.border,
            opacity: isDisabled ? 0.5 : 1,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <AppText variant="caption" style={{ color: theme.danger }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );

  if (!avoidKeyboard) return field;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.flex}>
      {field}
    </KeyboardAvoidingView>
  );
}

export function TextArea(props: FieldProps) {
  return (
    <TextField
      {...props}
      multiline
      textAlignVertical="top"
      style={[styles.area, props.style]}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: Spacing.two },
  input: {
    borderWidth: Border.hairline,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: Fonts.sans,
    minHeight: MIN_TOUCH,
  },
  area: {
    minHeight: 160,
    paddingTop: Spacing.three,
  },
});
