import { getLang, t, translated, tv } from "./i18n";
// Данные витрины и общие форматтеры.

/** Подробности из текста объявления (только в full.json — страница машины). */
export type Details = {
  cl?: string; pos?: string; posn?: number; paint?: string; gas?: string; drive?: string; body?: string;
  opts?: string[]; rs?: 1 | 2; pay?: [number, number, "s" | "$"]; torg?: 1; obmen?: 1; kredit?: 1; gen?: 1; owners?: number; cond?: string; note?: string;
};

export type Car = {
  id: number; src: string; url?: string; t: string; mk: string; md: string;
  y: number | null; km: number | null; p: number | null; pn?: string | null;
  f: string | null; tr: string | null; e: number | null; pt?: string | null;
  rg: string | null; ct: string | null; ph: string[]; pc?: number; d: string | null; tx?: string; n: number;
  fd?: string | null;  // первое появление машины в любом канале
  also?: { src: string; url: string; p: number | null; d: string | null }[];  // та же машина в других каналах
  x?: Details;
  // короткие поля ленты для фильтров
  cl?: string; ps?: number; pz?: 1; /** крашена */ pk?: 1; /** сколько машин продают с этого номера */ sl?: number; /** висит на площадке слишком долго, цена устарела: в конец каталога и вон из цен рынка */ old?: 1; /** забыто: висит в разы дольше, чем модель обычно продаётся */ dead?: 1; gs?: string; rs?: 1 | 2; tg?: 1; ob?: 1; kr?: 1; dr?: string;
  // круглое видео: в ленте — секунды, на странице машины — посты с видео, расшифровка и что взято на слух
  rv?: number; rvs?: [post: string, sec: number][]; say?: string; hd?: ("y" | "km" | "p" | "f" | "tr")[];
  sm?: 1;  // покупатели отметили «уже продана»
  // машины из Китая (id отрицательный, чтобы не совпасть с местными; цена — под ключ)
  b?: string; pl?: 1; top?: boolean; m?: Market;
  // паспорт машины (workers/dotavto/history.py), время — в минутах: на сколько подешевела за последний месяц, ступеньки цены,
  // прежняя продажа и другой пробег из её же объявлений
  so?: number[]; dn?: number; hs?: [at: number, p: number][]; bf?: [at: number, p: number | null, km: number | null]; kw?: [at: number, km: number];
};
import { isOwn } from "./ad";
export { isOwn };
export { isExt } from "./ext";
/** Страница машины: у машин из Китая — своя. */
export const isImp = (id: number) => id < 0;
export const carHref = (id: number) => (isImp(id) ? `/import/car/?id=${-id}` : `/car/?id=${id}`);
/** Источник — сайт объявлений («a-bozor.uz»), а не Telegram-канал. */
export const isSite = (src: string) => src.includes(".");
export type Data = { updated: string; sold7?: number; /** «марка|модель» -> за сколько дней обычно уходит, по скольким проданным */ sell?: Record<string, [days: number, n: number]>; items: Car[] };

// узбекских названий месяцев в браузерах нет: выходит «M01 30»
const UZ_M = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
/** «5 декабря», «5-dekabr»; прошлый год пишем, только если прошло больше полугода. */
export const dayOf = (x: Date) => {
  const far = Math.abs(Date.now() - x.getTime()) > 180 * 864e5;
  return getLang() === "uz" ? `${far ? `${x.getFullYear()}-yil ` : ""}${x.getDate()}-${UZ_M[x.getMonth()]}` : x.toLocaleDateString("ru-RU", { day: "numeric", month: "long", ...(far ? { year: "numeric" } : {}) }).replace(" г.", "");
};
/** Похоже на частника: с номера продают одну-две машины или человек подал объявление у нас. */
export const isPrivate = (c: Car) => isOwn(c.id) || !!c.sl && c.sl <= 2;
/** Обычный пробег такой же машины этого года; мало машин — не судим. */
export const kmUsual = (c: Car, items: Car[]) => {
  const a = items.filter((y) => y.id !== c.id && y.mk === c.mk && y.md === c.md && y.y === c.y && y.km).map((y) => y.km!).sort((x, y) => x - y);
  return c.y && c.md !== OTHER_MODEL && a.length >= 8 ? a[a.length >> 1] : null;
};

/** «1 канал», «3 канала», «5 каналов». */
export const plural = (n: number, one: string, few: string, many: string) =>
  getLang() === "uz" ? t(one) : n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

export const FUEL: Record<string, string> = translated({
  petrol: "бензин", gas_petrol: "бензин + газ", methane_petrol: "бензин + метан",
  diesel: "дизель", hybrid: "гибрид", electric: "электро",
});
export const TRANS: Record<string, string> = translated({ automatic: "автомат", manual: "механика" });

const nf = new Intl.NumberFormat("ru-RU");
export const fmt = (n: number) => nf.format(Math.round(n));
export const fmtKm = (km: number | null) => (km == null ? null : km === 0 ? t("без пробега") : `${fmt(km)} ${t("км")}`);

/** Сумма в сумах коротко: «128,5 млн сум», «1,2 млрд сум». */
export function fmtUzs(usd: number, rate: number) {
  const s = usd * rate;
  if (s >= 1e9) return `${(s / 1e9).toFixed(s >= 1e10 ? 0 : 1).replace(".", ",")} ${t("млрд сум")}`;
  return `${(s / 1e6).toFixed(s >= 1e8 ? 0 : 1).replace(".", ",").replace(",0", "")} ${t("млн сум")}`;
}

/** Топливо с уточнением газа: «бензин + пропан». */
export const fuelLabel = (f: string | null, gas?: string) =>
  !f ? null : gas && (f === "gas_petrol" || f === "methane_petrol") ? `${t("бензин")} + ${t(gas)}` : FUEL[f] ?? null;

