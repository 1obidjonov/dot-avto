// Объявления, поданные прямо у нас: приходят с сервера и подмешиваются в общую ленту.
import { API } from "./account";
import type { AdIn } from "./ad";
import type { Car, Details } from "./data";

type Pub = { id: number; mk: string; md: string; y: number; km: number; price: number; cur: "usd" | "uzs"; f: string; tr: string; e: number | null; rg: string; ct: string | null; d: string | null; fd: string | null; x: Details; ph: string[]; pc: number; tx?: string };
export const shotUrl = (id: string, small = false) => `${API}/pub/ph/${id}/${small ? "s/" : ""}`;
export const usdOf = (price: number, cur: "usd" | "uzs", rate: number) => (cur === "usd" ? price : rate ? Math.round(price / rate / 10) * 10 : null);
/** Короткие поля ленты из подробностей: по ним работают фильтры и ярлыки. */
const brief = (x: Details) => ({ cl: x.cl, ps: x.posn, pz: x.paint === "чистая" ? (1 as const) : undefined, gs: x.gas, tg: x.torg, ob: x.obmen, kr: x.kredit, dr: x.drive });

export function toCar(p: Pub, rate: number, full: boolean): Car {
  return { id: p.id, src: "dot.avto", t: `${p.mk} ${p.md} ${p.y}`, mk: p.mk, md: p.md, y: p.y, km: p.km, p: usdOf(p.price, p.cur, rate), f: p.f, tr: p.tr, e: p.e, rg: p.rg, ct: p.ct,
    ph: p.ph.map((id) => shotUrl(id, !full)), pc: p.pc, d: p.d, fd: p.fd, n: 1, x: p.x, tx: p.tx, ...brief(p.x) };
}
/** Машина для предпросмотра, пока человек заполняет форму. */
export const draftCar = (a: AdIn, ph: string[], rate: number): Car => ({
  id: 1, src: "dot.avto", t: "", mk: a.mk, md: a.md, y: a.y, km: a.km, p: a.price ? usdOf(a.price, a.cur, rate) : null, f: a.f || null, tr: a.tr || null, e: a.e, rg: a.rg || null, ct: a.ct || null, ph, pc: ph.length, d: new Date().toISOString(), n: 1,
  gs: a.f === "gas_petrol" ? "пропан" : a.f === "methane_petrol" ? "метан" : undefined });

const get = async <T,>(path: string): Promise<T | null> => { if (!API) return null; try { const r = await fetch(API + path, { signal: AbortSignal.timeout(9000) }); return r.ok ? await r.json() : null; } catch { return null; } };
export const ownList = async (rate: number) => ((await get<Pub[]>("/pub/ads/")) ?? []).map((p) => toCar(p, rate, false));
export const ownCar = async (id: number, rate: number) => { const p = await get<Pub>(`/pub/ads/${id}/`); return p && toCar(p, rate, true); };
