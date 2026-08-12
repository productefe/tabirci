import { StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { useTheme } from '@/hooks/use-theme';

const DEFAULT_DISCLAIMER =
  'Bu yorum sembolik ve öz farkındalık amaçlıdır; psikolojik veya tıbbi değerlendirme değildir.';

export function Disclaimer({ text = DEFAULT_DISCLAIMER }: { text?: string }) {
  const theme = useTheme();
  return (
    <AppText variant="caption" style={[styles.text, { color: theme.warning }]}>
      {text}
    </AppText>
  );
}

const styles = StyleSheet.create({
  text: {
    lineHeight: 20,
  },
});