/** Возраст объявления в днях. */
export const ageDays = (iso: string | null | undefined) => (iso ? (Date.now() - new Date(iso).getTime()) / 864e5 : 999);

export function ago(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return t("{n} мин назад", { n: Math.max(1, m) });
  const h = Math.round(m / 60);
  if (h < 24) return t("{n} ч назад", { n: h });
  const d = Math.round(h / 24);
  return d === 1 ? t("вчера") : t("{n} {u} назад", { n: d, u: plural(d, "день", "дня", "дней") });
}

export const OTHER_MODEL = "другая модель";
/** «Chevrolet Cobalt» — без года (год показываем отдельно). Для «другой модели» — только марка. */
export const carName = (c: Pick<Car, "mk" | "md" | "t">) => (c.mk ? (c.md && c.md !== OTHER_MODEL ? (c.md.startsWith("Range Rover") || c.md.startsWith(c.mk) ? c.md : `${c.mk} ${c.md}`) : c.mk) : c.t);
/** Регион или город объявления на языке интерфейса. */
export const place = (c: Pick<Car, "ct" | "rg">, fallback = "") => tv(c.ct ?? c.rg ?? (fallback || null)) ?? "";

/** Продаётся в рассрочку: указанная цена — первый взнос, а не стоимость машины. */
/** Цена не вся: 1 — назван первый взнос, 2 — к цене добавится остаток чужого кредита. */
export const rsKind = (c: Pick<Car, "rs" | "x">) => c.rs ?? c.x?.rs;
export const isRs = (c: Pick<Car, "rs" | "x">) => !!(c.rs || c.x?.rs);

export type Market = { median: number; diff: number; count: number; prices: number[] } | null;

/** Обычная цена: середина списка без явных ошибок — цен в 2,5 раза ниже или выше. Один расчёт на весь сайт, чтобы числа везде сходились. */
export function usual(sorted: number[]) {
  const mid = sorted[Math.floor(sorted.length / 2)], prices = sorted.filter((p) => p > mid / 2.5 && p < mid * 2.5);
  return { median: prices[Math.floor(prices.length / 2)], prices };
}

/** Идёт ли машина в цены рынка: не первый взнос и не давно забытое объявление площадки. Любой расчёт цен — только по таким. */
export const counts = (c: Car) => !!c.p && !c.old && !isRs(c);
/** Рынок: обычная цена той же модели ±1 год (вместе с самой машиной). Нужно минимум 8 машин; «другая модель» не сравнивается. */
export function marketIndex(items: Car[]) {
  const by = new Map<string, number[]>();
  for (const c of items) if (c.p && c.y && c.md !== OTHER_MODEL && counts(c)) {
    const k = `${c.mk}|${c.md}|${c.y}`;
    (by.get(k) ?? by.set(k, []).get(k)!).push(c.p);
  }
  const cache = new Map<string, ReturnType<typeof usual>>(), kept = new WeakMap<Car, { m: Market }>();
  const of = (c: Car): Market => {
    if (!c.p || !c.y || c.md === OTHER_MODEL || isRs(c)) return null;
    const key = `${c.mk}|${c.md}|${c.y}`;
    let u = cache.get(key);
    if (!u) {
      u = usual([-1, 0, 1].flatMap((dy) => by.get(`${c.mk}|${c.md}|${c.y! + dy}`) ?? []).sort((a, b) => a - b));
      cache.set(key, u);
    }
    const { median: med, prices } = u;
    if (prices.length < 8) return null;
    return { median: med, diff: (c.p - med) / med, count: prices.length, prices };
  };
  return (c: Car): Market => { let x = kept.get(c); if (!x) kept.set(c, x = { m: of(c) }); return x.m; };
}

export const LOW = -0.1;  // «ниже рынка» — на 10% и больше
export const ODD = -0.4;  // ещё дешевле — почти всегда опечатка, первый взнос или обман: выгодой не считаем, а предупреждаем
export const isLow = (diff: number | undefined) => diff != null && diff <= LOW && diff > ODD;
/** Объявлению больше полутора месяцев или о машине сказали «уже продана»: скорее всего, её нет. Такие стоят ниже остальных. */
export const STALE = 45;
export const isStale = (c: Pick<Car, "d" | "sm" | "old">) => !!c.sm || !!c.old || ageDays(c.d) > STALE;
/** Одна оценка цены на весь сайт: на карточке, у цены и в блоке рынка процент и слова одинаковые. */
export function verdict(diff: number): { kind: "low" | "mid" | "odd" | ""; text: string; big: string; n: number } {
  const n = Math.abs(Math.round(diff * 100));
  if (diff <= ODD) return { kind: "odd", text: "слишком дёшево", big: "Ниже рынка на", n };
  if (diff <= LOW) return { kind: "low", text: "ниже рынка на {n}%", big: "Ниже рынка на", n };
  if (diff > 0 && n >= 10) return { kind: "", text: "выше рынка на {n}%", big: "Выше рынка на", n };
  return { kind: "mid", text: "в рынке", big: "Цена в рынке", n };
}

/** Цена не вся: сколько осталось и сколько выйдет всего. n — месяцев (0 — остаток одной суммой), m — сумма, cur — сумы или доллары. */
export function owed(c: Pick<Car, "p" | "x">, rate: number) {
  const [n, m, cur] = c.x?.pay ?? [0, 0, "s"], usd = cur === "s" ? (rate ? m / rate : 0) : m;
  return { n, m, cur, all: c.p && usd ? Math.round((c.p + (n || 1) * usd) / 100) * 100 : 0 };
}
