// Умный поиск: строка «кобальт 2020 автомат до 12к ташкент» -> фильтры.
// Понимает кириллицу и латиницу (узб./рус.), неправильную раскладку (сщифде = cobalt), опечатки,
// год / диапазон лет, пробег, цену в $ и сумах, коробку, топливо, регион, «дёшево», «свежие».

export type Dict = { models: [string, string, string][]; makes: [string, string][]; regions: [string, string, string | null][]; usd: number };
export type SearchFilters = Partial<{ mk: string; xmk: string; md: string; yFrom: string; yTo: string; pFrom: string; pTo: string;
  kmTo: string; rg: string; f: string; tr: string; age: string; low: boolean;
  ps: string; cl: string; pz: boolean; tg: boolean; ob: boolean; kr: boolean; rs: boolean; dr: boolean }>;
export type Chip = { label: string; tokens: number[] };
export type Parsed = { filters: SearchFilters; chips: Chip[]; rest: string[] };

import { COLS } from "./collections";

// ---------- нормализация: как в workers/dotavto/text.py ----------
const CYR: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n",
  о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "",
  э: "e", ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "h",
  ö: "o", ğ: "g", ş: "sh", ç: "ch",
};
export const norm = (s: string) =>
  [...s.toLowerCase()].map((ch) => CYR[ch] ?? ch).join("").replace(/[ʻʼ’‘`']/g, "")
    .replace(/[^a-z0-9.+/$ ]+/g, " ").replace(/\s+/g, " ").trim();

// ---------- раскладка ----------
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const RU = "йцукенгшщзхъфывапролджэячсмитьбюё";
const swap = (s: string, from: string, to: string) => [...s.toLowerCase()].map((ch) => { const i = from.indexOf(ch); return i >= 0 ? to[i] : ch; }).join("");
const ruToEn = (s: string) => swap(s, RU, EN);
const enToRu = (s: string) => swap(s, EN, RU);

// ---------- опечатки: расстояние Дамерау–Левенштейна с ранним выходом ----------
function dist(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}
const allowed = (len: number) => (len <= 3 ? 0 : len <= 5 ? 1 : 2);

/** Оценка совпадения запроса с алиасом: 0 — нет, больше — лучше. */
function score(q: string, alias: string): number {
  if (q === alias) return 100 + alias.length;
  if (alias.length <= 3 || q.length < 3) return 0;  // «r4», «k5», «at» — только точно
  if (alias.startsWith(q) && q.length >= 4 && q.length >= alias.length - 3) return 70 + q.length;  // ещё печатает: «gentr»
  const e = dist(q, alias, allowed(alias.length));
  return e <= allowed(alias.length) ? 80 - e * 10 + alias.length : 0;
}

// ---------- словари слов ----------
const col = (k: string) => COLS.find((c) => c.key === k)!;
const colSet = (k: string) => (p: SearchFilters) => { const c = col(k); if (c.mk) p.mk = c.mk.join(","); else p.xmk = c.xmk!.join(","); };
const WORDS: [RegExp, (p: SearchFilters) => void, string][] = [
  // подборки: «японские», «xitoy», «иномарки» -> набор марок
  [/^(inomark\w*|chet ?el\w*)$/, colSet("ino"), "иномарки"],
  [/^(yapon\w*|japan\w*)$/, colSet("jp"), "японские"],
  [/^(kitay\w*|kitais\w*|xitoy\w*|china|chinese)$/, colSet("cn"), "китайские"],
  [/^(korey\w*|koreya\w*|korea\w*)$/, colSet("kr"), "корейские"],
  [/^(nemets\w*|nemis\w*|german\w*)$/, colSet("de"), "немецкие"],
  [/^(amerikan\w*|american\w*|usa|ssha)$/, colSet("us"), "американские"],
  [/^(avtomat\w*|akpp|automatic|at|a\/t|avtomatik)$/, (p) => (p.tr = "automatic"), "автомат"],
  [/^(mexanik\w*|mehanik\w*|mekhanik\w*|mkpp|manual|mt|m\/t|ruchka)$/, (p) => (p.tr = "manual"), "механика"],
  [/^(metan\w*)$/, (p) => (p.f = "methane_petrol"), "метан"],
  [/^(gaz|propan\w*|gazli)$/, (p) => (p.f = "gas_petrol"), "газ"],
  [/^(benzin\w*)$/, (p) => (p.f = "petrol"), "бензин"],
  [/^(dizel\w*|diesel|solyarka|salarka|salyarka)$/, (p) => (p.f = "diesel"), "дизель"],
  [/^(elektr\w*|electr\w*|ev)$/, (p) => (p.f = "electric"), "электро"],
  [/^(gibrid\w*|hybrid\w*)$/, (p) => (p.f = "hybrid"), "гибрид"],
  [/^(deshev\w*|arzon\w*|vigodn\w*|nije|skidk\w*)$/, (p) => (p.low = true), "ниже рынка"],
  [/^(segodnya|bugun\w*|svej\w*|yangi|novie|novoe)$/, (p) => (p.age = "1"), "за сутки"],
  [/^(toza|tozza|kraskasiz|neokrash\w*|bezokras\w*|chistaya|chistiy)$/, (p) => (p.pz = true), "чистая краска"],
  [/^(kredit\w*)$/, (p) => (p.kr = true), "кредит"],
  [/^(rassrochk\w*|nasiya\w*|muddatli|boshiga|vznos)$/, (p) => (p.rs = true), "рассрочка"],
  [/^(obmen\w*|almash\w*|barter)$/, (p) => (p.ob = true), "обмен"],
  [/^(torg\w*|kelish\w*)$/, (p) => (p.tg = true), "торг"],
  [/^(4x4|4wd|awd|polniy|polnyy|polnoprivod\w*|4matic|xdrive|quattro)$/, (p) => (p.dr = true), "полный привод"],
  [/^(oq|oppoq|beliy|belaya|beloy|belogo|white)$/, (p) => (p.cl = "белый"), "белый"],
  [/^(qora|cherniy|chernaya|chernogo|black)$/, (p) => (p.cl = "чёрный"), "чёрный"],
  [/^(mokriy|mokrogo|asfalt)$/, (p) => (p.cl = "мокрый асфальт"), "мокрый асфальт"],
  [/^(kulrang|seriy|seraya|serogo|grey|gray)$/, (p) => (p.cl = "серый"), "серый"],
  [/^(kumush\w*|serebr\w*|silver)$/, (p) => (p.cl = "серебристый"), "серебристый"],
  [/^(qizil|krasniy|krasnaya|red)$/, (p) => (p.cl = "красный"), "красный"],
  [/^(kok|siniy|sinyaya|blue)$/, (p) => (p.cl = "синий"), "синий"],
];
const POS = /^(poz\w*|pozits\w*|pozis\w*|pozitsiya|pozitsiy\w*)$/;
const NOISE = /^(i|va|bez|kraska|kraskasi|okras\w*|tsvet\w*|rang\w*|bilan|s|na|v|v|ili|mashina|moshina|avto|avtomobil|kupit|prodaja|sotiladi|sotilad\w*|prodam|kerak|nado|xochu|ishu|ищу|god|goda|yil|yili|yilgi)$/;
const FROM = /^(ot|s|dan|posle|from|min|>)$/;
const TO = /^(do|gacha|deshevle|max|ne|dorozhe|<|под|pod)$/;
const KM = /^(km|kilometr\w*|probeg\w*|probeg|yurgan\w*|yurgani|probegom)$/;  // слово перед числом
const KM_UNIT = /^(km|kilometr\w*)$/;  // единица после числа
const USD = /^(\$|usd|dollar\w*|doll\w*|u\.?e\.?|ye|y\.e\.?)$/;
const SUM = /^(sum|som|so.m|swm)$/;
const MLN = /^(mln|million\w*|milyon\w*|mlrd)$/;
const THOUS = /^(k|tis\w*|tys\w*|ming|min|minga|tisyach\w*)$/;
const PRICE = /^(narx\w*|tsena|cena|price|za)$/;

type Tok = { i: number[]; raw: string; n: string; used: boolean };

const fmt = (n: number) => new Intl.NumberFormat("ru-RU").format(Math.round(n));

export function parseQuery(q: string, dict: Dict | null): Parsed {
  const filters: SearchFilters = {};
  const chips: Chip[] = [];
  const raw = q.trim().split(/\s+/).filter(Boolean);
  if (!raw.length) return { filters, chips, rest: [] };

  // токены: «100 000» склеиваем; «12k», «100km», «2018dan», «12000$» разрезаем на число и единицу
  const toks: Tok[] = [];
  raw.forEach((r, i) => {
    const n = /^\d+\s*[-–]\s*\d+/.test(r) ? r.match(/^\d+/)![0] : norm(r).replace(/(\d)[.,](\d{3})(?!\d)/g, "$1$2");
    const prev = toks[toks.length - 1];
    if (prev && /^\d{1,3}$/.test(prev.n) && /^\d{3}$/.test(n) && !prev.used) { prev.n += n; prev.i.push(i); prev.raw += " " + r; return; }
    const m = n.match(/^(\d+(?:[.,]\d+)?)([a-z$].*)$/);
    if (m && !/^\d+(st|x)$/.test(n)) {
      toks.push({ i: [i], raw: r, n: m[1], used: false }, { i: [i], raw: r, n: m[2], used: false });
    } else toks.push({ i: [i], raw: r, n, used: false });
  });
  const add = (label: string, ts: Tok[]) => { ts.forEach((t) => (t.used = true)); chips.push({ label, tokens: [...new Set(ts.flatMap((t) => t.i))] }); };

  // 1) марка/модель и регион: окна 3→1 токена, по каждому токену пробуем как есть и в другой раскладке
  const variants = (t: Tok): string[] => {
    const out = [t.n];
    if (/[а-яё]/i.test(t.raw)) out.push(norm(ruToEn(t.raw)));  // «сщифде» -> cobalt
    else if (/[a-z;,.'\[\]`]/i.test(t.raw) && !/^\d/.test(t.raw)) out.push(norm(enToRu(t.raw)));  // «rj,fkmn» -> кобальт
    return out.filter(Boolean);
  };
  const best = <T extends unknown[]>(table: [string, ...T][] | undefined, minLen = 1) => {
    let top: { s: number; at: number; len: number; row: [string, ...T] } | null = null;
    if (!table) return top;
    for (let len = 3; len >= minLen; len--) {
      for (let at = 0; at + len <= toks.length; at++) {
        const w = toks.slice(at, at + len);
        if (w.some((t) => t.used || /^\d+$/.test(t.n))) continue;
        // все сочетания вариантов слов окна (для 1–3 слов это не больше 8)
        let combos = [""];
        for (const t of w) combos = combos.flatMap((c) => variants(t).map((v) => (c ? c + " " : "") + v));
        // «нексия3» -> «neksiya 3»
        combos = combos.flatMap((c) => [c, c.replace(/^([a-z]{3,})(\d)$/, "$1 $2")]);
        for (const c of new Set(combos)) for (const row of table) {
          const s = score(c, row[0]);
          if (s && (!top || s > top.s || (s === top.s && len > top.len))) top = { s, at, len, row };
        }
      }
    }
    return top;
  };
  if (dict) {
    // топливо/коробка — раньше марок: «газ» — это топливо, а не марка ГАЗ (но «газель» — модель)
    for (const t of toks) if (!t.used) for (const [re, set, label] of WORDS) if (re.test(t.n)) { set(filters); add(label, [t]); break; }
    const md = best(dict.models);
    if (md && md.s >= 70) {
      filters.mk = md.row[1]; filters.md = md.row[2];
      const ts = toks.slice(md.at, md.at + md.len);
      // марка рядом с моделью («byd song plus», «тойота камри», «мерс w124») — часть того же чипа
      const mkAliases = dict.makes.filter((m) => m[1] === md.row[1]).map((m) => m[0]);
      for (const t of toks) if (!t.used && !ts.includes(t) && variants(t).some((v) => mkAliases.some((a) => score(v, a) >= 70))) ts.push(t);
      add(`${md.row[1]} ${md.row[2]}`, ts);
    }
    if (!filters.mk) {
      const mk = best(dict.makes);
      if (mk && mk.s >= 70) { filters.mk = mk.row[1]; add(mk.row[1], toks.slice(mk.at, mk.at + mk.len)); }
    }
    const rg = best(dict.regions);
    if (rg && rg.s >= 70) { filters.rg = rg.row[1]; add(rg.row[2] ?? rg.row[1], toks.slice(rg.at, rg.at + rg.len)); }
  } else {
    for (const t of toks) for (const [re, set, label] of WORDS) if (re.test(t.n)) { set(filters); add(label, [t]); break; }
  }

  // позиция: «4 позиция», «pozitsiya 3», «4poz»
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.used || !/^[1-5]$/.test(t.n)) continue;
    const nb = [toks[k + 1], toks[k - 1]].find((x) => x && !x.used && POS.test(x.n));
    if (nb) { filters.ps = t.n; add(`${t.n} позиция`, [t, nb]); }
  }
  for (const t of toks) if (!t.used && POS.test(t.n)) t.used = true;

  // 2) числа с контекстом: «от/до», единицы, ключевые слова
  const usd = dict?.usd ?? 12100;
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.used || !/^\d+(\.\d+)?$/.test(t.n.replace(",", "."))) continue;
    let v = Number(t.n.replace(",", "."));
    const before = toks[k - 1] && !toks[k - 1].used ? toks[k - 1] : toks[k - 2] && KM.test(toks[k - 1]?.n ?? "") && !toks[k - 2].used ? toks[k - 2] : null;
    const after = toks[k + 1] && !toks[k + 1].used ? toks[k + 1] : null;
    const after2 = toks[k + 2] && !toks[k + 2].used ? toks[k + 2] : null;
    const used: Tok[] = [t];
    // диапазон «2018-2020», «10-15k»
    let v2: number | null = null;
    const dash = t.raw.match(/^(\d+)\s*[-–]\s*(\d+)/);
    if (dash) { v = Number(dash[1]); v2 = Number(dash[2]); }
    else if (after && /^[-–]$/.test(after.raw) && after2 && /^\d+$/.test(after2.n)) { v2 = Number(after2.n); used.push(after, after2); }
    let mult = 1, unit: "km" | "usd" | "sum" | null = null;
    // единицы — после числа (и после второго числа диапазона): «12к $», «100 тыс км», «7-9 ming $»
    let j = used.length > 1 ? k + 3 : k + 1;
    for (; j < toks.length && j <= k + 4; j++) {
      const x = toks[j];
      if (x.used) break;
      if (THOUS.test(x.n)) { mult = 1000; used.push(x); }
      else if (MLN.test(x.n)) { mult = 1e6; unit = "sum"; used.push(x); }
      else if (KM_UNIT.test(x.n)) { unit = "km"; used.push(x); }
      else if (USD.test(x.n)) { unit = "usd"; used.push(x); }
      else if (SUM.test(x.n)) { unit = unit ?? "sum"; used.push(x); }
      else break;
    }
    // ключевое слово — до числа: «пробег до 100 тыс», «narxi 12000»
    for (const x of [toks[k - 1], toks[k - 2]]) {
      if (!x || x.used) continue;
      if (KM.test(x.n)) { unit = unit ?? "km"; used.push(x); break; }
      if (PRICE.test(x.n)) { unit = unit ?? "usd"; used.push(x); break; }
      if (!FROM.test(x.n) && !TO.test(x.n)) break;
    }
    if (/\$/.test(t.raw)) unit = "usd";
    const cmp = before && FROM.test(before.n) ? "from" : before && TO.test(before.n) ? "to"
      : after && /^(dan|danyuqori|dan\+)$/.test(after.n) ? "from" : after && /^gacha$/.test(after.n) ? "to" : null;
    if (before && cmp && (FROM.test(before.n) || TO.test(before.n))) used.push(before);
    if (after && cmp && /^(dan|gacha)$/.test(after.n)) used.push(after);
    v *= mult; if (v2 != null) v2 *= mult;

    const isYear = (x: number) => mult === 1 && x >= 1960 && x <= new Date().getFullYear() + 1;
    if (!unit && isYear(v) && (v2 == null || isYear(v2))) {
      if (v2 != null) { filters.yFrom = String(Math.min(v, v2)); filters.yTo = String(Math.max(v, v2)); add(`${filters.yFrom}–${filters.yTo} г.`, used); }
      else if (cmp === "from") { filters.yFrom = String(v); add(`от ${v} г.`, used); }
      else if (cmp === "to") { filters.yTo = String(v); add(`до ${v} г.`, used); }
      else { filters.yFrom = filters.yTo = String(v); add(`${v} г.`, used); }
      continue;
    }
    if (!unit) unit = v >= 60000 && v <= 1_500_000 ? "km" : v >= 300 && v < 60000 ? "usd" : v >= 1_500_000 ? "sum" : null;
    if (!unit) continue;
    if (unit === "km") {
      filters.kmTo = String(Math.max(v, v2 ?? 0)); add(`до ${fmt(Number(filters.kmTo))} км`, used);
      continue;
    }
    const toUsd = (x: number) => (unit === "sum" ? x / usd : x);
    const a = toUsd(v), b = v2 != null ? toUsd(v2) : null;
    if (b != null) { filters.pFrom = String(Math.round(Math.min(a, b))); filters.pTo = String(Math.round(Math.max(a, b))); add(`${fmt(+filters.pFrom)}–${fmt(+filters.pTo)} $`, used); }
    else if (cmp === "from") { filters.pFrom = String(Math.round(a)); add(`от ${fmt(a)} $`, used); }
    else if (cmp === "to") { filters.pTo = String(Math.round(a)); add(`до ${fmt(a)} $`, used); }
    else { filters.pFrom = String(Math.round(a * 0.9)); filters.pTo = String(Math.round(a * 1.1)); add(`≈ ${fmt(a)} $`, used); }
  }

  // 3) что осталось — мягкий текстовый поиск (поднимает совпадения, не отсекает)
  const rest = toks.filter((t) => !t.used && t.n.length >= 2 && !NOISE.test(t.n) && !FROM.test(t.n) && !TO.test(t.n)).map((t) => t.n);
  return { filters, chips, rest };
}

