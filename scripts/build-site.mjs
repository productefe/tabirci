// Writes the public pages to site/. Run: node scripts/build-site.mjs
// The address and the support e-mail live in src/constants/site.json, shared with the app.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const { supportEmail, siteUrl } = JSON.parse(
  await readFile(new URL('src/constants/site.json', root), 'utf8'),
);

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail ?? '')) {
  throw new Error('site.json: supportEmail is missing or not an e-mail address');
}
if (!/^https:\/\/[^\s/]+$/.test(siteUrl ?? '')) {
  throw new Error('site.json: siteUrl must look like https://example.com, without a slash at the end');
}

const OWNER = 'Efe Sürücü';
/** Change together with the texts below. */
const UPDATED = '25 Aralık 2026';

const h = (text) => ({ tag: 'h2', text });
const p = (text) => ({ tag: 'p', text });
const ul = (...items) => ({ tag: 'ul', items });

const PAGES = [
  {
    file: 'gizlilik.html',
    title: 'Gizlilik Politikası',
    description: 'Tabirci hangi verileri işler, nerede saklar ve nasıl silersin.',
    updated: true,
    body: [
      p('Bu politika, Tabirci uygulamasının hangi verilerini neden işlediğini, kimlerle paylaştığını ve bunları nasıl silebileceğini anlatır.'),

      h('1. Veri sorumlusu'),
      p(`Tabirci, bireysel geliştirici ${OWNER} tarafından yayımlanır. Verilerinle ilgili her konuda {email} adresine yazabilirsin.`),

      h('2. İşlediğimiz veriler'),
      ul(
        '**Hesap:** e-posta adresin, e-postanın baş kısmından oluşturulan görünen adın ve şifren. Şifren okunabilir hâlde değil, özetlenmiş (hash) olarak saklanır.',
        '**Rüya günlüğün:** rüya metinlerin, tarihleri, seçtiğin duygu, yoğunluk ve netlik, kâbus işareti ve rüyasız geceler.',
        '**Yorumlar:** rüyaların için oluşturulan yorumlar ve bunların kaynakları.',
        '**Ses kaydın:** yalnızca rüyanı sesle anlatırsan.',
        '**Ayarların:** hatırlatma saatin, saat dilimin ve yapay zekâ onayın ile tarihi.',
        '**Kullanım sayıları:** günlük sınırlar için o gün kullandığın ses kaydı sayısı, toplam ses süresi ve yorum sayısı.',
        '**Teknik kayıtlar:** altyapı sağlayıcımız, güvenlik ve hata takibi için IP adresi ve cihaz türü gibi bilgileri kaydedebilir.',
      ),
      p('Rüya metinleri sağlık, inanç veya özel hayat gibi hassas bilgiler içerebilir. Yazmak istemediğin ayrıntıları ve başkalarının kimliğini belli eden bilgileri eklememeni öneririz.'),
      p('Uygulamada reklam, reklam takibi veya kullanım analizi aracı yoktur. Verilerini satmayız.'),

      h('3. Verileri neden kullanıyoruz'),
      ul(
        'Hesabını açmak ve günlüğünü sana göstermek için.',
        'Onay verdiysen, sesini yazıya çevirmek ve rüyanı yorumlamak için.',
        'Günlük kullanım sınırlarını uygulamak, hizmeti güvenli tutmak ve hataları gidermek için.',
        'Bize yazdığında sana yanıt vermek için.',
      ),
      p('Hesap ve günlük verilerini, seninle aramızdaki kullanım ilişkisini yürütmek için; yapay zekâya gönderilen verileri ise açık rızana dayanarak işleriz.'),

      h('4. Yapay zekâ ve OpenAI'),
      p('Uygulama, sen onay vermeden ses kaydını veya rüya metnini yapay zekâya göndermez. Onay verirsen şunlar ABD merkezli OpenAI şirketine gönderilir:'),
      ul(
        'Sesle anlattığında, yazıya çevrilmek üzere ses kaydın.',
        'Yorum hazırlanırken, rüya metnin, seçtiğin duygu ve yoğunluğu.',
      ),
      p('Onayın varsa ilk yorum, rüyanı kaydettiğinde veya yorumu olmayan bir rüyanın yorum sayfasını açtığında kendiliğinden hazırlanır. Diğer yorumlar sen istediğinde hazırlanır.'),
      p('E-posta adresini ve adını bu isteklere eklemeyiz. Metnin içine kendin yazdığın kişisel bilgiler ise metinle birlikte gider.'),
      p('OpenAI’ın 25 Aralık 2026’da baktığımız geliştirici belgelerine göre, bu yolla gönderilen veriler varsayılan olarak model eğitiminde kullanılmaz. Metin istekleri kötüye kullanım denetimi için 30 güne kadar, yasal zorunluluk gibi durumlarda daha uzun saklanabilir. Bu süreleri OpenAI belirler.'),
      p('Onayını uygulamada Profil > Gizlilik bölümünden istediğin zaman geri çekebilirsin. Geri çektikten sonra uygulama yeni gönderim yapmaz; daha önce oluşturulan yorumlar günlüğünde kalır. Onay vermesen de rüyalarını yazarak kaydedebilirsin.'),

      h('5. Ses kayıtları'),
      p('Ses kaydın, yazıya çevrilmesi için önce sunucumuza yüklenir. Yazıya çevrildikten sonra silinir; günlüğünde yalnızca metin kalır.'),
      p('Çevrilemeyen kayıt, yeniden deneyebilmen için saklanabilir. Böyle bir kaydın silinmesini istersen {email} adresine yazabilirsin.'),

      h('6. Veriler nerede saklanır, kimlerle paylaşılır'),
      ul(
        '**Supabase:** hesabın, günlüğün ve ses dosyaların Supabase altyapısında saklanır. Veritabanı ve dosya deposu Frankfurt, Almanya’dadır (eu-central-1). İstekler işlenirken başka bölgelerdeki sunuculardan geçebilir.',
        '**OpenAI:** yalnızca onay verdiysen ve 4. bölümde anlatılan verilerle sınırlı olarak.',
        '**Google:** destek adresimiz Gmail’dedir; bize yazdığın e-postalar orada saklanır.',
      ),
      p('Bu hizmetler nedeniyle verilerin Türkiye dışında işlenir. Bunların dışında verilerini, yasal bir zorunluluk olmadıkça kimseyle paylaşmayız.'),

      h('7. Telefonunda kalanlar'),
      p('Oturum bilgin, hatırlatma tercihin ve henüz kaydetmediğin rüya taslağı telefonunda tutulur. Ses kaydının telefondaki kopyası, yazıya çevrildiğinde veya kaydı bıraktığında silinir; uygulama kayıt sırasında kapanırsa geçici klasörde kalabilir. Sabah hatırlatması telefonunda kurulur; bunun için bir sunucudan bildirim gönderilmez. Verilerini dışa aktardığında oluşan dosyanın bir kopyası telefonun geçici klasöründe kalabilir.'),

      h('8. Saklama ve silme'),
      p('Günlüğünü, hesabın açık olduğu sürece saklarız.'),
      p('Hesabını uygulamada Profil > Hesabı sil ile silebilirsin. Bu işlem hesabını, profilini, rüyalarını, yorumlarını, rüyasız gecelerini ve kullanım sayılarını siler ve geri alınamaz.'),
      p('Yazıya çevrilemediği için sunucuda kalmış ses kayıtların varsa hesabınla birlikte onlar da silinir. Ses kayıtları silinemezse hesap silme tamamlanmaz ve yeniden denemen istenir.'),
      p('Silinen veriler, altyapı sağlayıcımızın yedeklerinde ve teknik kayıtlarında bir süre daha bulunabilir. OpenAI’a daha önce gönderilmiş veriler için 4. bölümdeki koşullar geçerlidir.'),

      h('9. Hakların'),
      p('Rüyalarını ve yorumlarını Profil bölümünden JSON dosyası olarak dışa aktarabilir, hesabını silebilir ve yapay zekâ onayını geri çekebilirsin.'),
      p('6698 sayılı Kişisel Verilerin Korunması Kanunu’nun 11. maddesi uyarınca ayrıca verilerinin işlenip işlenmediğini öğrenme, bilgi isteme, verilerin aktarıldığı kişileri bilme, düzeltme veya silme isteme, otomatik analiz sonucu aleyhine çıkan bir sonuca itiraz etme ve zararının giderilmesini isteme hakların vardır. Başvurunu {email} adresine gönderebilirsin; en geç 30 gün içinde yanıtlarız. Yanıtımız seni tatmin etmezse Kişisel Verileri Koruma Kurulu’na şikâyette bulunabilirsin.'),

      h('10. Yaş sınırı'),
      p('Tabirci 16 yaşından küçükler için değildir. 18 yaşından küçükler uygulamayı velisinin izniyle kullanabilir. 16 yaşından küçük birinin hesap açtığını düşünüyorsan bize yaz, hesabı silelim.'),

      h('11. Değişiklikler'),
      p('Bu politika değişirse yeni metni bu sayfada yayımlar ve üstteki tarihi güncelleriz. Yapay zekâya gönderilen veriler önemli ölçüde değişirse uygulamada onayını yeniden isteriz.'),
    ],
  },
  {
    file: 'kosullar.html',
    title: 'Kullanım Koşulları',
    description: 'Tabirci uygulamasını kullanırken geçerli olan koşullar.',
    updated: true,
    body: [
      p(`Bu koşullar, bireysel geliştirici ${OWNER} tarafından yayımlanan Tabirci uygulaması için geçerlidir. Hesap açarak bu koşulları kabul etmiş olursun.`),

      h('1. Tabirci nedir'),
      p('Tabirci kişisel bir rüya günlüğüdür. Rüyalarını yazarak veya sesle kaydedebilir, farklı yorum geleneklerine göre hazırlanmış metinler okuyabilirsin.'),

      h('2. Yaş sınırı'),
      p('Uygulamayı kullanmak için en az 16 yaşında olmalısın. 18 yaşından küçüksen uygulamayı velinin izniyle kullanabilirsin.'),

      h('3. Yorumların niteliği'),
      p('Yorumlar yapay zekâ ile, geleneksel sözlüklerdeki karşılıklardan ve modern psikolojinin bakışından yararlanılarak hazırlanır. Eksik veya hatalı olabilir.'),
      p('Yorumlar kesin bilgi, gelecek tahmini, dinî hüküm, tıbbi veya psikolojik tanı ya da tedavi önerisi değildir. Sağlık, hukuk veya para gibi konularda önemli kararlarını bunlara dayanarak verme. Kendini kötü hissediyorsan bir sağlık uzmanına başvur; acil durumda 112’yi ara.'),

      h('4. Hesabın'),
      ul(
        'Kendine ait, geçerli bir e-posta adresi kullan ve şifreni kimseyle paylaşma.',
        'Hesabının izinsiz kullanıldığını düşünürsen bize haber ver.',
        'Şifreni unutursan {email} adresine, hesabını açtığın e-postadan yaz.',
      ),

      h('5. İçeriğin'),
      p('Yazdığın ve anlattığın rüyalar sana aittir. Bize yalnızca hizmeti sunmak için gereken izni verirsin: içeriğini saklamak, sana göstermek ve onay verdiysen yazıya çevrilip yorumlanması için işlemek. Verilerinin nasıl işlendiği [Gizlilik Politikası](gizlilik.html) sayfasında anlatılır.'),

      h('6. Uygun kullanım'),
      p('Şunları yapmamalısın:'),
      ul(
        'Uygulamayı yasa dışı bir amaçla kullanmak.',
        'Başkasının sesini veya özel bilgilerini izni olmadan kaydetmek.',
        'Güvenliği veya kullanım sınırlarını aşmaya, başka hesaplara erişmeye çalışmak.',
        'Hizmeti otomatik araçlarla aşırı yüklemek.',
      ),
      p('Bu kurallar ciddi biçimde ihlal edilirse hesabı kısıtlayabilir veya kapatabiliriz.'),

      h('7. Ücret ve sınırlar'),
      p('Uygulamanın bu sürümünde satın alma yoktur. Sesle anlatma ve yorumlar için günlük kullanım sınırları uygulanabilir.'),

      h('8. Hizmetin sürekliliği'),
      p('Uygulamayı çalışır tutmak için özen gösteririz, ancak kesintisiz veya hatasız olacağını garanti edemeyiz. Özellikler değişebilir veya kaldırılabilir. Senin için önemli kayıtları Profil bölümünden dışa aktararak saklamanı öneririz.'),

      h('9. Sorumluluk'),
      p('Yasaların izin verdiği ölçüde, yorumlara dayanarak verdiğin kararlardan ve elimizde olmayan nedenlerle oluşan kesinti veya veri kayıplarından sorumlu değiliz. Kast veya ağır kusurdan doğan sorumluluk ile tüketici olarak yasadan doğan hakların saklıdır.'),

      h('10. Sona erme'),
      p('Uygulamayı kullanmayı istediğin zaman bırakabilir, hesabını Profil > Hesabı sil ile silebilirsin.'),

      h('11. Değişiklikler'),
      p('Bu koşullar değişirse yeni metni bu sayfada yayımlar ve üstteki tarihi güncelleriz.'),

      h('12. Geçerli hukuk'),
      p('Bu koşullara Türkiye Cumhuriyeti hukuku uygulanır. Tüketici olarak, yasanın yetkili kıldığı tüketici hakem heyetlerine ve mahkemelere başvurma hakkın saklıdır.'),

      h('13. App Store'),
      p('Uygulamayı App Store’dan indirdiysen Apple’ın standart lisans sözleşmesi de geçerlidir. Uygulamanın içeriğinden ve desteğinden Apple değil, geliştirici sorumludur.'),

      h('14. İletişim'),
      p('Sorularını {email} adresine yazabilirsin.'),
    ],
  },
  {
    file: 'destek.html',
    title: 'Destek',
    description: 'Tabirci için yardım ve iletişim.',
    updated: false,
    body: [
      p('Bir sorun mu var, bir şey mi sormak istiyorsun? {email} adresine yaz. Telefon modelini ve sorunun nerede çıktığını eklersen daha kolay yardımcı oluruz. Rüya metnini göndermen gerekmez.'),

      h('Şifremi unuttum'),
      p('Hesabını açtığın e-posta adresinden bize yaz. Şifreni e-postayla isteme veya gönderme; biz de sana sormayız.'),

      h('Sabah hatırlatması gelmiyor'),
      p('Profil’de “Sabah hatırlatması”nın açık olduğuna ve bildirim iznine bak. İzin kapalıysa telefonunun Ayarlar uygulamasından Tabirci’yi seçip bildirimleri aç.'),

      h('Sesim yazıya çevrilmedi'),
      p('İnternet bağlantını kontrol edip yeniden dene. Olmazsa kaydı bırakıp rüyanı yazarak da ekleyebilirsin.'),

      h('Yapay zekâ onayımı nasıl geri çekerim?'),
      p('Profil > Gizlilik bölümünde “Yapay zekâ onayı” satırına dokun.'),

      h('Verilerimi nasıl alırım veya silerim?'),
      p('Profil’deki “Verileri dışa aktar” ile günlüğünü dosya olarak alabilirsin. “Hesabı sil” hesabını ve günlüğünü kalıcı olarak siler. Uygulamaya giremiyorsan silme isteğini hesabını açtığın e-postadan bize yaz.'),
    ],
  },
];

