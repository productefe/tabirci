import { StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Disclaimer } from '@/components/ui/disclaimer';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';

export default function MethodologyScreen() {
  return (
    <Screen edges={['bottom']} scroll>
      <AppText variant="subtitle">Ne yapıyoruz?</AppText>
      <AppText variant="body" tone="mist" style={styles.body}>
        Tabirci rüyalarını kaydeder ve dört geleneğe (Türk-İslam tabiri, tasavvuf, modern psikoloji,
        Uzak Doğu) göre, her geleneğin kendi sözlüğünden eşleşmelerle bütünsel yorumlar sunar.
      </AppText>

      <AppText variant="subtitle">Ne yapmıyoruz?</AppText>
      <AppText variant="body" tone="mist" style={styles.body}>
        Tanı koymaz, tıbbi/psikolojik değerlendirme iddia etmez, kaynaklarda olmayan anlam uydurmaz.
        Az veriyle kişisel desen uydurmaz.
      </AppText>

      <AppText variant="subtitle">Yapay zekâ</AppText>
      <AppText variant="body" tone="mist" style={styles.body}>
        Onay verirsen ses kaydın yazıya çevrilmek; rüya metnin, seçtiğin duygu ve yoğunluğu
        yorumlanmak üzere OpenAI’a gönderilir. Onay vermeden hiçbiri gönderilmez. Onayını Profil’deki Gizlilik bölümünden geri
        çekebilirsin; önceki yorumların silinmez.
      </AppText>

      <AppText variant="subtitle">Verilerin</AppText>
      <AppText variant="body" tone="mist" style={styles.body}>
        Rüyaların ve yorumların sana aittir. İstediğin zaman JSON olarak dışa aktarabilir veya
        hesabını silerek tüm verilerini kaldırabilirsin. Ses kaydın yazıya
        çevrilince silinir; çevrilemeyen kayıt, yeniden deneyebilmen için saklanabilir.
      </AppText>

      <Disclaimer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    lineHeight: 24,
    marginBottom: Spacing.two,
  },
});
