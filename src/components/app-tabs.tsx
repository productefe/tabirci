import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

/**
 * Native tab shell — solid surface, theme primary selection (no system blue).
 * Five destinations preserved. Safe-area handled by the native tab bar.
 */
export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'unspecified' || !scheme ? 'light' : scheme];

  return (
    <NativeTabs
      backgroundColor={colors.background}
      blurEffect="none"
      disableTransparentOnScrollEdge
      minimizeBehavior="never"
      shadowColor={colors.border}
      tintColor={colors.primary}
      indicatorColor={colors.accentMuted}
      iconColor={{
        default: colors.mist,
        selected: colors.primary,
      }}
      labelStyle={{
        default: {
          color: colors.mist,
          fontSize: 10,
          fontWeight: '500',
        },
        selected: {
          color: colors.primary,
          fontSize: 10,
          fontWeight: '600',
        },
      }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Bugün</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="moon.stars" md="nightlight" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="calendar">
        <NativeTabs.Trigger.Label>Takvim</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="patterns">
        <NativeTabs.Trigger.Label>Desenler</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="chart.bar" md="insights" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="archive">
        <NativeTabs.Trigger.Label>Arşiv</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tray.full" md="inventory_2" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>Profil</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
