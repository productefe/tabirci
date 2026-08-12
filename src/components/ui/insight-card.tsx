import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Surface } from '@/components/ui/surface';
import { Spacing } from '@/constants/theme';

type InsightCardProps = {
  title: string;
  body?: string;
  children?: ReactNode;
  /** Prefer bordered/plain for journal feel; emphasized sparingly */
  variant?: 'plain' | 'bordered' | 'emphasized';
};

export function InsightCard({
  title,
  body,
  children,
  variant = 'bordered',
}: InsightCardProps) {
  return (
    <Surface variant={variant} padded style={styles.wrap}>
      <AppText variant="label" tone="mist">
        {title}
      </AppText>
      {body ? <AppText variant="body">{body}</AppText> : null}
      {children}
    </Surface>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.two,
  },
});
