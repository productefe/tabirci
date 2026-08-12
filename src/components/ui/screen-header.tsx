import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Spacing } from '@/constants/theme';

type ScreenHeaderProps = {
  /** editorial = content-first; compact = navigation / month chrome */
  variant: 'editorial' | 'compact';
  /** Serif brand line — editorial only */
  brand?: string;
  title: string;
  subtitle?: string;
  /** Prefer left for editorial; center for calendar month chrome */
  align?: 'left' | 'center';
  left?: ReactNode;
  right?: ReactNode;
};

/**
 * Shared tab/shell header.
 * Settings actions go in `right` via HeaderAction — never a floating FAB.
 */
export function ScreenHeader({
  variant,
  brand,
  title,
  subtitle,
  align = 'left',
  left,
  right,
}: ScreenHeaderProps) {
  const isCenter = align === 'center';

  if (variant === 'compact') {
    return (
      <View
        style={[styles.compactRow, isCenter && styles.compactCenter]}
        accessibilityRole="header">
        <View style={styles.side}>{left}</View>
        <View style={[styles.compactTitleWrap, isCenter && styles.compactTitleCenter]}>
          <AppText
            variant="subtitle"
            style={[styles.compactTitle, isCenter && styles.centerText]}
            numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText
              variant="meta"
              tone="mist"
              style={isCenter ? styles.centerText : undefined}
              numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        <View style={[styles.side, styles.sideRight]}>{right}</View>
      </View>
    );
  }

  return (
    <View style={styles.editorial} accessibilityRole="header">
      <View style={styles.editorialTop}>
        <View style={styles.editorialCopy}>
          {brand ? <AppText variant="brand">{brand}</AppText> : null}
          <AppText variant="title" numberOfLines={3}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="body" tone="mist" numberOfLines={3}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {right ? <View style={styles.editorialAction}>{right}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  editorial: {
    gap: Spacing.two,
    marginBottom: Spacing.one,
    alignSelf: 'stretch',
    width: '100%',
  },
  editorialTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  editorialCopy: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.two,
  },
  editorialAction: {
    flexShrink: 0,
    marginTop: Spacing.half,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    width: '100%',
    alignSelf: 'stretch',
    marginBottom: Spacing.one,
  },
  compactCenter: {
    justifyContent: 'space-between',
  },
  side: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
  },
  sideRight: {
    alignItems: 'flex-end',
  },
  compactTitleWrap: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: Spacing.two,
  },
  compactTitleCenter: {
    alignItems: 'center',
  },
  compactTitle: {
    textTransform: 'capitalize',
  },
  centerText: {
    textAlign: 'center',
  },
});
