// Run: node --test src/lib/pattern-count.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  arcPoint,
  BLOB_MIN_RADIUS,
  blobPath,
  coverRadius,
  DROP,
  formatDuration,
  HOME_FIXED_HEIGHT,
  homeSceneWidth,
  inLastMinute,
  MAX_RECORDING_SECONDS,
  mixHex,
  needsDiscardConfirm,
  normalizeMetering,
  PEARL,
  reachedRecordingLimit,
  span,
} from './capture.ts';
import {
  blobLayout,
  buildRecentPatterns,
  comparisonLine,
  countSymbols,
  dayOffset,
  distinctColors,
  emotionSegments,
  featured,
  inCount,
  loadNightString,
  nightString,
  nightStringLabel,
  repeatingSymbols,
  streakTitle,
  symbolKey,
} from './pattern-count.ts';

const EMOTIONS = ['korku', 'kaygı', 'huzur', 'mutluluk', 'kafa karışıklığı'];
const NOW = new Date(2026, 11, 24, 21, 0);
const MODES = 4;

const dream = (id, daysAgo, extra = {}) => ({
  id,
  dream_date: dayOffset(extra.now ?? NOW, -daysAgo),
  input_type: extra.type ?? 'text',
  main_emotion: extra.emotion ?? null,
});
const reading = (dream_id, ...terms) => ({
  dream_id,
  matched_terms: terms.map((terim) => ({ terim })),
});
const build = (dreams, analyses = [], extra = {}) =>
  buildRecentPatterns({
    now: NOW,
    dreams,
    analyses,
    firstEntryDate: null,
    emotionNames: EMOTIONS,
    ...extra,
  });

test('7 rüya, 4 mod: hiçbir sayı 7yi geçmez', () => {
  const dreams = Array.from({ length: 7 }, (_, i) => dream(`d${i}`, i));
  const analyses = dreams.flatMap((d) =>
    Array.from({ length: MODES }, () => reading(d.id, 'Gece', 'GECE', 'gece ', 'Deniz')),
  );
  const result = build(dreams, analyses);
  assert.equal(result.dreamCount, 7);
  assert.deepEqual(
    result.symbols.map((s) => [s.label, s.count, s.dreamIds.length]),
    [
      ['Deniz', 7, 7],
      ['Gece', 7, 7],
    ],
  );
});

test('Türkçe yazım farkları birleşir', () => {
  assert.equal(symbolKey('IŞIK'), symbolKey('ışık'));
  assert.equal(symbolKey('İNCİR'), symbolKey('incir'));
  assert.equal(symbolKey('I\u0307NCI\u0307R'), 'incir');
  assert.equal(symbolKey('i\u0307ncir'), 'incir');
  assert.equal(symbolKey('  Boş   TABAK '), 'boş tabak');
  assert.notEqual(symbolKey('ISI'), symbolKey('İSİ'));
  const [only, ...rest] = countSymbols([reading('a', 'KAPI'), reading('b', 'Kapı')], []);
  assert.deepEqual([only.label, only.count, rest.length], ['Kapı', 2, 0]);
});

test('duygu adları sembol sayılmaz, duygularda görünür', () => {
  const dreams = [dream('a', 0, { emotion: 'korku' }), dream('b', 1, { emotion: 'korku' })];
  const result = build(dreams, [
    reading('a', 'KORKU', 'Kafa Karışıklığı', 'Yılan'),
    reading('b', 'Kaygı', 'yılan'),
  ]);
  assert.deepEqual(result.symbols.map((s) => s.key), ['yılan']);
  assert.deepEqual(result.emotions, [{ key: 'korku', label: 'Korku', count: 2 }]);
});

test('30 gün sınırı: bugün ve 29 gün öncesi içeride, 30 gün öncesi dışarıda', () => {
  const dreams = [dream('bugun', 0), dream('sinir', 29), dream('disari', 30), dream('yarin', -1)];
  const result = build(
    dreams,
    dreams.map((d) => reading(d.id, 'Su')),
    { firstEntryDate: dayOffset(NOW, -90) },
  );
  assert.equal(result.dreamCount, 2);
  assert.deepEqual(result.symbols[0].dreamIds, ['bugun', 'sinir']);
  assert.equal(result.previousCount, 1);
});

