// Run: node --test src/lib/pattern-count.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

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
  queryRange,
  repeatingSymbols,
  symbolKey,
  weekLabel,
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
  assert.deepEqual(b.week.map((d) => d.filled), [false, false, true, false, false, true, false]);
});

test('sorgu iki pencereyi ve serinin eski aralığını kapsar', () => {
  assert.deepEqual(queryRange(new Date(2027, 2, 1)), { start: '2027-01-01', end: '2027-03-31' });
  for (let i = 0; i < 800; i += 1) {
    const now = new Date(2026, 0, 1 + i, 12);
    const { start, end } = queryRange(now);
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const oldStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    assert.ok(start <= dayOffset(now, -59));
    assert.ok(start <= dayOffset(oldStart, 0));
    assert.ok(end >= dayOffset(now, 0) && end.startsWith(`${now.getFullYear()}-${month}`));
  }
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

test('sadece his kayıtları yalnızca aylarda ve duygularda sayılır', () => {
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
  assert.equal(result.week[6].filled, true);
  assert.equal(weekLabel(result.week), "Son 7 günün 3'ünde kayıt var");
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
