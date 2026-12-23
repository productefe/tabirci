import { NativeTabs } from 'expo-router/native-tabs';

import { Colors } from '@/constants/theme';
import { usePatternInsightBadge } from '@/hooks/use-pattern-insight-badge';

/**
 * Native tab shell — five destinations, icon-only, no shadow.
 * Icons stay outline in both states so the set reads as one family.
 */
export default function AppTabs() {
  const unseenInsight = usePatternInsightBadge();

  return (
    <NativeTabs
      backgroundColor={Colors.background}
      blurEffect="none"
      disableTransparentOnScrollEdge
      minimizeBehavior="never"
      tintColor={Colors.primary}
      indicatorColor={Colors.accentMuted}
      badgeBackgroundColor={Colors.gold}
      iconColor={{
        default: Colors.mist,
        selected: Colors.primary,
      }}>
      <NativeTabs.Trigger name="index" accessibilityLabel="Bugün">
        <NativeTabs.Trigger.Label hidden>Bugün</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house' }} md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="calendar" accessibilityLabel="Takvim">
        <NativeTabs.Trigger.Label hidden>Takvim</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'calendar', selected: 'calendar' }}
          md="calendar_month"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="patterns" accessibilityLabel="Desenler">
        <NativeTabs.Trigger.Label hidden>Desenler</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'chart.bar', selected: 'chart.bar' }} md="insights" />
        {unseenInsight ? <NativeTabs.Trigger.Badge /> : null}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="archive" accessibilityLabel="Arşiv">
        <NativeTabs.Trigger.Label hidden>Arşiv</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'book', selected: 'book' }} md="menu_book" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile" accessibilityLabel="Profil">
        <NativeTabs.Trigger.Label hidden>Profil</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person' }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
