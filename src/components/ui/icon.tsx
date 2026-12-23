import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { useTheme } from '@/hooks/use-theme';

export type AppIconName =
  | 'chevron'
  | 'chevronLeft'
  | 'chevronRight'
  | 'mic'
  | 'moon'
  | 'home'
  | 'calendar'
  | 'patterns'
  | 'archive'
  | 'profile'
  | 'settings'
  | 'search'
  | 'check'
  | 'pencil'
  | 'heart';

type IconProps = {
  name: AppIconName;
  size?: number;
  color?: string;
};

const SYMBOLS: Record<AppIconName, SymbolViewProps['name']> = {
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  mic: { ios: 'mic.fill', android: 'mic', web: 'mic' },
  moon: { ios: 'moon.stars', android: 'nightlight', web: 'nightlight' },
  home: { ios: 'house', android: 'home', web: 'home' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  patterns: { ios: 'chart.bar', android: 'insights', web: 'insights' },
  archive: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  profile: { ios: 'person', android: 'person', web: 'person' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  pencil: { ios: 'pencil', android: 'edit', web: 'edit' },
  heart: { ios: 'heart', android: 'favorite', web: 'favorite' },
};

export function Icon({ name, size = 18, color }: IconProps) {
  const theme = useTheme();
  return <SymbolView name={SYMBOLS[name]} size={size} tintColor={color ?? theme.ink} />;
}