test('31 Aralık → 1 Ocak geçişinde ekran sıfırlanmaz', () => {
  const before = new Date(2026, 11, 31, 23, 59);
  const after = new Date(2027, 0, 1, 0, 1);
  assert.equal(dayOffset(after, -1), '2026-12-31');
  assert.equal(dayOffset(after, -29), '2026-12-03');
  const dreams = ['2026-12-20', '2026-12-28', '2026-12-31'].map((dream_date, i) => ({
    id: `d${i}`,
    dream_date,
    input_type: 'voice',
    main_emotion: 'huzur',
  }));
  const analyses = dreams.map((d) => reading(d.id, 'Gece'));
  const a = build(dreams, analyses, { now: before });
  const b = build(dreams, analyses, { now: after });
  assert.equal(a.dreamCount, 3);
  assert.equal(b.dreamCount, 3);
  assert.equal(featured(a).sentence, featured(b).sentence);
});

test('yorumlanmamış rüyalar orana girmez, ayrıca söylenir', () => {
  const dreams = Array.from({ length: 7 }, (_, i) => dream(`d${i}`, i));
  const analyses = [
    ...['d0', 'd1', 'd2', 'd3'].map((id) => reading(id, 'Gece')),
    // Analysed, but nothing matched: still an interpreted dream.
    { dream_id: 'd4', matched_terms: [] },
  ];
  const card = featured(build(dreams, analyses));
  assert.equal(card.sentence, 'Son 30 günde rüyalarında en çok gece vardı.');
  assert.equal(card.detail, "Yorumlanan 5 rüyanın 4'ünde");
  assert.equal(card.pending, '2 rüyan henüz yorumlanmadı.');

  const all = featured(build(dreams, dreams.map((d) => reading(d.id, 'Gece'))));
  assert.equal(all.pending, null);
});

test('hiç yorum yoksa kart yönlendirir, duygular kalır', () => {
  const result = build([0, 1, 2].map((i) => dream(`d${i}`, i, { emotion: 'huzur' })));
  const card = featured(result);
  assert.equal(card.sentence, 'Rüyalarını yorumlattıkça semboller burada belirecek.');
  assert.equal(card.detail, null);
  assert.equal(card.hasSymbol, false);
  assert.equal(result.emotions[0].count, 3);
});

test('sadece his kayıtları rüya sayısına girmez, duygularda sayılır', () => {
  const dreams = [
    dream('r1', 3, { emotion: 'korku' }),
    dream('r2', 4, { emotion: 'korku' }),
    dream('h1', 0, { type: 'feeling_only', emotion: 'huzur' }),
    dream('h2', 40, { type: 'feeling_only', emotion: 'huzur' }),
  ];
  const result = build(dreams, [reading('r1', 'Su'), reading('h1', 'Su')], {
    firstEntryDate: dayOffset(NOW, -90),
  });
  assert.equal(result.dreamCount, 2);
  assert.equal(result.interpretedCount, 1);
  assert.equal(result.symbols[0].count, 1);
  assert.equal(result.previousCount, null);
  assert.deepEqual(result.emotions.map((e) => [e.key, e.count]), [['korku', 2], ['huzur', 1]]);
});

test('karşılaştırma ilk kayıt en az 60 gün önceyse görünür', () => {
  const dreams = [
    ...Array.from({ length: 7 }, (_, i) => dream(`a${i}`, i)),
    ...[30, 35, 40, 50, 59].map((n) => dream(`b${n}`, n)),
  ];
  const line = (daysAgo) =>
    comparisonLine(
      build(dreams, [], { firstEntryDate: daysAgo === null ? null : dayOffset(NOW, -daysAgo) }),
    );
  assert.equal(line(60), 'Önceki 30 günde 5 rüya yazmıştın, son 30 günde 7.');
  assert.equal(line(59), null);
  assert.equal(line(null), null);
});

