import { LinearGradient } from 'expo-linear-gradient';
import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, View, type ViewProps } from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTabScreenBottomInset } from '@/hooks/use-tab-screen-bottom-inset';
import { useTheme } from '@/hooks/use-theme';

type ScreenProps = PropsWithChildren<{
  edges?: Edge[];
  scroll?: boolean;
  style?: ViewProps['style'];
  contentStyle?: ViewProps['style'];
  padded?: boolean;
  /**
   * When true, pads the bottom so scroll content clears the native tab bar
   * + home indicator / Android nav bar. Prefer this over per-screen constants.
   */
  tabBar?: boolean;
  /** Scroll content runs to the bottom of the display and dissolves at both ends. */
  fadeEdges?: boolean;
}>;

const FADE_TOP = 24;
const FADE_BOTTOM = 56;

export function Screen({
  children,
  edges,
  scroll = false,
  style,
  contentStyle,
  padded = true,
  tabBar = false,
  fadeEdges = false,
}: ScreenProps) {
  const theme = useTheme();
  const tabBottomInset = useTabScreenBottomInset();
  const { bottom } = useSafeAreaInsets();
  const paddingStyle = padded
    ? { paddingHorizontal: Spacing.four, paddingTop: Spacing.two }
    : undefined;

  const bottomPad = tabBar
    ? { paddingBottom: tabBottomInset }
    : fadeEdges
      ? { paddingBottom: bottom + FADE_BOTTOM }
    : scroll
      ? { paddingBottom: Spacing.six }
      : undefined;

  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.scroll, paddingStyle, contentStyle, bottomPad]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled">
      <View style={styles.inner}>{children}</View>
    </ScrollView>
  ) : (
    <View style={[styles.fill, paddingStyle, contentStyle]}>
      <View style={styles.inner}>{children}</View>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.background }, style]}>
      <SafeAreaView style={styles.fill} edges={edges ?? ['top', 'bottom']}>
        {body}
        {fadeEdges ? (
          <>
            <LinearGradient
              pointerEvents="none"
              colors={[theme.background, `${theme.background}00`]}
              style={[styles.fade, { top: 0, height: FADE_TOP }]}
            />
            <LinearGradient
              pointerEvents="none"
              colors={[`${theme.background}00`, theme.background]}
              style={[styles.fade, { bottom: 0, height: bottom + FADE_BOTTOM }]}
            />
          </>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  fade: { position: 'absolute', left: 0, right: 0 },
  scroll: {
    flexGrow: 1,
  },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    flexGrow: 1,
    gap: Spacing.three,
  },
});
