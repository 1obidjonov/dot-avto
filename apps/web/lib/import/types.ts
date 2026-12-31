// Раздел «Из Китая»: машина под заказ и цена под ключ.
import { type AgeGroup, type CustomsResult, type Engine, ageGroupOf, calcCustoms, engineOf, isImportable } from "./customs.ts";
import { isCargo } from "./names.ts";

export type Body = "suv" | "sedan" | "minivan" | "hatch" | "wagon";
/** Машина в ответе админки /pub/import/list/. p — цена машины вместе с наценкой, $; закупки и поставщика в файле нет. */
export type ICar = {
  id: number; mk: string; md: string; tr?: string; y: number; km: number;
  f: Engine; b?: Body; cc?: number; at?: "auto" | "manual"; cl?: string; st?: number;
  reg?: string; my?: number;  // первая регистрация; модельный год — только если он раньше года регистрации
  ct?: string; p: number; ph?: string; n: number; d: number;
  top?: boolean;  // закреплена наверху
  mkt?: [median: number, count: number];  // сколько просят за такую же в Узбекистане (считается при сборке)
};
export type Rates = { usdUzs: number; brvUzs: number; delivery: number; days: [number, number]; erevAsEv?: boolean; utilFree?: number; maxAge?: number };
export type IData = { updated: string; rates: Rates; photos: string; tg?: string; phone?: string; items: ICar[] };

export type Turnkey = CustomsResult & { car: number; delivery: number; age: AgeGroup; cc: number; guessed: boolean };

/** Возраст для таможни считается на день прибытия, а не на сегодня. */
export const arrival = (r: Rates, now = new Date()) => new Date(now.getTime() + r.days[1] * 864e5);

/** Машина стара настолько, насколько раньше из двух: модельный год или первая регистрация. y у поставщика — год регистрации. */
const born = (c: Pick<ICar, "y" | "reg" | "my">) => c.my ?? (c.reg ? null : c.y);

export type Ban = "age" | "euro" | "cargo";
/** Почему машину не предлагаем: старше предела на день прибытия (только с двигателем внутреннего сгорания), ниже Евро-4, не легковая. null — всё в порядке. */
export function banOf(c: Pick<ICar, "f" | "y" | "reg" | "my"> & { mk?: string; md?: string; tr?: string | null }, r: Rates, now = new Date()): Ban | null {
  if (c.mk && c.md && isCargo(c.mk, c.md, c.tr)) return "cargo";
  if (!isImportable({ powertrain: c.f, year: born(c), specs: c.reg ? { firstRegistration: c.reg } : {} }, arrival(r, now), r.erevAsEv, r.maxAge)) return "age";
  return c.f !== "ev" && (c.my ?? c.y) < 2012 ? "euro" : null;  // в Китае Евро-4 обязателен для новых бензиновых с 2011 года
}
export const canImport = (c: Parameters<typeof banOf>[0], r: Rates, now = new Date()) => !banOf(c, r, now);

/** Цена под ключ: машина + доставка + таможня, каждая строка округлена до доллара, итог — ровно их сумма. */
export function turnkey(c: Pick<ICar, "f" | "y" | "reg" | "my" | "cc" | "p">, r: Rates, now = new Date()): Turnkey {
  const engine = engineOf(c.f);
  const guessed = engine !== "ev" && !c.cc;
  const cc = engine === "ev" ? 0 : c.cc || 2000;
  const g = ageGroupOf(born(c), c.reg, arrival(r, now), r.maxAge);
  const age = g === "tooOld" ? "3to7" : g;
  const x = calcCustoms({ priceUsd: c.p, deliveryUsd: r.delivery, engine, engineCc: cc, age }, r);
  const [duty, vat, util, clearanceFee] = [x.duty, x.vat, x.util, x.clearanceFee].map(Math.round);
  const payments = duty + vat + util + clearanceFee;
  return { ...x, duty, vat, util, clearanceFee, payments, total: c.p + r.delivery + payments, car: c.p, delivery: r.delivery, age, cc, guessed };
}