test('eşitlik cümleleri', () => {
  const card = (...terms) =>
    featured(build([dream('a', 0), dream('b', 1)], ['a', 'b'].map((id) => reading(id, ...terms))));
  assert.equal(card('Gece', 'Deniz').sentence, 'Son 30 günde rüyalarında en çok deniz ve gece vardı.');
  assert.equal(card('Gece', 'Deniz').detail, "İkisi de yorumlanan 2 rüyanın 2'sinde");
  assert.equal(card('Gece', 'Deniz', 'İncir').sentence, 'Son 30 günde birkaç sembol aynı sıklıkta geçti.');
  assert.equal(
    card('Gece', 'Deniz', 'İncir').detail,
    "Deniz, gece ve incir: her biri yorumlanan 2 rüyanın 2'sinde",
  );
  assert.match(card('A', 'B', 'C', 'D', 'E').detail, /^A, b, c ve 2 sembol daha: her biri/);
  const once = build([dream('a', 0)], [reading('a', 'Gece')]);
  assert.equal(featured(once).sentence, 'Son 30 günde tekrar eden bir sembol henüz yok.');
  assert.equal(repeatingSymbols(once).length, 0);
});

test('sayı ekleri', () => {
  const expected =
    "1'inde 2'sinde 3'ünde 4'ünde 5'inde 6'sında 7'sinde 8'inde 9'unda 10'unda 20'sinde 30'unda 40'ında 50'sinde 60'ında 70'inde 80'inde 90'ında 100'ünde 26'sında";
  assert.equal(expected.split(' ').map((s) => inCount(parseInt(s, 10))).join(' '), expected);
});

test('lekeler hücresinde kalır ve çakışmaz', () => {
  for (const counts of [[1], [5, 2], [3, 3, 3], [4, 4, 2, 2], [6, 6, 6, 6, 6], [30, 9, 4, 2, 2]]) {
    for (let width = 272; width <= 560; width += 8) {
      const rows = blobLayout(counts, width);
      assert.deepEqual(rows, blobLayout(counts, width));
      assert.equal(rows.flatMap((r) => r.cells).length, counts.length);
      for (const { cells, cellWidth, height } of rows) {
        cells.forEach((c, column) => {
          assert.ok(c.cx - c.r >= column * cellWidth && c.cx + c.r <= (column + 1) * cellWidth);
          assert.ok(c.cy - c.r >= 0 && c.cy + c.r <= height);
          assert.ok(c.r * 2 >= 44);
        });
      }
    }
  }
  assert.deepEqual(blobLayout([], 300), []);
  assert.deepEqual(blobLayout([2], 0), []);
});

test('duygu şeridi en fazla 6 dilim, toplam korunur, renkler ayrışır', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ key: `e${i}`, label: `E${i}`, count: 9 - i }));
  const segments = emotionSegments(many);
  assert.equal(segments.length, 6);
  assert.equal(segments[5].label, 'Diğer');
  assert.equal(segments.reduce((sum, s) => sum + s.count, 0), 45);
  assert.deepEqual(distinctColors(['x', 'x', 'y', 'x'], ['x', 'y', 'z', 'w']), ['x', 'y', 'z', 'w']);
});

// --- Night string -----------------------------------------------------------

const days = (now, ...offsets) => offsets.map((n) => dayOffset(now, -n));
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const string = (entries, dreamless = [], now = NOW) =>
  nightString({ now, entryDates: days(now, ...entries), dreamlessDates: days(now, ...dreamless) });
const kinds = ({ week }) => week.map((d) => d.kind);

test('dizi ay ve yıl geçişinde kesilmez', () => {
  assert.equal(string([0, 1, 2], [], new Date(2027, 0, 1, 0, 1)).streak, 3);
  assert.equal(string([0, 2], [1, 3], new Date(2027, 2, 2)).streak, 4);
  assert.equal(string(range(0, 3), [], new Date(2028, 2, 1)).streak, 4);
  const newYear = nightString({
    now: new Date(2027, 0, 1, 9),
    entryDates: ['2026-12-30', '2027-01-01'],
    dreamlessDates: ['2026-12-31'],
  });
  assert.equal(newYear.streak, 3);
});

test('bugün boşsa dün biten dizi gösterilir', () => {
  assert.equal(string([1, 2], [3]).streak, 3);
  assert.equal(kinds(string([1, 2], [3])).at(-1), 'empty');
  assert.equal(string([2, 3]).streak, 0);
  assert.equal(string([]).streak, 0);
});

