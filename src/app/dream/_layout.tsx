import { Stack } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';

/** Compact navigation chrome for dream capture / detail stacks */
export default function DreamLayout() {
  const theme = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackTitle: 'Geri',
        headerShadowVisible: false,
        headerStyle: {
          backgroundColor: theme.background,
        },
        headerTintColor: theme.primary,
        headerTitleStyle: {
          color: theme.ink,
          fontWeight: '600',
          fontSize: 17,
        },
        contentStyle: {
          backgroundColor: theme.background,
        },
      }}>
      <Stack.Screen name="text" options={{ title: 'Yazarak anlat' }} />
      <Stack.Screen name="feeling" options={{ title: 'Sadece his' }} />
      <Stack.Screen name="transcript" options={{ title: 'Transkript' }} />
      <Stack.Screen name="tags" options={{ title: 'Etiketle' }} />
      <Stack.Screen name="interpretation/[id]" options={{ title: 'Yorum' }} />
      <Stack.Screen name="day/[date]" options={{ title: 'Gün detayı' }} />
    </Stack>
  );
}
