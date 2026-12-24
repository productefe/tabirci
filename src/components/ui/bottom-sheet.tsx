import { useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { HIT_SLOP, MIN_TOUCH } from '@/components/ui/tokens';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

const SHEET_OFFSET = 320;

type BottomSheetProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Spoken name of the area outside the sheet. */
  closeLabel?: string;
  children: ReactNode;
};

/** Titled sheet from the bottom; closes with "Kapat" or a tap outside. */
export function BottomSheet({
  visible,
  title,
  onClose,
  closeLabel = 'Pencereyi kapat',
  children,
}: BottomSheetProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [offset] = useState(() => new Animated.Value(SHEET_OFFSET));

  function slideIn() {
    offset.setValue(reduced ? 0 : SHEET_OFFSET);
    Animated.timing(offset, {
      toValue: 0,
      duration: reduced ? 0 : 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType={reduced ? 'none' : 'fade'}
      onShow={slideIn}
      onDismiss={() => offset.setValue(SHEET_OFFSET)}
      onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              paddingBottom: insets.bottom + Spacing.three,
              transform: [{ translateY: offset }],
            },
          ]}>
          <View style={styles.header}>
            <AppText variant="subtitle" accessibilityRole="header" style={styles.title}>
              {title}
            </AppText>
            <Pressable
              accessibilityRole="button"
              hitSlop={HIT_SLOP}
              onPress={onClose}
              style={styles.close}>
              <AppText variant="label" tone="primary">
                Kapat
              </AppText>
            </Pressable>
          </View>
          <ScrollView alwaysBounceVertical={false} contentContainerStyle={styles.content}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: MaxContentWidth,
    maxHeight: '70%',
    alignSelf: 'center',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    minHeight: MIN_TOUCH,
  },
  title: { flexShrink: 1 },
  close: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  content: { paddingBottom: Spacing.two },
});
