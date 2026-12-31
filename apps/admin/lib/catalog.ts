// Машины с ценой: закупка → наценка → под ключ. Закупка наружу не уходит — только в admin-страницы.
import { bodyOf, tidyName } from "../../web/lib/import/names.ts";
import { type Ban, type ICar, type Turnkey, banOf, turnkey } from "../../web/lib/import/types.ts";
import { sql } from "./db.ts";
import { type Markup, carPrice } from "./markup.ts";
import { load } from "./settings.ts";

export const PHOTO = "https://c1.xinstatic.com/o/";
type Row = ICar & { cost_cny: number; photos: string[]; hidden: boolean; pinned: boolean; price_usd: number | null; note: string | null; gone_at: Date | null; src_id: string; listed_at: number; mkt_med: number | null; mkt_n: number | null; first_seen: Date };
export type Car = Omit<Row, "p"> & { cost: number; p: number; k: Turnkey; diff: number | null; ban: Ban | null; auto: number };

export function price(r: Row, usdCny: number, m: Markup | null) {
  const cost = Number(r.cost_cny) / usdCny;
  const auto = carPrice(cost, { brand: r.mk, fuel: r.f }, m ?? { default: 0, rules: [] });
  return { cost: Math.round(cost), auto, p: r.price_usd ?? auto };
}
export async function cars(opts: { id?: number; live?: boolean } = {}): Promise<Car[]> {
  const { rates, usdCny, markup, ready } = await load();
  if (!ready) return [];
  const rows = await sql<Row[]>`select * from import_cars where true ${opts.id ? sql`and id = ${opts.id}` : sql``} ${opts.live ? sql`and gone_at is null and not hidden` : sql``}`;
  return rows.map((r0) => {
    // названия и кузов приводим в порядок и здесь: словарь мог измениться после последней загрузки
    const nm = tidyName(r0.mk, r0.md), r = { ...r0, ...nm, b: (bodyOf(nm.mk, nm.md, r0.b) ?? null) as Row["b"] };
    const c = { ...r, ...Object.fromEntries(Object.entries(r).filter(([, v]) => v === null).map(([k]) => [k, undefined])) } as Row;
    const { cost, p, auto } = price(r, usdCny, markup), k = turnkey({ ...c, p }, rates);
    return { ...c, price_usd: r.price_usd, gone_at: r.gone_at, note: r.note, cost, p, auto, k, diff: cmp(k.total, r.mkt_med, r.mkt_n), ban: banOf(c, rates) };
  });
}

/** К рынку Узбекистана сравниваем так же, как сайт: от 8 объявлений; вдвое дешевле — скорее всего, другая машина под тем же именем. */
export const cmp = (total: number, med: number | null, count: number | null) => { const d = med && (count ?? 0) >= 8 ? total / med - 1 : null; return d != null && d > -0.45 ? d : null; };
/** На витрине: есть у поставщика, не скрыта, ввозить можно, есть фото. */
export const onSale = (c: Car) => !c.gone_at && !c.hidden && !c.ban && c.photos.length > 0;

/** То, что видит сайт. Поля перечислены поимённо, чтобы закупка не утекла вместе с новой колонкой. */
export async function publicList(preview = false) {
  const { s, rates, markup, ready, fx } = await load();
  if (!(s.open || preview) || !markup || !ready) return null;
  const items: ICar[] = (await cars({ live: true })).filter(onSale).map((c) => ({
    id: c.id, mk: c.mk, md: c.md, tr: c.tr, y: c.y, my: c.my, reg: c.reg, km: c.km, f: c.f, b: c.b, cc: c.cc, at: c.at, cl: c.cl, st: c.st, ct: c.ct,
    p: c.p, ph: c.photos[0], n: c.photos.length, d: Number(c.listed_at), top: c.pinned || undefined, mkt: c.mkt_med && c.mkt_n ? [c.mkt_med, c.mkt_n] : undefined,
  }));
  return { updated: fx?.at ?? new Date().toISOString(), rates, photos: PHOTO, tg: s.tg, phone: s.phone, items };
}
