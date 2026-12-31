// Машины с ценой: закупка → наценка → под ключ. Закупка наружу не уходит — только в admin-страницы.
import { type ICar, type Turnkey, canImport, turnkey } from "../../web/lib/import/types.ts";
import { sql } from "./db.ts";
import { type Markup, carPrice } from "./markup.ts";
import { load } from "./settings.ts";

export const PHOTO = "https://c1.xinstatic.com/o/";
type Row = ICar & { cost_cny: number; photos: string[]; hidden: boolean; pinned: boolean; price_usd: number | null; note: string | null; gone_at: Date | null; src_id: string; listed_at: number; mkt_med: number | null; mkt_n: number | null; first_seen: Date };
export type Car = Omit<Row, "p"> & { cost: number; p: number; k: Turnkey; diff: number | null; old: boolean };

export function price(r: Row, usdCny: number, m: Markup | null) {
  const cost = Number(r.cost_cny) / usdCny;
  return { cost: Math.round(cost), p: r.price_usd ?? carPrice(cost, { brand: r.mk, fuel: r.f }, m ?? { default: 0, rules: [] }) };
}
export async function cars(opts: { id?: number; live?: boolean } = {}): Promise<Car[]> {
  const { rates, usdCny, markup, ready } = await load();
  if (!ready) return [];
  const rows = await sql<Row[]>`select * from import_cars where true ${opts.id ? sql`and id = ${opts.id}` : sql``} ${opts.live ? sql`and gone_at is null and not hidden` : sql``}`;
  return rows.map((r) => {
    const c = { ...r, ...Object.fromEntries(Object.entries(r).filter(([, v]) => v === null).map(([k]) => [k, undefined])) } as Row;
    const { cost, p } = price(r, usdCny, markup), k = turnkey({ ...c, p }, rates);
    return { ...c, price_usd: r.price_usd, gone_at: r.gone_at, note: r.note, cost, p, k, diff: r.mkt_med ? k.total / r.mkt_med - 1 : null, old: !canImport(c, rates) };
  });
}

/** То, что видит сайт. Поля перечислены поимённо, чтобы закупка не утекла вместе с новой колонкой. */
export async function publicList(preview = false) {
  const { s, rates, markup, ready, fx } = await load();
  if (!(s.open || preview) || !markup || !ready) return null;
  const items: ICar[] = (await cars({ live: true })).filter((c) => !c.old && c.photos.length).map((c) => ({
    id: c.id, mk: c.mk, md: c.md, tr: c.tr, y: c.y, my: c.my, reg: c.reg, km: c.km, f: c.f, b: c.b, cc: c.cc, at: c.at, cl: c.cl, st: c.st, ct: c.ct,
    p: c.p, ph: c.photos[0], n: c.photos.length, d: Number(c.listed_at), top: c.pinned || undefined, mkt: c.mkt_med && c.mkt_n ? [c.mkt_med, c.mkt_n] : undefined,
  }));
  return { updated: fx?.at ?? new Date().toISOString(), rates, photos: PHOTO, tg: s.tg, phone: s.phone, items };
}