test('aynı gün iki kayıt bir kez sayılır, rüya önceliklidir', () => {
  const result = string([0, 0, 1], [0, 1, 2]);
  assert.equal(result.streak, 3);
  assert.deepEqual(kinds(result), ['empty', 'empty', 'empty', 'empty', 'dreamless', 'dream', 'dream']);
});

test('geri alma diziyi önceki hâline döndürür', () => {
  const before = string([1, 2]);
  const marked = string([1, 2], [0]);
  assert.equal(marked.streak, 3);
  assert.equal(kinds(marked).at(-1), 'dreamless');
  assert.deepEqual(string([1, 2], []), before);
  assert.equal(before.streak, 2);
});

test('ekran okuyucu tek cümle duyar', () => {
  assert.equal(
    nightStringLabel(string([0, 2, 5], [1])),
    "3 gecelik dizi. Son 7 günün 3'ünde rüya, 1'inde rüyasız gece.",
  );
  assert.equal(nightStringLabel(string([0])), "1 gecelik dizi. Son 7 günün 1'inde rüya.");
  assert.equal(nightStringLabel(string([])), 'Dizin bu gece başlayabilir. Son 7 günde kayıt yok.');
  assert.equal(streakTitle(0), 'Dizin bu gece başlayabilir');
});

/** Behaves like the API: newest first, never more than 1000 rows per request. */
function fakeTable(dates) {
  const rows = [...dates].sort().reverse();
  const calls = [];
  const pager = async (before, limit) => {
    calls.push(before);
    return rows.filter((date) => date < before).slice(0, Math.min(limit, 1000));
  };
  return { pager, calls };
}
async function load(entryDates, dreamlessDates = [], pageSize = undefined) {
  const entries = fakeTable(entryDates);
  const dreamless = fakeTable(dreamlessDates);
  const result = await loadNightString({
    now: NOW,
    entries: entries.pager,
    dreamless: dreamless.pager,
    pageSize,
  });
  return { result, calls: entries.calls.length, dreamlessCalls: dreamless.calls.length };
}

test("1000'den fazla kayıtta dizi sayfa sınırında kesilmez", async () => {
  const long = days(NOW, ...range(0, 2499));
  assert.equal((await load(long)).result.streak, 2500);
  assert.equal((await load(long, [], 1000)).result.streak, 2500);

  // Several entries per day, with a page boundary in the middle of a day.
  const triple = days(NOW, ...range(0, 1199)).flatMap((d) => [d, d, d]);
  assert.equal((await load(triple)).result.streak, 1200);

  // Alternating tables: each holds only half of the streak.
  const even = days(NOW, ...range(0, 2399).filter((n) => n % 2 === 0));
  const odd = days(NOW, ...range(0, 2399).filter((n) => n % 2 === 1));
  assert.equal((await load(even, odd)).result.streak, 2400);
});

test('dizi kırılınca daha eski sayfalar çekilmez', async () => {
  const history = range(20, 3000);
  const short = await load(days(NOW, ...range(0, 9), ...history));
  assert.deepEqual([short.result.streak, short.calls], [10, 1]);
  const none = await load(days(NOW, ...history));
  assert.deepEqual([none.result.streak, none.calls], [0, 1]);
  const middle = await load(days(NOW, ...range(0, 699), ...range(720, 3000)));
  assert.deepEqual([middle.result.streak, middle.calls, middle.dreamlessCalls], [700, 2, 1]);
});

test('sayfalı sonuç, bütün kayıtlarla hesaplanan diziyle aynıdır', async () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 300; i += 1) {
    const pick = (chance) => days(NOW, ...range(0, 40).filter(() => random() < chance));
    const entries = pick(0.7).flatMap((d) => (random() < 0.3 ? [d, d, d] : [d]));
    const dreamless = pick(0.6);
    const { result } = await load(entries, dreamless, 1 + Math.floor(random() * 6));
    assert.deepEqual(result, nightString({ now: NOW, entryDates: entries, dreamlessDates: dreamless }));
  }
});

