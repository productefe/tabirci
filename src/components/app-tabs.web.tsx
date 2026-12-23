import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, View, StyleSheet, ScrollView, type PressableProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type AppIconName } from '@/components/ui/icon';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { usePatternInsightBadge } from '@/hooks/use-pattern-insight-badge';
import { useTheme } from '@/hooks/use-theme';

const TABS = [
  { name: 'home', href: '/', label: 'Bugün', icon: 'home' as AppIconName },
  { name: 'calendar', href: '/calendar', label: 'Takvim', icon: 'calendar' as AppIconName },
  { name: 'patterns', href: '/patterns', label: 'Desenler', icon: 'patterns' as AppIconName },
  { name: 'archive', href: '/archive', label: 'Arşiv', icon: 'archive' as AppIconName },
  { name: 'profile', href: '/profile', label: 'Profil', icon: 'profile' as AppIconName },
] as const;

/** Web tab shell — icon-only, theme primary selection, safe-area aware */
export default function AppTabs() {
  const unseenInsight = usePatternInsightBadge();

  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton
                icon={tab.icon}
                label={tab.label}
                showDot={tab.name === 'patterns' && unseenInsight}
              />
            </TabTrigger>
          ))}
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({
  icon,
  label,
  showDot,
  isFocused,
  ref: _ref,
  ...props
}: TabTriggerSlotProps & { icon: AppIconName; label: string; showDot?: boolean }) {
  const theme = useTheme();

  return (
    <Pressable
      {...(props as PressableProps)}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.tabButton,
        { opacity: pressed ? 0.75 : 1 },
      ]}>
      <View>
        <Icon name={icon} size={22} color={isFocused ? theme.primary : theme.mist} />
        {showDot ? <View style={[styles.dot, { backgroundColor: theme.gold }]} /> : null}
      </View>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      {...props}
      style={[
        styles.tabListContainer,
        {
          paddingBottom: Math.max(insets.bottom, Spacing.two),
          backgroundColor: theme.background,
          borderTopColor: theme.border,
        },
      ]}>
      <View style={[styles.innerContainer, { maxWidth: MaxContentWidth }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}>
          {props.children}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
  },
  innerContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  tabButton: {
    minHeight: 44,
    minWidth: 44,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
