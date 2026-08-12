# TABİRCİ — Ürün Özeti ve Geliştirme Planı (v1.1)

> Cursor'a her sprint başında ilgili bölümü referans göster ("PLAN.md Sprint 2'deki görevleri yapıyoruz" gibi). Tek seferde "uygulamayı yap" deme; sprint sprint ilerle.

---

## Geçici sapmalar (aktif)

- **Auth:** Apple/Google OAuth ertelendi. Şimdilik e-posta/şifre.
- **E-posta doğrulama:** Kapalı tutulacak (Supabase Dashboard → Authentication → Providers → Email → Confirm email OFF).

---

## 0. Ürün Özeti

Tabirci is a Turkish-language mobile app for voice-first dream journaling. Users narrate their dreams each morning; the app transcribes, interprets (traditional symbolism + non-diagnostic psychological framing, grounded via RAG on a curated symbol dictionary), and archives each entry to a calendar. Over time it surfaces personal patterns (recurring symbols, emotions, life-event correlations).

Ürün mesajı: **"Rüyalarını kaydet, tekrar eden işaretleri zamanla keşfet."**

**Tech Stack:** React Native (Expo development build), Supabase (Postgres + RLS, Auth, Storage, Edge Functions), RevenueCat, PostHog, model-agnostic LLM/STT via Edge Functions.

**Stretch (v2 — MVP'de yapılmaz):** personal entities, life events, personal-memory RAG/pgvector, chat, PDF, multi-language.

---

## 1. Güvenlik kuralları

1. API anahtarları ASLA istemciye gömülmez — Edge Function.
2. Her Edge Function günlük kota kontrolü (`usage_quotas`).
3. Her tabloda RLS: `auth.uid() = user_id` (`profiles` için `id`).
4. Ses dosyaları transkripsiyon sonrası silinir.
5. Yorum dili: gelenekselde uydurma kaynak yok; psikolojikte tanı/kesinlik yok. Sabit ibare zorunlu.
6. Az veride desen uydurma (Barnum) yasak.
7. Kaynakta olmayan geleneksel anlam üretilmez.

---

## 2. MVP kapsamı

Dahil: kayıt (ses/yazı/his), transkript onay, extraction + geleneksel RAG + psikolojik çerçeve, katmanlı yorum, takvim, arşiv, desenler v0 (SQL), PostHog, RevenueCat (paywall kapalı), profil (export/sil), streak, onboarding, sabah bildirimi.

Hariç: entity sistemi, life_events, pgvector, chat, PDF, sosyal, çoklu dil, sağlık entegrasyonları.

---

## 3. Veri modeli

Migration: [`supabase/migrations/20260720170000_init_mvp_schema.sql`](supabase/migrations/20260720170000_init_mvp_schema.sql)

Tablolar: `profiles` (+ `onboarding_completed`), `dreams`, `dream_symbols`, `dream_themes`, `symbols`, `interpretations`, `usage_quotas`. Storage: `dream-audio`.

Kod sabitleri: [`src/constants/taxonomies.ts`](src/constants/taxonomies.ts) (duygular, temalar).

---

## 4. AI pipeline

`transcribeDream` → kullanıcı onaylar → `interpretDream` (extract → SQL retrieve → generate). Extraction ve yorum ayrı LLM çağrıları. Desenler: saf SQL.

---

## 5. Ekranlar

5 sekme: Bugün, Takvim, Desenler, Arşiv, Profil. Onboarding 3 slayt + bildirim saati + izinler.

---

## 6. Ölçüm

Öldürücü metrik: ilk yorumdan sonra 7 gün içinde ikinci rüya ≥ %25. PostHog eventleri PRD listesinde.

---

## 8. Sprint durumu

| Sprint | Durum |
|--------|--------|
| 0 Kurulum | Tamam |
| 1 İskelet | Tamam — şema/RLS, 5 sekme, onboarding, e-posta auth (OAuth yok) |
| 2 Kayıt motoru | Tamam — ses/yazı/his, transcribeDream, takvim v0 |
| 3 Yorum motoru | Tamam — eski katmanlı interpretDream (artık client kullanmıyor) |
| 4 Desenler / ölçüm / cila | 4.1–4.2 tamam. **4.3 atlandı**. **4 gelenek analizi:** on-demand kutular + lexicon tabloları |
| — 4 gelenek | `analyzeDreamTradition`; lexicon CSV import kullanıcıda; kredi iskeleti kapalı |

---

## 9. `.cursorrules`

Repo kökünde mevcut. Özet: Edge Function only for AI keys, kota, RLS, Türkçe UI, İngilizce kod, ekstra özellik ekleme.
