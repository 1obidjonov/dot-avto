import { t } from "./i18n";
// Фильтры ленты: состояние, применение, счётчики по вариантам (фасеты), подписи активных фильтров.
import { type Car, TRANS, ageDays, fmt, isLow, isOwn, isRs, isStale, ODD } from "./data";
import type { marketIndex } from "./data";

export type F = {
  q: string; mk: string; xmk: string; md: string; yFrom: string; yTo: string; pFrom: string; pTo: string; kmTo: string;
  rg: string; f: string; tr: string; age: string; ps: string; cl: string;
  low: boolean; rs: boolean; pz: boolean; tg: boolean; ob: boolean; kr: boolean; dr: boolean; photo: boolean; vid: boolean; sort: string;
  b: string; pl: boolean;  // кузов и зарядка от розетки — у машин из Китая
};
export const EMPTY: F = {
  q: "", mk: "", xmk: "", md: "", yFrom: "", yTo: "", pFrom: "", pTo: "", kmTo: "", rg: "", f: "", tr: "", age: "", ps: "", cl: "",
  low: false, rs: false, pz: false, tg: false, ob: false, kr: false, dr: false, photo: false, vid: false, sort: "new", b: "", pl: false,
};
const BOOL = new Set(["low", "rs", "pz", "tg", "ob", "kr", "dr", "photo", "vid", "pl"]);
export type FKey = keyof F;
/** Марки в фильтре: mk — какие показать (через запятую), xmk — какие скрыть. */
export const brands = (s: string) => (s ? s.split(",").filter(Boolean) : []);

export const FUEL_GROUPS: [string, string][] = [["petrol", "Бензин"], ["gas", "Газ"], ["diesel", "Дизель"], ["hybrid", "Гибрид"], ["electric", "Электро"]];
export const AGES: [string, string][] = [["1", "Сутки"], ["3", "3 дня"], ["7", "Неделя"], ["30", "Месяц"]];
export const SORTS: [string, string][] = [
  ["new", "Сначала новые"], ["deal", "Выгоднее рынка"], ["cheap", "Сначала дешевле"], ["dear", "Сначала дороже"],
  ["year", "Год: новее"], ["km", "Пробег: меньше"],
];

export const toQuery = (f: F) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== EMPTY[k as FKey]) q.set(k, v === true ? "1" : String(v));
  return q.toString();
};
export const fromQuery = (s: string): F => {
  const q = new URLSearchParams(s);
  const out = { ...EMPTY } as Record<string, string | boolean>;
  for (const k of Object.keys(EMPTY)) if (q.has(k)) out[k] = BOOL.has(k) ? q.get(k) === "1" : q.get(k)!;
  return out as F;
};
export const activeCount = (f: F) =>
  (Object.keys(EMPTY) as FKey[]).filter((k) => k !== "q" && k !== "sort" && k !== "md" && f[k] !== EMPTY[k]).length;

const num = (s: string) => (s ? Number(String(s).replace(/\s/g, "")) : null);
const fuelOk = (c: Car, f: string) => (f === "gas" ? c.f === "gas_petrol" || c.f === "methane_petrol" : c.f === f);

/** Предикат по фильтрам; `skip` — какой фильтр не учитывать (для счётчиков его же вариантов). */
export function matcher(f: F, market: ReturnType<typeof marketIndex>, skip?: FKey | FKey[]) {
  const sk = new Set(Array.isArray(skip) ? skip : skip ? [skip] : []);
  const [y1, y2, p1, p2, km2] = [num(f.yFrom), num(f.yTo), num(f.pFrom), num(f.pTo), num(f.kmTo)];
  const on = (k: FKey) => !sk.has(k) && f[k] !== EMPTY[k];
  const inc = new Set(brands(f.mk)), exc = new Set(brands(f.xmk));
  return (c: Car) =>
    (!on("mk") || inc.has(c.mk)) && (!on("xmk") || !exc.has(c.mk)) && (!on("md") || c.md === f.md) &&
    (sk.has("yFrom") || !y1 || (c.y ?? 0) >= y1) && (sk.has("yTo") || !y2 || (c.y ?? 9999) <= y2) &&
    (sk.has("pFrom") || !p1 || (c.p ?? 0) >= p1) && (sk.has("pTo") || !p2 || (c.p != null && c.p <= p2)) &&
    (sk.has("kmTo") || !km2 || (c.km != null && c.km <= km2)) &&
    (!on("rg") || c.rg === f.rg) && (!on("f") || fuelOk(c, f.f)) && (!on("tr") || c.tr === f.tr) &&
    (!on("age") || ageDays(c.d) <= Number(f.age)) && (!on("ps") || String(c.ps ?? "") === f.ps) && (!on("cl") || c.cl === f.cl) &&
    // рассрочка — отдельно: по умолчанию скрыта (цена в ней — первый взнос), переключателем — только она
    (sk.has("rs") || (f.rs ? isRs(c) : !isRs(c))) &&
    (!on("low") || isLow(market(c)?.diff)) && (!on("pz") || !!c.pz) && (!on("tg") || !!c.tg) &&
    (!on("ob") || !!c.ob) && (!on("kr") || !!c.kr) && (!on("dr") || !!c.dr) && (!on("photo") || c.ph.length > 0) && (!on("vid") || !!c.rv) &&
    (!on("b") || c.b === f.b) && (!on("pl") || !!c.pl);
}

