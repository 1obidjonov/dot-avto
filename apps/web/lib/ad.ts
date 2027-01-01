// Объявление, которое человек подаёт сам: поля, варианты и проверка. Одни и те же правила у формы (app/sell) и у сервера (apps/admin/lib/ads.ts).

export type Fuel = "petrol" | "gas_petrol" | "methane_petrol" | "hybrid" | "electric" | "diesel";
/** ph — id загруженных фото, первое — главное. */
export type AdIn = {
  mk: string; md: string; y: number | null; km: number | null; price: number | null; cur: "usd" | "uzs";
  f: Fuel | ""; tr: "automatic" | "manual" | ""; e: number | null; paint: string; cl: string; pos: number | null;
  awd: boolean; torg: boolean; obmen: boolean; kredit: boolean;
  rg: string; ct: string; tx: string; name: string; phone: string; tg: string; ph: string[];
};
export type AdStatus = "review" | "live" | "rejected" | "hidden" | "sold";
/** Объявление глазами владельца. until — до какого дня видно на сайте. */
export type MyAd = AdIn & { id: number; status: AdStatus; reason: string | null; created: string; d: string | null; until: string | null };

/** Номера своих объявлений начинаются отсюда: с машинами из каналов не совпадут. */
export const OWN_FROM = 1_000_000_000;
export const isOwn = (id: number) => id >= OWN_FROM;

export const MAX_PHOTOS = 12, MAX_ADS = 10, LIVE_DAYS = 30, RENEW_DAYS = 7, MAX_TEXT = 2000;
export const FUELS: [Fuel, string][] = [["petrol", "Бензин"], ["gas_petrol", "Пропан"], ["methane_petrol", "Метан"], ["hybrid", "Гибрид"], ["electric", "Электро"], ["diesel", "Дизель"]];
export const TRANSM: [AdIn["tr"], string][] = [["automatic", "Автомат"], ["manual", "Механика"]];
/** Значения — те же слова, что сборщик достаёт из чужих объявлений: фильтры работают одинаково. */
export const PAINT: [string, string][] = [["чистая", "Не крашена"], ["крашено 1 эл.", "1 деталь"], ["крашено 2 эл.", "2 детали"], ["крашено 3 эл.", "3 детали"], ["крашеная", "Больше трёх"]];
export const COLORS = ["белый", "чёрный", "мокрый асфальт", "серый", "серебристый", "синий", "красный", "зелёный", "бежевый", "коричневый", "молочный"];
export const REGIONS = ["Ташкент", "Ташкентская обл.", "Андижан", "Бухара", "Джизак", "Каракалпакстан", "Кашкадарья", "Навои", "Наманган", "Самарканд", "Сурхандарья", "Сырдарья", "Фергана", "Хорезм"];
/** Позиции комплектации бывают только у машин UzAuto и их предшественников. */
export const hasPos = (mk: string) => ["Chevrolet", "Daewoo", "Ravon"].includes(mk);
export const REASONS = ["Нужны фото самой машины", "На фото другая машина", "Цена похожа на ошибку", "Не дозвонились по номеру", "Такое объявление у вас уже есть", "Это не продажа машины"];

export const EMPTY_AD: AdIn = { mk: "", md: "", y: null, km: null, price: null, cur: "usd", f: "", tr: "", e: null, paint: "", cl: "", pos: null, awd: false, torg: false, obmen: false, kredit: false, rg: "", ct: "", tx: "", name: "", phone: "", tg: "", ph: [] };