const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const inline = (text) =>
  escape(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>')
    .replaceAll('{email}', `<a href="mailto:${supportEmail}">${supportEmail}</a>`);

const block = ({ tag, text, items }) =>
  tag === 'ul'
    ? `<ul>\n${items.map((item) => `  <li>${inline(item)}</li>`).join('\n')}\n</ul>`
    : `<${tag}>${inline(text)}</${tag}>`;

const STYLE = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f8f5f0; color: #282332; font: 17px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; overflow-wrap: break-word; }
  header, main, footer { max-width: 680px; margin: 0 auto; padding: 0 24px; }
  header { padding-top: 28px; }
  .brand, h1, h2 { font-family: Georgia, "Times New Roman", serif; }
  .brand { font-size: 20px; color: #54426b; }
  h1 { font-size: 34px; line-height: 1.2; margin: 28px 0 4px; }
  h2 { font-size: 21px; line-height: 1.35; margin: 36px 0 8px; }
  p { margin: 0 0 14px; }
  ul { margin: 0 0 14px; padding-left: 22px; }
  li { margin-bottom: 8px; }
  a { color: #54426b; }
  .date { color: #6f6874; font-size: 15px; margin-bottom: 24px; }
  footer { margin-top: 48px; padding-top: 20px; padding-bottom: 40px; border-top: 1px solid #e6dfd6; font-size: 15px; }
  footer a { display: inline-block; padding: 8px 18px 8px 0; }
`;

const page = ({ file, title, description, updated, body }) => `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Tabirci</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${siteUrl}/${file}">
<style>${STYLE}</style>
</head>
<body>
<header><div class="brand">Tabirci</div></header>
<main>
<h1>${title}</h1>
${updated ? `<p class="date">Son güncelleme: ${UPDATED}</p>` : ''}
${body.map(block).join('\n')}
</main>
<footer>
${PAGES.map((other) => `<a href="${other.file}"${other.file === file ? ' aria-current="page"' : ''}>${other.title}</a>`).join('\n')}
</footer>
</body>
</html>
`;

/** The app's own font file, served from the site so no visitor data goes to a font service. */
const FONT = 'Lora_600SemiBold.ttf';

const home = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tabirci | Kişisel rüya günlüğü</title>
<meta name="description" content="Tabirci, kişisel rüya günlüğü.">
<link rel="canonical" href="${siteUrl}/">
<style>
  @font-face { font-family: Lora; font-weight: 600; font-display: block; src: url("${FONT}") format("truetype"); }
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; min-height: 100svh; padding: 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: #f8f5f0; color: #282332; font: 17px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  h1 { margin: 0; font: 600 56px/1.2 Lora, Georgia, serif; }
  p { margin: 8px 0 32px; color: #6f6874; }
  a { display: inline-block; padding: 10px 12px; color: #54426b; }
</style>
</head>
<body>
<main>
<h1>Tabirci</h1>
<p>Kişisel rüya günlüğü</p>
</main>
<nav>
${PAGES.map(({ file, title }) => `<a href="${file}">${title}</a>`).join('\n')}
</nav>
</body>
</html>
`;

await mkdir(new URL('site/', root), { recursive: true });
for (const entry of PAGES) {
  await writeFile(new URL(`site/${entry.file}`, root), page(entry));
  console.log(`site/${entry.file}`);
}

await writeFile(new URL('site/index.html', root), home);
const lora = new URL('node_modules/@expo-google-fonts/lora/', root);
await copyFile(new URL(`600SemiBold/${FONT}`, lora), new URL(`site/${FONT}`, root));
await copyFile(new URL('LICENSE_FONT', lora), new URL('site/Lora-LICENSE.txt', root));
console.log('site/index.html');
