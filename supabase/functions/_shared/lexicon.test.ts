// Run: node --test supabase/functions/_shared/lexicon.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildMatchedTerms,
  buildSources,
  buildTerms,
  countMatches,
  findStyleIssues,
  findViolations,
  formatRowsForPrompt,
  isMeaningfulText,
  type LexiconRow,
  lookupLexicon,
  modernGapText,
  noMatchText,
  parseDreamSymbols,
  resolveUsedRows,
  selectRows,
  SENSITIVE_MEANING_TEXT,
  stripViolations,
} from "./lexicon.ts";

function row(overrides: Partial<LexiconRow>): LexiconRow {
  return {
    term: "yılan",
    mod: "geleneksel",
    id: "yilan-g",
    sembol: "Yılan",
    anlam: "Gizli düşmana yorulur.",
    source_name: "Nablusî",
    source_ref: "Ta'tîrü'l-enâm",
    source_type: "klasik_metin",
    hassas: false,
    ...overrides,
  };
}

const none = { transcript: "", rows: [] };
const words = (text: string, context = none) =>
  findViolations(text, context).map((v) => v.match);

// --- symbols, terms, selection ---------------------------------------------

test("yılan + diş dökülmesi: uzun ifade kökün önüne geçer", () => {
  const symbols = parseDreamSymbols([
    { ifade: "yılan", kok: "yılan" },
    { ifade: "diş dökülmesi", kok: "diş" },
  ]);
  assert.deepEqual(buildTerms(symbols), ["yılan", "diş dökülmesi", "diş"]);

  const { rows, unmatched } = selectRows(
    [
      row({}),
      row({ term: "diş", id: "dis-g", sembol: "Diş" }),
      row({ term: "diş dökülmesi", id: "dis-dok-g", sembol: "Diş dökülmesi" }),
      row({ term: "yılan", mod: "tasavvuf", id: "yilan-t" }),
    ],
    symbols,
    "geleneksel",
  );
  assert.deepEqual(rows.map((r) => r.id), ["yilan-g", "dis-dok-g"]);
  assert.equal(unmatched.length, 0);
});

test("ifade eşleşmezse kök kullanılır; ayrı sembol olan kök korunur", () => {
  const dis = row({ term: "diş", id: "dis" });
  const dok = row({ term: "diş dökülmesi", id: "dok" });
  const phrase = { phrase: "diş dökülmesi", root: "diş", modern: false };
  const root = { phrase: "diş", root: "diş", modern: false };
  assert.deepEqual(selectRows([dis], [phrase], "geleneksel").rows, [dis]);
  assert.deepEqual(selectRows([dis, dok], [phrase, root], "geleneksel").rows, [dok, dis]);
});

test("INEK ve İNEK tek satıra iner", () => {
  const symbols = parseDreamSymbols([
    { ifade: "INEK", kok: "INEK" },
    { ifade: "İNEK", kok: "İNEK" },
    { ifade: "inek", kok: "inek" },
  ]);
  assert.equal(symbols.length, 1);
  const { rows } = selectRows([row({ term: "inek", id: "inek" })], symbols, "geleneksel");
  assert.deepEqual(rows.map((r) => r.id), ["inek"]);
});

test("RPC aksansız terim döndürürse eşleşir, ama kus kuş'un satırını almaz", () => {
  const kus = { phrase: "kuş", root: "kuş", modern: false };
  const kus2 = { phrase: "kus", root: "kus", modern: false };
  assert.equal(selectRows([row({ term: "kus" })], [kus], "geleneksel").rows.length, 1);
  const result = selectRows([row({ term: "kuş" })], [kus, kus2], "geleneksel");
  assert.deepEqual(result.unmatched, [kus2]);
});

test("bozuk sembol yanıtı 'eşleşme yok' sayılmaz, hata fırlatır", () => {
  assert.throws(() => parseDreamSymbols(undefined));
  assert.throws(() => parseDreamSymbols({ ifade: "su" }));
  assert.throws(() => parseDreamSymbols([{ foo: 1 }]));
  assert.deepEqual(parseDreamSymbols([]), []);
});