export type AdKey = "car" | "y" | "km" | "ph" | "price" | "f" | "tr" | "e" | "rg" | "name" | "phone" | "tg";
/** Что ещё не так, по порядку формы. Пусто — можно публиковать. */
export function check(a: AdIn, now = new Date()): [AdKey, string][] {
  const out: [AdKey, string][] = [], no = (k: AdKey, s: string) => { out.push([k, s]); }, int = (v: unknown) => typeof v === "number" && Number.isInteger(v);
  if (!a.mk || !a.md) no("car", "Выберите марку и модель");
  if (a.y == null) no("y", "Укажите год"); else if (!int(a.y) || a.y < 1950 || a.y > now.getFullYear() + 1) no("y", `Год: от 1950 до ${now.getFullYear() + 1}`);
  if (a.km == null) no("km", "Укажите пробег"); else if (!int(a.km) || a.km < 0 || a.km > 2_000_000) no("km", "Проверьте пробег");
  if (!a.ph.length) no("ph", "Добавьте хотя бы одно фото"); else if (a.ph.length > MAX_PHOTOS) no("ph", "Слишком много фото");
  const [lo, hi] = a.cur === "uzs" ? [3_000_000, 12_000_000_000] : [300, 1_000_000];
  if (a.price == null) no("price", "Укажите цену"); else if (!int(a.price) || a.price < lo || a.price > hi) no("price", a.cur === "uzs" && a.price < lo ? "Слишком мало для цены в сумах" : a.cur === "usd" && a.price > hi ? "Слишком много для цены в долларах" : "Проверьте цену");
  if (!FUELS.some(([k]) => k === a.f)) no("f", "Выберите топливо");
  if (!TRANSM.some(([k]) => k === a.tr)) no("tr", "Выберите коробку");
  if (a.e != null && !(a.e >= 0.3 && a.e <= 9.9)) no("e", "Объём в литрах, например 1,5");
  if (!REGIONS.includes(a.rg)) no("rg", "Выберите область");
  if (a.name.trim().length < 2) no("name", "Напишите имя");
  if (!/^\+998\d{9}$/.test(a.phone)) no("phone", "Номер целиком: +998 и ещё 9 цифр");
  if (a.tg && !/^[A-Za-z]\w{3,31}$/.test(a.tg)) no("tg", "Только имя в Telegram, например avto_uz");
  return out;
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f\u200b-\u200f\u202a-\u202e]/g, " ").trim().slice(0, n) : "");
const line = (v: unknown, n: number) => str(v, n).replace(/\s+/g, " ");
/** Что угодно из сети -> объявление только с известными полями и вариантами. */
export function tidy(b: Record<string, unknown>): AdIn {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null), one = <T extends string>(v: unknown, xs: readonly T[]) => (xs.includes(v as T) ? (v as T) : ("" as const));
  const mk = line(b.mk, 40), f = one(b.f, FUELS.map(([k]) => k)), pos = num(b.pos);
  return {
    mk, md: line(b.md, 40), y: num(b.y), km: num(b.km), price: num(b.price), cur: b.cur === "uzs" ? "uzs" : "usd", f, tr: one(b.tr, ["automatic", "manual"] as const),
    e: f === "electric" || num(b.e) == null ? null : Math.round(num(b.e)! * 10) / 10,
    paint: one(b.paint, PAINT.map(([k]) => k)), cl: one(b.cl, COLORS), pos: hasPos(mk) && pos != null && [1, 2, 3, 4].includes(pos) ? pos : null,
    awd: b.awd === true, torg: b.torg === true, obmen: b.obmen === true, kredit: b.kredit === true,
    rg: one(b.rg, REGIONS), ct: line(b.ct, 40), tx: str(b.tx, MAX_TEXT).replace(/\n{3,}/g, "\n\n"), name: line(b.name, 40), phone: str(b.phone, 20).replace(/[^\d+]/g, ""), tg: line(b.tg, 64).replace(/^(https?:\/\/)?(t\.me\/)?@?/, ""),
    ph: Array.isArray(b.ph) ? [...new Set(b.ph.filter((x): x is string => typeof x === "string" && /^[\w-]{16,40}$/.test(x)))].slice(0, MAX_PHOTOS + 1) : [],
  };
}

/** Правка, после которой объявление проверяем заново: другая машина, новые фото, другие слова. Цена, пробег и телефон меняются сразу. */
export const recheck = (was: AdIn, now: AdIn) => (["mk", "md", "y", "ct", "tx", "name", "tg"] as const).some((k) => was[k] !== now[k]) || now.ph.some((x) => !was.ph.includes(x));
