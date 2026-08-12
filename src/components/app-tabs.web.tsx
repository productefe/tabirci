import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, View, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const TABS = [
  { name: 'home', href: '/', label: 'Bugün' },
  { name: 'calendar', href: '/calendar', label: 'Takvim' },
  { name: 'patterns', href: '/patterns', label: 'Desenler' },
  { name: 'archive', href: '/archive', label: 'Arşiv' },
  { name: 'profile', href: '/profile', label: 'Profil' },
] as const;

/** Web tab shell — solid surface, theme primary selection, safe-area aware */
export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton>{tab.label}</TabButton>
            </TabTrigger>
          ))}
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  const theme = useTheme();

  return (
    <Pressable
      {...props}
      style={({ pressed }) => [
        styles.tabButton,
        {
          backgroundColor: isFocused ? theme.accentMuted : 'transparent',
          opacity: pressed ? 0.75 : 1,
        },
      ]}>
      <AppText
        variant="meta"
        style={{
          color: isFocused ? theme.primary : theme.mist,
          fontWeight: isFocused ? '600' : '500',
        }}
        numberOfLines={2}>
        {children}
      </AppText>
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
    borderRadius: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