test("sınav: gelenekselde sabit cümle, diğer modlarda genel metin", () => {
  const symbols = parseDreamSymbols([{ ifade: "sınav", kok: "sınav", modern: true }]);
  const { rows, unmatched } = selectRows([], symbols, "geleneksel");
  assert.equal(rows.length, 0);
  assert.match(
    noMatchText(unmatched, "geleneksel", true),
    /^Klasik tabir kitaplarında bu sembolün karşılığı yok: sınav\..*diğer yorumlara bakabilirsin\.$/,
  );
  assert.doesNotMatch(noMatchText(unmatched, "psikoloji", true), /Klasik tabir/);
  // Nothing to look at elsewhere: the other readings are not promised.
  assert.doesNotMatch(noMatchText(unmatched, "geleneksel", false), /diğer yorumlara/);
  assert.equal(modernGapText([{ phrase: "taş", root: "taş", modern: false }], "geleneksel"), null);
});

test("diğer modlarda karşılığı olan semboller aynı sonuçtan sayılır", () => {
  const symbols = parseDreamSymbols([
    { ifade: "sınav", kok: "sınav", modern: true },
    { ifade: "geç kalmak", kok: "geç kalmak" },
  ]);
  const rows = [
    row({ term: "sınav", mod: "psikoloji", id: "s-p" }),
    // Two rows of one symbol count once.
    row({ term: "sınav", mod: "psikoloji", id: "s-p2" }),
    row({ term: "geç kalmak", mod: "psikoloji", id: "g-p" }),
    row({ term: "sınav", mod: "tasavvuf", id: "s-t" }),
  ];
  assert.equal(countMatches(rows, symbols, "psikoloji"), 2);
  assert.equal(countMatches(rows, symbols, "tasavvuf"), 1);
  assert.equal(countMatches(rows, symbols, "uzak_dogu"), 0);
});

// --- RPC -------------------------------------------------------------------

test("lookupLexicon tek çağrı yapar, hatada çökmez", async () => {
  let calls = 0;
  const ok = await lookupLexicon({
    rpc: (fn, args) => {
      calls += 1;
      assert.equal(fn, "lexicon_lookup");
      assert.deepEqual(args, { terms: ["diş dökülmesi", "diş"] });
      return Promise.resolve({ data: [row({})], error: null });
    },
  }, ["diş dökülmesi", "diş"]);
  assert.equal(calls, 1);
  assert.equal(ok.failed, false);
  assert.equal(ok.rows.length, 1);

  const originalError = console.error;
  console.error = () => {};
  try {
    const failing = [
      () => Promise.resolve({ data: null, error: { code: "42883" } }),
      () => Promise.resolve({ data: null, error: null }),
      () => Promise.reject(new Error("network")),
    ];
    for (const rpc of failing) {
      assert.deepEqual(await lookupLexicon({ rpc }, ["su"]), { rows: [], failed: true });
    }
  } finally {
    console.error = originalError;
  }
});

// --- prompt rows and sources -----------------------------------------------

test("modele kaynak adı gitmez, hassas satır işaretlenir", () => {
  const text = formatRowsForPrompt([row({ hassas: true })]);
  assert.match(text, /^1\. sembol: Yılan .*HASSAS$/);
  assert.doesNotMatch(text, /Nablus/);
});

test("hassas satırın ham anlamı ve gerekçesi istemciye gitmez", () => {
  const raw = "Ağır bir anlam.";
  const terms = buildMatchedTerms([
    { row: row({}), reason: "Yılan geçiyor." },
    { row: row({ sembol: "Ölü", anlam: raw, hassas: true }), reason: raw },
  ]);
  assert.deepEqual(terms, [
    { terim: "Yılan", anlam: "Gizli düşmana yorulur.", reason: "Yılan geçiyor." },
    { terim: "Ölü", anlam: SENSITIVE_MEANING_TEXT, reason: "", hassas: true },
  ]);
  assert.doesNotMatch(JSON.stringify(terms), /Ağır/);
});

test("geçersiz satır numaraları atılır, tahmini satır eklenmez", () => {
  const rows = [row({ id: "a" }), row({ id: "b" })];
  const used = resolveUsedRows(
    [{ satir: 2, neden: "geçiyor" }, { satir: "2" }, { satir: 9 }, { satir: 0 }, { satir: 1.5 }, null],
    rows,
  );
  assert.deepEqual(used, [{ row: rows[1], reason: "geçiyor" }]);
  assert.deepEqual(resolveUsedRows(undefined, rows), []);
  assert.deepEqual(buildSources([]), []);
});

