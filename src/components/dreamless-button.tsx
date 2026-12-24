import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Icon } from '@/components/ui/icon';
import { MIN_TOUCH } from '@/components/ui/tokens';
import { Border, Radius, Spacing } from '@/constants/theme';
import { useFocusRefresh } from '@/hooks/use-focus-refresh';
import { useTheme } from '@/hooks/use-theme';
import { fetchNightState, markDreamless, unmarkDreamless } from '@/lib/dreamless';
import { onEntryCreated } from '@/lib/dreams';
import { dayOffset } from '@/lib/pattern-count';

type Night = { date: string; hasEntry: boolean; marked: boolean };

/**
 * "Bu gece rüya görmedim" for the local day. Hidden until the day is known and
 * whenever it already has an entry. Render with `key={userId}`: a new account
 * then starts from an empty state.
 */
export function DreamlessButton({ userId }: { userId: string }) {
  const theme = useTheme();
  const [night, setNight] = useState<Night | null>(null);
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  /** Bumped by every newer change, so a slow read cannot overwrite it. */
  const version = useRef(0);

  const refresh = useCallback(async () => {
    const date = dayOffset(new Date(), 0);
    setNight((current) => (current?.date === date ? current : null));
    if (saving.current) return;
    version.current += 1;
    const started = version.current;
    const state = await fetchNightState(userId, date);
    if (started !== version.current) return;
    setNight((current) => ({
      date,
      hasEntry: state.hasEntry ?? current?.hasEntry ?? false,
      marked: state.marked ?? current?.marked ?? false,
    }));
  }, [userId]);

  useFocusRefresh(refresh);

  useEffect(
    () =>
      onEntryCreated((date) => {
        version.current += 1;
        setNight((current) => (current?.date === date ? { ...current, hasEntry: true } : current));
      }),
    [],
  );

  async function toggle() {
    if (!night || saving.current) return;
    const { date, marked } = night;
    if (date !== dayOffset(new Date(), 0)) {
      // Midnight passed while the screen stayed open.
      void refresh();
      return;
    }
    const show = (value: boolean) =>
      setNight((current) => (current?.date === date ? { ...current, marked: value } : current));

    saving.current = true;
    version.current += 1;
    setFailed(false);
    show(!marked);
    const saved = await (marked ? unmarkDreamless : markDreamless)(userId, date);
    saving.current = false;
    if (!saved) {
      show(marked);
      setFailed(true);
    }
    void refresh();
  }

  if (!night || night.hasEntry) return null;

  const note = failed
    ? 'Kaydedilemedi, yeniden dene.'
    : night.marked
      ? 'Rüyasız geceler de dizide yerini alır.'
      : null;

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={night.marked ? 'Rüyasız gece işaretini geri al' : 'Bu gece rüya görmedim'}
        onPress={() => void toggle()}
        style={({ pressed }) => [
          styles.button,
          { borderColor: theme.gold, opacity: pressed ? 0.6 : 1 },
        ]}>
        {night.marked ? null : <Icon name="moon" size={16} color={theme.gold} />}
        <AppText variant="caption" tone="primary">
          {night.marked ? 'Geri al' : 'Bu gece rüya görmedim'}
        </AppText>
      </Pressable>
      {note ? (
        <AppText
          variant="meta"
          tone={failed ? 'danger' : 'mist'}
          accessibilityRole={failed ? 'alert' : 'text'}
          accessibilityLiveRegion="polite"
          style={styles.note}>
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: Spacing.three,
    marginBottom: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: MIN_TOUCH,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.full,
    borderWidth: Border.hairline,
  },
  note: { textAlign: 'center' },
});
