import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Spacing } from '@/constants/theme';

type SectionHeaderProps = {
  title: string;
  subtitle?: string;
};

export function SectionHeader({ title, subtitle }: SectionHeaderProps) {
  return (
    <View style={styles.wrap} accessibilityRole="header">
      <AppText variant="label" tone="mist">
        {title}
      </AppText>
      {subtitle ? (
        <AppText variant="caption" tone="mist">
          {subtitle}
        </AppText>
      ) : null}
    </View>
  );
}

type EditorialHeaderProps = {
  brand?: string;
  question: string;
  supporting?: string;
};

/** Serif question + optional brand — for Today / capture moments */
export function EditorialHeader({
  brand = 'Tabirci',
  question,
  supporting,
}: EditorialHeaderProps) {
  return (
    <View style={styles.editorial} accessibilityRole="header">
      {brand ? (
        <AppText variant="brand">{brand}</AppText>
      ) : null}
      <AppText variant="editorial">{question}</AppText>
      {supporting ? (
        <AppText variant="body" tone="mist">
          {supporting}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.half },
  editorial: { gap: Spacing.two },
});
