import { SymbolView } from 'expo-symbols';

import { useTheme } from '@/hooks/use-theme';

export type AppIconName =
  | 'chevron'
  | 'chevronLeft'
  | 'chevronRight'
  | 'mic'
  | 'moon'
  | 'calendar'
  | 'patterns'
  | 'archive'
  | 'profile'
  | 'settings'
  | 'search'
  | 'check';

type IconProps = {
  name: AppIconName;
  size?: number;
  color?: string;
};

export function Icon({ name, size = 18, color }: IconProps) {
  const theme = useTheme();

  const symbolName =
    name === 'chevron'
      ? ({ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as const)
      : name === 'chevronLeft'
        ? ({ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' } as const)
        : name === 'chevronRight'
          ? ({ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as const)
          : name === 'mic'
            ? ({ ios: 'mic.fill', android: 'mic', web: 'mic' } as const)
            : name === 'moon'
              ? ({ ios: 'moon.stars', android: 'nightlight', web: 'nightlight' } as const)
              : name === 'calendar'
                ? ({ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' } as const)
                : name === 'patterns'
                  ? ({ ios: 'chart.bar', android: 'insights', web: 'insights' } as const)
                  : name === 'archive'
                    ? ({ ios: 'tray.full', android: 'inventory_2', web: 'inventory_2' } as const)
                    : name === 'settings'
                      ? ({ ios: 'gearshape', android: 'settings', web: 'settings' } as const)
                      : name === 'search'
                        ? ({ ios: 'magnifyingglass', android: 'search', web: 'search' } as const)
                        : name === 'profile'
                          ? ({ ios: 'person.crop.circle', android: 'person', web: 'person' } as const)
                          : ({ ios: 'checkmark', android: 'check', web: 'check' } as const);

  return <SymbolView name={symbolName} size={size} tintColor={color ?? theme.ink} />;
}