test("kaynaklar tekrarsızdır ve gizlenmesi gereken adlar çıkmaz", () => {
  const sources = buildSources([
    row({ id: "1" }),
    row({ id: "2" }),
    row({ source_type: "derleme", source_name: "Gizli Eser", source_ref: "s. 4" }),
    row({ source_type: "bilinmeyen", sembol: "Su", source_name: "Gizli Eser" }),
    row({ mod: "tasavvuf", source_type: "cerceve", source_name: "Mevlânâ", source_ref: "Mesnevî" }),
    row({ mod: "psikoloji", source_type: "cerceve", source_name: "İbn-i Sînâ", source_ref: "" }),
    row({ mod: "uzak_dogu", source_type: "cerceve", source_name: "Daoizm", source_ref: "" }),
  ]);
  assert.deepEqual(sources.map((s) => [s.source_name, s.source_ref, s.source_type]), [
    ["Nablusî", "Ta'tîrü'l-enâm", "klasik_metin"],
    ["Geleneksel tabir derlemesi", null, "derleme"],
    ["Geleneksel tabir derlemesi", null, "derleme"],
    ["Tasavvuf", null, "cerceve"],
    ["Psikoloji", null, "cerceve"],
    ["Daoizm", null, "cerceve"],
  ]);
  assert.doesNotMatch(JSON.stringify(sources), /Gizli|Mevl|Sînâ|Mesnev/);
});

// --- rule check ------------------------------------------------------------

test("tam kelime sınırı: başka kelimenin içindeki parça ihlal değildir", () => {
  assert.deepEqual(
    words(
      "Hidayet, şikayet ve nihayet kelimeleri; gecelik giymek; bir hadise; hayal kuran biri; kısa bir süre; bu surete bakmak.",
    ),
    [],
  );
});

test("kaynak kelimeleri ekleriyle birlikte yakalanır", () => {
  for (
    const text of [
      "Bir ayette geçer.",
      "Ayetlerde anlatılır.",
      "Bu hadiste söylenir.",
      "Yusuf suresinde geçer.",
      "Şu beyitte anlatılır.",
      "Kur'an'da geçer.",
      "Kuran böyle der.",
      "Nablusî'ye göre hayırdır.",
      "İbn Sîrîn böyle yorar.",
      "Mevlânâ’nın dediği gibi.",
      "Eserin s. 12 kısmında yazar.",
      "Kitabın 45. sayfasında yazar.",
    ]
  ) {
    assert.equal(findViolations(text, none)[0]?.category, "kaynak", text);
  }
});

test("düşük yalnızca bebek/hamilelik bağlamında ihlaldir", () => {
  assert.deepEqual(words("Düşük enerjili bir dönemi düşündürebilir."), []);
  assert.deepEqual(words("Beklentini düşük tutman iyi gelebilir."), []);
  assert.deepEqual(words("Hamilelikte düşük ihtimaline yorulur."), ["düşük"]);
  assert.deepEqual(words("Bebeğin için düşük tehlikesi var."), ["düşük"]);
  // Different sentences do not form a context.
  assert.deepEqual(words("Bebek yeni bir başlangıçtır. Düşük tempo iyi gelebilir."), []);
});

test("rüyada veya sözlük satırında geçen kelime ihlal değildir", () => {
  const text = "Kur'an okumak ve sureyi duymak gönül ferahlığına yorulur.";
  assert.equal(findViolations(text, none).length, 2);
  assert.deepEqual(
    words(text, {
      transcript: "",
      rows: [row({ sembol: "Kur'an", anlam: "Sure okumak ferahlığa yorulur." })],
    }),
    [],
  );
  assert.deepEqual(words("Duyduğun ayet huzura yorulur.", { transcript: "Bir ayet duydum", rows: [] }), []);
  // The exemption is per word, not global.
  assert.deepEqual(
    words("Bu ayet ve hadis bunu anlatır.", { transcript: "Bir ayet duydum", rows: [] }),
    ["hadis"],
  );
});

test("felaket kehaneti yakalanır, güven veren cümle yakalanmaz", () => {
  for (
    const text of [
      "Yakınlarından biri ölecek.",
      "Eceline işarettir.",
      "Bu, hastalığa işaret eder.",
      "Bir felaketin habercisi olabilir.",
      "Yakında boşanabilirsin.",
    ]
  ) {
    assert.equal(findViolations(text, none)[0]?.category, "kehanet", text);
  }
  assert.deepEqual(
    words("Bu rüya ölüm habercisi değildir. Hastalığa yorulmaz. Ölmüş annenle konuşman özlemi düşündürebilir."),
    [],
  );
  // A dream about death does not license a prophecy about death.
  assert.deepEqual(
    words("Annen ölecek.", { transcript: "Ölmüş annemle konuştum", rows: [] }),
    ["ölecek"],
  );
});