/** Убрать из строки слова, которые дали чип (крестик на чипе). */
export const dropTokens = (q: string, idx: number[]) => q.trim().split(/\s+/).filter((_, i) => !idx.includes(i)).join(" ");

/** Насколько машина совпадает с оставшимися словами (для сортировки). */
export const restScore = (hay: string, rest: string[]) => {
  if (!rest.length) return 0;
  const h = norm(hay);
  return rest.reduce((s, w) => s + (h.includes(w) ? 1 : 0), 0);
};

type Model = { mk: string; md: string; n: number };
/** Подсказки по последнему слову: только с начала слова и по всем известным написаниям («ко» -> Cobalt, «сон» -> Song Plus, но не Tucson).
 *  Сначала модели, названные так, потом модели марки; внутри по числу машин. Не та раскладка тоже понимается. */
export function suggest(word: string, models: Model[], dict: Dict | null, max = 6): Model[] {
  const keys = [...new Set([norm(word), norm(/[а-яё]/i.test(word) ? ruToEn(word) : enToRu(word))])].filter((k) => k.length >= 2);
  if (!keys.length) return [];
  const names = new Map<string, string[]>(), makes = new Map<string, string[]>();
  const put = (m: Map<string, string[]>, k: string, v: string) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
  dict?.models.forEach(([a, mk, md]) => put(names, `${mk}|${md}`, a));
  dict?.makes.forEach(([a, mk]) => put(makes, mk, a));
  const rank = (m: Model, k: string) => {
    // «мерседес s» среди написаний модели — это совпадение с маркой, а не с моделью
    const own = [norm(m.mk), ...(makes.get(m.mk) ?? [])];
    const md = [norm(m.md), ...(names.get(`${m.mk}|${m.md}`) ?? []).filter((a) => !own.some((x) => a.startsWith(x + " ")))];
    if (md.some((a) => a.startsWith(k))) return 0;
    if (norm(m.md).split(" ").some((w) => w.startsWith(k))) return 1;
    return own.some((a) => a.startsWith(k)) ? 2 : 9;
  };
  // раскладку пробуем, только если как набрано ничего не нашлось
  for (const k of keys) {
    const hit = models.map((m) => [rank(m, k), m] as const).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0] || b[1].n - a[1].n);
    if (hit.length) return hit.slice(0, max).map(([, m]) => m);
  }
  return [];
}
