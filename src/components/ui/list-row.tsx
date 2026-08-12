import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ListRowProps = {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  meta?: string;
  onPress?: () => void;
  last?: boolean;
  disabled?: boolean;
};

export function ListRow({
  title,
  subtitle,
  right,
  meta,
  onPress,
  last,
  disabled,
}: ListRowProps) {
  const theme = useTheme();
  const isDisabled = Boolean(disabled);

  const content = (
    <View
      style={[
        styles.row,
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.border,
        },
        isDisabled && { opacity: 0.45 },
      ]}>
      <View style={styles.main}>
        <AppText variant="bodyBold" numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="meta" tone="mist" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <View style={styles.trailing}>
        {meta ? (
          <AppText variant="meta" tone="mist" style={styles.meta} numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
        {right}
      </View>
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => pressed && !isDisabled && styles.pressed}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    minHeight: MIN_TOUCH,
    paddingVertical: Spacing.two + 2,
  },
  main: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
    minWidth: 0,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 0,
    maxWidth: '42%',
  },
  meta: {
    flexShrink: 1,
    textAlign: 'right',
  },
  pressed: { opacity: 0.72 },
});