test("teşhis yakalanır, 'teşhis değildir' yakalanmaz", () => {
  assert.equal(findViolations("Sende depresyon var.", none)[0]?.category, "teshis");
  assert.equal(findViolations("Bu kaygı bozukluğudur.", none)[0]?.category, "teshis");
  assert.deepEqual(words("Bu bir teşhis değildir."), []);
});

test("'gösterir' ihlal sayılmaz ve silinmez", () => {
  const text = "Rüya yeni bir başlangıcı gösterir.";
  assert.deepEqual(words(text), []);
  assert.equal(stripViolations(text, none), text);
});

test("yalnızca ihlalli cümle silinir, paragraflar korunur", () => {
  assert.equal(
    stripViolations(
      "Yılan gizli bir gerilime yorulur. Eserin s. 12 kısmında yazar. Sakin kalmak iyi gelebilir.\n\nHz. Mevlana böyle der. Su ferahlıktır.",
      none,
    ),
    "Yılan gizli bir gerilime yorulur. Sakin kalmak iyi gelebilir.\n\nSu ferahlıktır.",
  );
});

test("silme sonrası boş veya çok kısa metin kaydedilebilir sayılmaz", () => {
  assert.equal(isMeaningfulText(stripViolations("Yakında öleceksin.", none)), false);
  assert.equal(isMeaningfulText("Hayırlı olsun."), false);
  assert.equal(
    isMeaningfulText("Yılan görmek, çevrende dile getirilmemiş bir gerilime yorulur ve dikkatli olmayı düşündürebilir."),
    true,
  );
});

// --- style check -----------------------------------------------------------

const style = (text: string, mod: Parameters<typeof findStyleIssues>[1] = "geleneksel", dream = "") =>
  findStyleIssues(text, mod, dream);

test("siz'li hitap yakalanır", () => {
  for (
    const text of [
      "Rüyanız hayırlıdır.",
      "Hayatınızda bir dönem kapanıyor.",
      "Bu size iyi gelir.",
      "Sizin için ferahlıktır.",
      "Yakında görürsünüz.",
      "Gölgeniz peşinizde.",
      "Gövdeniz yorgun.",
      "Yolunuzu buldunuz.",
      "Gücünüze güvenin.",
    ]
  ) {
    assert.notDeepEqual(style(text), [], text);
  }
});

test("siz'li hitaba benzeyen kelimeler ihlal değildir", () => {
  assert.deepEqual(
    style(
      "Deniz sakindi, denizin dibinde Akdeniz ve Karadeniz vardı. Yalnız kaldın, henüz dönmedin. " +
        "Gündüz yıldız görünmez. Genizden gelen sessiz, sensiz, sonsuz ve temiz bir ses. Elin boş, benzin soluk.",
    ),
    [],
  );
});

test("yasak kalıplar ekleriyle yakalanır", () => {
  for (
    const text of [
      "Yılanın kazançla ilişkilendirilmesi buna uyar.",
      "Bu sahne bir çağrışım yapabilir.",
      "İç süreçlerine dair bir işarettir.",
      "Arada bir etkileşim yaratabilir.",
      "Geçmişteki deneyimlerin yansıması gibidir.",
      "Geçmiş deneyimlerinin bir yansımasıdır.",
      "Olumlu değişimlerin habercisi sayılır.",
    ]
  ) {
    assert.equal(style(text).length, 1, text);
  }
});

test("mod kalıpları yalnızca kendi modunda ihlaldir; 'enerji' tek başına serbesttir", () => {
  assert.deepEqual(style("Bilinçaltın sana diyor ki dur.", "psikoloji"), ["bilinçaltın sana diyor"]);
  assert.deepEqual(style("Bilinçaltın sana diyor ki dur."), []);

  assert.deepEqual(style("Suyun enerjisi dingin. Bu enerji akar, enerjinin yönü değişir.", "uzak_dogu"), []);
  assert.deepEqual(style("Enerjin yükseliyor.", "uzak_dogu"), ["enerjin", "enerjin yükseliyor"]);
  assert.deepEqual(style("Enerjini yükselt.", "uzak_dogu"), ["enerjini", "enerjini yükselt"]);
  assert.deepEqual(style("Evren sana sesleniyor.", "uzak_dogu"), ["evren sana"]);
  assert.deepEqual(style("Enerjini topla.", "psikoloji"), []);
});

test("rüyada geçen ifade dil ihlali sayılmaz", () => {
  assert.deepEqual(style("Hocan 'rüyanız hayırlı' dedi.", "geleneksel", "Hocam rüyanız hayırlı dedi"), []);
});