export function sorter(sort: string, market: ReturnType<typeof marketIndex>) {
  const by: Record<string, (a: Car, b: Car) => number> = {
    // поданные у нас — выше собранных (решение владельца), внутри каждой группы — по дате
    new: (a, b) => Number(!!a.sm) - Number(!!b.sm) || Number(isOwn(b.id)) - Number(isOwn(a.id)) || (b.d ?? "").localeCompare(a.d ?? ""),
    cheap: (a, b) => (a.p ?? 1e9) - (b.p ?? 1e9),
    dear: (a, b) => (b.p ?? 0) - (a.p ?? 0),
    year: (a, b) => (b.y ?? 0) - (a.y ?? 0) || (b.d ?? "").localeCompare(a.d ?? ""),
    km: (a, b) => (a.km ?? 1e9) - (b.km ?? 1e9),
    // выгодность с поправкой на свежесть: месячное объявление «дороже» на 10 п. п. — его, скорее всего, уже продали
    deal: (a, b) => Number((market(a)?.diff ?? 0) <= ODD) - Number((market(b)?.diff ?? 0) <= ODD) || (market(a)?.diff ?? 1) + Math.min(ageDays(a.d), 90) / 300 - (market(b)?.diff ?? 1) - Math.min(ageDays(b.d), 90) / 300,
  };
  const f = by[sort];
  // при любой другой сортировке давние и отмеченные «уже продана» идут после живых: иначе первыми стоят машины, которых нет
  return !f || sort === "new" ? by.new : (a: Car, b: Car) => Number(isStale(a)) - Number(isStale(b)) || f(a, b);
}

/** Подписи активных фильтров с ключами, которые сбрасывает крестик. */
export function activeLabels(f: F, col?: string): { label: string; keys: FKey[] }[] {
  const out: { label: string; keys: FKey[] }[] = [];
  const inc = brands(f.mk), exc = brands(f.xmk);
  const few = (xs: string[]) => (xs.length <= 2 ? xs.join(", ") : t("{a} и ещё {n}", { a: xs.slice(0, 2).join(", "), n: xs.length - 2 }));
  if (col) out.push({ label: t(col), keys: ["mk", "xmk", "md"] });
  else {
    if (inc.length) out.push({ label: inc.length === 1 && f.md ? `${inc[0]} ${f.md}` : few(inc), keys: ["mk", "md"] });
    if (exc.length && !inc.length) out.push({ label: t("без {a}", { a: few(exc) }), keys: ["xmk"] });
  }
  const range = (a: string, b: string, u: string) => (a && b ? (a === b ? `${a}${u}` : `${fmt(+a)}–${fmt(+b)}${u}`) : a ? t("от {v}", { v: `${fmt(+a)}${u}` }) : t("до {v}", { v: `${fmt(+b)}${u}` }));
  if (f.yFrom || f.yTo) out.push({ label: range(f.yFrom, f.yTo, t(" г.")).replace(/(\d)\s(\d{3})/g, "$1$2"), keys: ["yFrom", "yTo"] });
  if (f.pFrom || f.pTo) out.push({ label: range(f.pFrom, f.pTo, " $"), keys: ["pFrom", "pTo"] });
  if (f.kmTo) out.push({ label: t("до {v}", { v: `${fmt(+f.kmTo)} ${t("км")}` }), keys: ["kmTo"] });
  if (f.tr) out.push({ label: TRANS[f.tr] ?? f.tr, keys: ["tr"] });
  if (f.f) out.push({ label: t(FUEL_GROUPS.find(([k]) => k === f.f)?.[1] ?? f.f).toLowerCase(), keys: ["f"] });
  if (f.b) out.push({ label: t(f.b), keys: ["b"] });
  if (f.rg) out.push({ label: t(f.rg), keys: ["rg"] });
  if (f.ps) out.push({ label: t("{n} позиция", { n: f.ps }), keys: ["ps"] });
  if (f.cl) out.push({ label: t(f.cl), keys: ["cl"] });
  if (f.age) out.push({ label: t("за {p}", { p: t(AGES.find(([k]) => k === f.age)?.[1] ?? f.age).toLowerCase() }), keys: ["age"] });
  const flags: [FKey, string][] = [["vid", "с видео"], ["rs", "первый взнос или кредит"], ["low", "ниже рынка"], ["pz", "чистая краска"], ["tg", "торг"], ["ob", "обмен"], ["kr", "кредит"], ["dr", "полный привод"], ["photo", "с фото"], ["pl", "зарядка от розетки"]];
  for (const [k, l] of flags) if (f[k]) out.push({ label: t(l), keys: [k] });
  return out;
}

/** Сохранённый поиск по машинам из Китая помечен в самой строке запроса. */
export const IMP_Q = "imp=1";
export const isImpQ = (q: string) => new URLSearchParams(q).get("imp") === "1";

/** Имя сохранённого поиска: «Chevrolet Cobalt · 2020 г. · до 12 000 $». */
export const describe = (f: F, col?: string) => {
  const parts = activeLabels(f, col).map((a) => a.label);
  return parts.length ? parts.slice(0, 4).join(" · ") : f.q || t("Все машины");
};
