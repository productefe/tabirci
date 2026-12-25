// Run: node --test src/lib/analysis-requests.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CONSENT_VERSION,
  ConsentError,
  consentSnapshot,
  createConsentStore,
  parseConsent,
} from './ai-consent.ts';
import {
  canInterpret,
  createAnalysisRequests,
  hasNoMatch,
  isUnreadableBy,
  paragraphs,
  REVEAL_TOTAL_MS,
  revealTiming,
  suggestTradition,
} from './analysis-requests.ts';
import { sourceLine } from './source-label.ts';

const DREAM = { id: 'd1', input_type: 'text', transcript: 'Bir kedi gördüm.', edited_transcript: null };
const reading = (extra = {}) => ({
  id: 'a1',
  dream_id: 'd1',
  tradition: 'turk_islam',
  interpretation_text: 'Metin',
  matched_terms: [{ terim: 'kedi', anlam: 'x', reason: '' }],
  model_version: 'm',
  ...extra,
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/** Requests whose answers are given by hand. */
function setup({ authorize = async () => {}, saved = null } = {}) {
  const calls = [];
  const requests = createAnalysisRequests({
    authorize,
    generate: (dreamId, tradition) =>
      new Promise((resolve, reject) => calls.push({ dreamId, tradition, resolve, reject })),
    loadSaved: async () => saved,
    now: () => 1000,
  });
  requests.setAccount('u1');
  return { requests, calls, status: (t = 'turk_islam') => requests.get('d1', t).status };
}

test('aynı rüya ve gelenek için tek istek gider', async () => {
  const { requests, calls, status } = setup();
  requests.start(DREAM, 'turk_islam');
  requests.start(DREAM, 'turk_islam');
  await settle();
  // The screen mounts again while the request is on its way.
  requests.start({ ...DREAM }, 'turk_islam');
  await settle();
  assert.equal(calls.length, 1);
  assert.deepEqual(requests.get('d1', 'turk_islam'), { status: 'running', startedAt: 1000 });

  calls[0].resolve(reading());
  await settle();
  assert.equal(status(), 'done');
  requests.start(DREAM, 'turk_islam');
  await settle();
  assert.equal(calls.length, 1);

  // Another tradition is a separate request.
  requests.start(DREAM, 'mevlana');
  await settle();
  assert.equal(calls.length, 2);
});

test('hatadan sonra yalnızca "Yeniden dene" yeni istek gönderir', async () => {
  const { requests, calls, status } = setup();
  requests.start(DREAM, 'turk_islam');
  await settle();
  calls[0].reject(new Error('offline'));
  await settle();
  assert.equal(status(), 'failed');
  requests.start(DREAM, 'turk_islam');
  await settle();
  assert.equal(calls.length, 1);

  requests.retry(DREAM, 'turk_islam');
  requests.retry(DREAM, 'turk_islam');
  await settle();
  assert.equal(calls.length, 2);
  calls[1].resolve(reading());
  await settle();
  assert.equal(status(), 'done');
});

test('bağlantı koptuysa sunucuda kaydedilmiş yorum bulunur', async () => {
  const { requests, calls, status } = setup({ saved: reading() });
  requests.start(DREAM, 'turk_islam');
  await settle();
  calls[0].reject(new Error('connection lost'));
  await settle();
  assert.equal(status(), 'done');
});

test('"sadece his" ve boş metin için istek gitmez', async () => {
  const { requests, calls } = setup();
  const feeling = { ...DREAM, input_type: 'feeling_only' };
  const empty = { ...DREAM, transcript: '  ' };
  for (const dream of [feeling, empty]) {
    assert.equal(canInterpret(dream), false);
    requests.start(dream, 'turk_islam');
    requests.retry(dream, 'turk_islam');
  }
  await settle();
  assert.equal(calls.length, 0);
});

test('sınır ve onay metni sunucudan gelir, diğer hatalar genel metinle görünür', async () => {
  const limit = 'Bugünlük yorum sınırına ulaştın, yarın devam edebilirsin.';
  const shown = async (error) => {
    const { requests, calls } = setup();
    requests.start(DREAM, 'turk_islam');
    await settle();
    calls[0].reject(error);
    await settle();
    return requests.get('d1', 'turk_islam').message;
  };
  assert.equal(await shown(Object.assign(new Error(limit), { code: 'daily_limit' })), limit);
  assert.equal(await shown(Object.assign(new Error('Onay yok'), { code: 'consent_required' })), 'Onay yok');
  assert.equal(await shown(new Error('Sözlüğe ulaşılamadı')), 'Tabir şu an hazırlanamadı.');
});

test('onay yoksa metin gönderilmez', async () => {
  const refused = setup({ authorize: async () => { throw new ConsentError('refused'); } });
  refused.requests.start(DREAM, 'turk_islam');
  await settle();
  assert.deepEqual([refused.calls.length, refused.status()], [0, 'idle']);

  const unreadable = setup({ authorize: async () => { throw new ConsentError('unreadable'); } });
  unreadable.requests.start(DREAM, 'turk_islam');
  await settle();
  assert.deepEqual([unreadable.calls.length, unreadable.status()], [0, 'failed']);
});

test('hesap değişince önceki hesabın sonucu görünmez', async () => {
  const { requests, calls, status } = setup();
  requests.start(DREAM, 'turk_islam');
  await settle();
  requests.setAccount('u2');
  calls[0].resolve(reading());
  await settle();
  assert.equal(status(), 'idle');
});

test('yeni yorum yalnızca ilk gösterimde "görülmemiş" sayılır', async () => {
  const { requests, calls } = setup();
  requests.start(DREAM, 'turk_islam');
  await settle();
  calls[0].resolve(reading());
  await settle();
  assert.equal(requests.get('d1', 'turk_islam').seen, false);
  requests.markSeen('d1', 'turk_islam');
  const seen = requests.get('d1', 'turk_islam');
  assert.equal(seen.seen, true);
  requests.markSeen('d1', 'turk_islam');
  assert.equal(requests.get('d1', 'turk_islam'), seen);
});

test('karşılıksız yorum tanınır, eski kayıtlar karışmaz', () => {
  assert.equal(hasNoMatch(reading({ matched_terms: [], model_version: null })), true);
  assert.equal(hasNoMatch(reading({ matched_terms: null, model_version: null })), true);
  assert.equal(hasNoMatch(reading({ matched_terms: [] })), false);
  assert.equal(hasNoMatch(reading()), false);
});

const unmatched = (other_matches) =>
  reading({ matched_terms: [], model_version: null, other_matches });

test('en çok sembolü karşılayan mod önerilir; eşitlikte Psikoloji, Tasavvuf, Uzak Doğu', () => {
  const id = (counts) => suggestTradition(unmatched(counts))?.id;
  assert.equal(id({ ibn_sina: 1, mevlana: 2, uzak_dogu: 1 }), 'mevlana');
  assert.equal(id({ ibn_sina: 1, mevlana: 1, uzak_dogu: 2 }), 'uzak_dogu');
  assert.equal(id({ ibn_sina: 2, mevlana: 2, uzak_dogu: 2 }), 'ibn_sina');
  assert.equal(id({ ibn_sina: 0, mevlana: 1, uzak_dogu: 1 }), 'mevlana');
  assert.equal(
    suggestTradition(unmatched({ mevlana: 1 })).note,
    'Bu rüyaya Tasavvuf gözüyle bakabilirsin.',
  );
});

test('karşılık varsa veya hiçbir modda yoksa öneri çıkmaz, eski kayıtta Psikoloji kalır', () => {
  assert.equal(suggestTradition(reading({ other_matches: { ibn_sina: 3 } })), null);
  assert.equal(suggestTradition(unmatched({ ibn_sina: 0, mevlana: 0, uzak_dogu: 0 })), null);
  assert.equal(suggestTradition(unmatched(null)).id, 'ibn_sina');
  assert.equal(suggestTradition(unmatched(undefined)).id, 'ibn_sina');
});

test('yalnızca karşılığı olmadığı bilinen kart kapanır', () => {
  const traditional = reading({ other_matches: { ibn_sina: 0, mevlana: 1 } });
  assert.equal(isUnreadableBy(traditional, 'ibn_sina'), true);
  assert.equal(isUnreadableBy(traditional, 'mevlana'), false);
  assert.equal(isUnreadableBy(reading(), 'ibn_sina'), false);
  assert.equal(isUnreadableBy(undefined, 'ibn_sina'), false);
});

test('kaynak satırında yalnızca eser adı, bir kez yazar', () => {
  const source = (source_name, source_ref, source_type = 'klasik_metin') => ({
    sembol: 'x', source_name, source_ref, source_type,
  });
  assert.equal(
    sourceLine([
      source("Nablusî, Ta'tîrü'l-enâm", '«حية» maddesi'),
      source("Nablusî, Ta'tîrü'l-enâm", '«دم» maddesi'),
      source('Mevlânâ, Mesnevî', '1. defter, 72. bölüm (kuyuya bakan aslan) – Ganjoor numaralaması'),
      source('Zhougong Jiemeng', '«龍蛇入門主得財»'),
      source('Nielsen vd. (2003)', 'Nielsen vd. (2003), The Typical Dreams…', 'akademik'),
      source('Yijing', '30. heksagram (Li, Ateş)', 'cerceve'),
    ]),
    "Kaynak: Nablusî, Ta'tîrü'l-enâm · Mevlânâ, Mesnevî · Zhougong Jiemeng · Nielsen vd. (2003) · Yijing",
  );
  // Titles of compilations stay hidden.
  assert.equal(sourceLine([source('Bir site', 's. 3', 'derleme')]), 'Kaynak: Geleneksel tabir derlemesi');
});

test('paragraflar en fazla 600 ms içinde belirir', () => {
  assert.deepEqual(paragraphs(' Bir.\n\nİki.\n \nÜç. '), ['Bir.', 'İki.', 'Üç.']);
  for (let count = 1; count <= 20; count += 1) {
    const last = revealTiming(count - 1, count);
    assert.ok(last.delay + last.duration <= REVEAL_TOTAL_MS);
    assert.equal(revealTiming(0, count).delay, 0);
  }
});

const record = (status, version = CONSENT_VERSION) => ({ version, status, at: '2026-12-25T00:00:00.000Z' });

function consent(initial) {
  const server = { value: initial, online: true, reads: 0, writes: [] };
  const store = createConsentStore({
    read: async () => {
      server.reads += 1;
      if (!server.online) throw new Error('offline');
      return server.value;
    },
    write: async (next) => {
      if (!server.online) throw new Error('offline');
      server.writes.push(next);
      server.value = next;
    },
    now: () => new Date('2026-12-25T00:00:00.000Z'),
    timeoutMs: 20,
  });
  store.setAccount('u1');
  return { store, server, status: () => store.getSnapshot().status };
}
const reason = (expected) => (error) => error instanceof ConsentError && error.reason === expected;

test('bozuk veya eski sürüm onay, onay sayılmaz', () => {
  for (const value of [undefined, null, true, 'granted', {}, { status: 'granted' }, { ...record('granted'), status: 'yes' }]) {
    assert.equal(parseConsent(value), null);
  }
  assert.equal(consentSnapshot(null).status, 'unasked');
  assert.equal(consentSnapshot(record('granted', CONSENT_VERSION - 1)).status, 'unasked');
  assert.equal(consentSnapshot(record('granted')).status, 'granted');
  assert.equal(consentSnapshot(record('declined')).status, 'refused');
  assert.equal(consentSnapshot(record('withdrawn')).status, 'refused');
});

test('onay okunamazsa gönderim olmaz, oturumda okunmuş onay bilinir', async () => {
  const { store, server, status } = consent(record('granted'));
  server.online = false;
  await assert.rejects(store.refresh(), reason('unreadable'));
  assert.equal(status(), 'unknown');

  server.online = true;
  await store.refresh();
  assert.equal(status(), 'granted');
  // Recording may start from what is known; sending still needs a fresh read.
  server.online = false;
  await assert.rejects(store.assertFresh(), reason('unreadable'));
  assert.equal(status(), 'granted');
});

test('yanıt vermeyen sunucu beklemeyi sonsuza uzatmaz', async () => {
  const store = createConsentStore({
    read: () => new Promise(() => {}),
    write: () => new Promise(() => {}),
    timeoutMs: 10,
  });
  await assert.rejects(store.refresh(), reason('unreadable'));
  await assert.rejects(store.grant());
  assert.equal(store.getSnapshot().status, 'unknown');
});

test('başka telefonda geri çekilen onay göndermeden önce fark edilir', async () => {
  const { store, server, status } = consent(record('granted'));
  await store.refresh();
  server.value = record('withdrawn');
  await assert.rejects(store.assertFresh(), reason('refused'));
  assert.equal(status(), 'refused');
});

test('geri çekince gönderim durur; çekilemezse onay geçerli kalır', async () => {
  const { store, server, status } = consent(record('granted'));
  await store.refresh();
  server.online = false;
  await assert.rejects(store.withdraw());
  assert.equal(status(), 'granted');

  server.online = true;
  await store.withdraw();
  assert.equal(status(), 'refused');
  assert.deepEqual(server.writes, [record('withdrawn')]);
  await assert.rejects(store.assertFresh(), reason('refused'));
});

test('ret, kaydedilemese de bu oturumda yeniden sordurmaz', async () => {
  const { store, server, status } = consent(null);
  await store.refresh();
  assert.equal(status(), 'unasked');
  server.online = false;
  await store.decline();
  assert.equal(status(), 'refused');
});

test('kabul ancak hesaba yazılınca geçerli olur', async () => {
  const { store, server, status } = consent(null);
  await store.refresh();
  server.online = false;
  await assert.rejects(store.grant());
  assert.equal(status(), 'unasked');
  server.online = true;
  await store.grant();
  await store.assertFresh();
  assert.equal(status(), 'granted');
});

test('hesap değişince onay baştan okunur', async () => {
  const { store, status } = consent(record('granted'));
  await store.refresh();
  store.setAccount('u1');
  assert.equal(status(), 'granted');
  store.setAccount('u2');
  assert.equal(status(), 'unknown');
});

test('eski okuma, sonradan verilen yanıtı ezmez', async () => {
  let release;
  let value = record('granted');
  let first = true;
  const store = createConsentStore({
    read: () => {
      if (!first) return Promise.resolve(value);
      first = false;
      const old = value;
      return new Promise((resolve) => (release = () => resolve(old)));
    },
    write: async (next) => {
      value = next;
    },
  });
  const pending = store.refresh();
  await store.withdraw();
  release();
  assert.equal((await pending).status, 'refused');
});
