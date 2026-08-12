import { Platform, StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { Fonts, Type, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Serif only for: brand, editorial questions, dream titles, selected summary.
 * Never for controls, tabs, metadata, or button labels.
 */
export type AppTextVariant =
  | 'brand'
  | 'editorial'
  | 'dreamTitle'
  | 'summary'
  | 'title'
  | 'subtitle'
  | 'body'
  | 'bodyBold'
  | 'caption'
  | 'label'
  | 'meta'
  | 'link';

export type AppTextProps = TextProps & {
  variant?: AppTextVariant;
  /** @deprecated use variant */
  type?:
    | 'default'
    | 'display'
    | 'title'
    | 'subtitle'
    | 'body'
    | 'bodyBold'
    | 'caption'
    | 'label'
    | 'small'
    | 'smallBold'
    | 'link'
    | 'linkPrimary'
    | 'code'
    | 'brand';
  tone?: ThemeColor;
  themeColor?: ThemeColor;
};

function resolveVariant(props: AppTextProps): AppTextVariant {
  if (props.variant) return props.variant;
  switch (props.type) {
    case 'brand':
    case 'display':
      return 'brand';
    case 'title':
      return 'title';
    case 'subtitle':
      return 'subtitle';
    case 'bodyBold':
    case 'smallBold':
      return 'bodyBold';
    case 'caption':
    case 'small':
      return 'caption';
    case 'label':
      return 'label';
    case 'link':
    case 'linkPrimary':
      return 'link';
    case 'code':
      return 'meta';
    default:
      return 'body';
  }
}

export function AppText({
  style,
  variant,
  type,
  tone,
  themeColor,
  ...rest
}: AppTextProps) {
  const theme = useTheme();
  const v = resolveVariant({ variant, type });
  const colorKey = tone ?? themeColor;
  const color =
    v === 'link'
      ? theme.accent
      : colorKey
        ? theme[colorKey]
        : theme.ink;

  return (
    <Text
      style={[
        { color },
        v === 'brand' && styles.brand,
        v === 'editorial' && styles.editorial,
        v === 'dreamTitle' && styles.dreamTitle,
        v === 'summary' && styles.summary,
        v === 'title' && styles.title,
        v === 'subtitle' && styles.subtitle,
        v === 'body' && styles.body,
        v === 'bodyBold' && styles.bodyBold,
        v === 'caption' && styles.caption,
        v === 'label' && styles.label,
        v === 'meta' && styles.meta,
        v === 'link' && styles.link,
        style,
      ]}
      {...rest}
    />
  );
}

/** Back-compat alias used across existing screens */
export const ThemedText = AppText;

const styles = StyleSheet.create({
  brand: {
    ...Type.display,
    fontFamily: Fonts.serif,
    letterSpacing: 0.2,
  } as TextStyle,
  editorial: {
    ...Type.title,
    fontFamily: Fonts.serif,
    fontWeight: '500',
  } as TextStyle,
  dreamTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    fontFamily: Fonts.serif,
  } as TextStyle,
  summary: {
    ...Type.body,
    fontFamily: Fonts.serif,
    fontStyle: Platform.OS === 'ios' ? 'italic' : 'normal',
  } as TextStyle,
  title: Type.title as TextStyle,
  subtitle: Type.subtitle as TextStyle,
  body: Type.body as TextStyle,
  bodyBold: Type.bodyBold as TextStyle,
  caption: Type.caption as TextStyle,
  label: Type.label as TextStyle,
  meta: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
  },
  link: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
});