test('leaving asks only when there is something to lose', () => {
  for (const status of ['recording', 'paused']) {
    assert.equal(needsDiscardConfirm(status, 2), false);
    assert.equal(needsDiscardConfirm(status, 3), true);
  }
  // Audio kept for a retry is always worth asking about.
  assert.equal(needsDiscardConfirm('failed', 0), true);
  assert.equal(needsDiscardConfirm('processing', 0), true);
  for (const status of ['idle', 'starting', 'done']) {
    assert.equal(needsDiscardConfirm(status, 60), false);
  }
});

test('recording ends at 10 minutes and says so one minute earlier', () => {
  assert.equal(MAX_RECORDING_SECONDS, 600);
  assert.equal(reachedRecordingLimit(599_999), false);
  assert.equal(reachedRecordingLimit(600_000), true);
  for (const status of ['recording', 'paused']) {
    assert.equal(inLastMinute(status, 539), false);
    assert.equal(inLastMinute(status, 540), true);
  }
  for (const status of ['idle', 'starting', 'processing', 'failed', 'done']) {
    assert.equal(inLastMinute(status, 600), false);
  }
});

test('microphone level is silent when unknown', () => {
  assert.equal(normalizeMetering(undefined), 0);
  assert.equal(normalizeMetering(-Infinity), 0);
  assert.equal(normalizeMetering(-160), 0);
  assert.equal(normalizeMetering(-25), 0.5);
  assert.equal(normalizeMetering(0), 1);
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(754), '12:34');
});

test('the drop covers the screen from any touch point', () => {
  const screen = { width: 402, height: 874 };
  for (const origin of [{ x: 0, y: 0 }, { x: 201, y: 560 }, { x: 402, y: 874 }, { x: 90, y: 760 }]) {
    const r = coverRadius(origin, screen);
    for (const [x, y] of [[0, 0], [402, 0], [0, 874], [402, 874]]) {
      assert.ok(Math.hypot(x - origin.x, y - origin.y) <= r + 1e-9);
    }
  }
  for (const seed of [0.6, 2.3, 4.1]) {
    const numbers = blobPath(seed).match(/-?\d+\.\d+/g).map(Number);
    const points = [];
    for (let i = 0; i < numbers.length; i += 2) points.push([numbers[i], numbers[i + 1]]);
    // Sample the real curve, not just its control points.
    let from = points[0];
    for (let i = 1; i < points.length; i += 2) {
      const [c, to] = [points[i], points[i + 1]];
      for (let t = 0; t <= 1; t += 0.1) {
        const at = (k) => (1 - t) ** 2 * from[k] + 2 * (1 - t) * t * c[k] + t * t * to[k];
        assert.ok(Math.hypot(at(0), at(1)) >= BLOB_MIN_RADIUS);
      }
      from = to;
    }
  }
  assert.ok(DROP.cover < DROP.reveal && DROP.total <= 550);
});

test('the pearl rises, then lands exactly on the lake', () => {
  const lake = { x: -80, y: -190 };
  assert.deepEqual(arcPoint(1, lake, 36), lake);
  const start = arcPoint(0, lake, 36);
  assert.equal(Math.hypot(start.x, start.y), 0);
  const highest = Math.min(...Array.from({ length: 21 }, (_, i) => arcPoint(i / 20, lake, 36).y));
  assert.ok(highest < lake.y);
  assert.equal(span(PEARL.land, PEARL.shrinkTo, PEARL.land), 1);
  assert.ok(PEARL.total <= 1100);
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
});

test('home scene leaves room for the last buttons', () => {
  const source = { width: 329, lakeEdge: 285 };
  // iPhone 17: 874 pt minus the status bar, home indicator and tab bar.
  const height = 874 - 62 - 34 - 49;
  const width = homeSceneWidth({ width: 402, height, source });
  assert.ok(width >= 402 * 0.88 && width <= 402);
  assert.ok(HOME_FIXED_HEIGHT + (width / source.width) * source.lakeEdge <= height + 1e-9);
  // iPhone SE scrolls: the scene stops shrinking at 88%.
  assert.equal(homeSceneWidth({ width: 375, height: 667 - 20 - 49, source }), 375 * 0.88);
  assert.equal(homeSceneWidth({ width: 440, height: 956 - 62 - 34 - 49, source }), 440);
});
