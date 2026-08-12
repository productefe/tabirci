import { StyleSheet, View } from 'react-native';

import { BorderStripArtwork } from '@/components/motifs/border-strip';
import { TraditionalLensMark } from '@/components/motifs/traditional-lens-mark';
import { AppText } from '@/components/ui/app-text';
import { Disclaimer } from '@/components/ui/disclaimer';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';

export default function MethodologyScreen() {
  return (
    <Screen edges={['bottom']} scroll>
      <View style={styles.strip} accessibilityElementsHidden>
        <BorderStripArtwork width={240} tone="ink" opacity={0.65} />
      </View>

      <AppText variant="subtitle">Ne yapıyoruz?</AppText>
      <AppText variant="body" tone="mist" style={styles.body}>
        Tabirci rüyalarını kaydeder ve dört geleneğe (Türk-İslam tabiri, tasavvuf, modern psikoloji,
        Uzak Doğu) göre, her geleneğin kendi sözlüğünden eşleşmelerle bütünsel yorumlar sunar.
      </AppText>

      <View style={styles.traditionNote}>
        <TraditionalLensMark size={24} tone="plum" />
        <AppText variant="body" tone="mist" style={styles.traditionCopy}>
          Geleneksel Türk-İslam ve tasavvuf mercekleri, kendi sözlüklerinden eşleşir; modern
          psikoloji ve Uzak Doğu ayrı kanallardır.
        </AppText>
      </View>

      <AppText variant="subtitle">Ne yapmıyoruz?</AppText>
      <AppText variant="body" tone="mist" style={styles.body}>
        Tanı koymaz, tıbbi/psikolojik değerlendirme iddia etmez, kaynaklarda olmayan anlam uydurmaz.
        Az veriyle kişisel desen uydurmaz.
      </AppText>

      <AppText variant="subtitle">Verilerin</AppText>
      <AppText variant="body" tone="mist" style={styles.body}>
        Rüyaların ve yorumların sana aittir. İstediğin zaman JSON olarak dışa aktarabilir veya
        hesabını silerek tüm verilerini kaldırabilirsin. Ses dosyaları varsayılan olarak
        transkripsiyon sonrası silinir.
      </AppText>

      <Disclaimer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  strip: {
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  body: {
    lineHeight: 24,
  },
  traditionNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  traditionCopy: {
    flex: 1,
    lineHeight: 24,
  },
});
