"use client";
// Машины из Китая: список грузится один раз на сессию, фото — на странице машины.
import { pull } from "../pull";
import { useEffect, useState } from "react";
import type { Car } from "../data";
import type { Feed } from "../feed";
import { type Dict, norm } from "../search";
import { bodyRu, colorRu, iName } from "./labels";
import { type ICar, type IData, type Turnkey, canImport, turnkey } from "./types";

/** Адрес админки (она отдаёт машины и принимает заявки). Пусто или раздел закрыт в админке — показываем «скоро». */
export const IAPI = (process.env.NEXT_PUBLIC_IMPORT_API ?? "").replace(/\/$/, "");

/** Ключ закрытого просмотра из ссылки /import/?view=…: запоминается на устройстве, чтобы работали и страницы машин. */
const VIEW = (() => {
  if (typeof window === "undefined") return "";
  try { const k = new URLSearchParams(location.search).get("view"); if (k) localStorage.setItem("dot-avto:view", k); return k ?? localStorage.getItem("dot-avto:view") ?? ""; } catch { return ""; }
})();
const q = VIEW ? `?view=${encodeURIComponent(VIEW)}` : "";

export type IRow = ICar & { k: Turnkey; diff: number | null };
/** cat — те же машины в виде обычной ленты dot.avto: каталог, карточки, избранное и поиски у нас одни на оба раздела. */
export type IFeed = { data: IData; items: IRow[]; byId: Map<number, IRow>; cat: Feed };
let cache: IFeed | null | undefined;
let pending: Promise<IFeed | null> | null = null;

const row = (c: ICar, d: IData): IRow => {
  const k = turnkey(c, d.rates);
  // как и на рынке Узбекистана, сравниваем только от 8 объявлений
  const diff = c.mkt && c.mkt[1] >= 8 ? (k.total - c.mkt[0]) / c.mkt[0] : null;
  // вдвое дешевле рынка — скорее всего, под одним названием разные машины: не сравниваем
  return { ...c, k, diff: diff != null && diff > -0.45 ? diff : null };
};

const FUEL = { ev: "electric", phev: "hybrid", erev: "hybrid", hybrid: "hybrid", petrol: "petrol", diesel: "diesel" } as const;
export const toCar = (c: IRow, base: string): Car => ({
  id: -c.id, src: "", t: iName(c), mk: c.mk, md: c.md, y: c.y, km: c.km, p: c.k.total, f: FUEL[c.f], tr: c.at ? (c.at === "auto" ? "automatic" : "manual") : null,
  e: c.cc ? c.cc / 1000 : null, rg: null, ct: null, ph: c.ph ? [base + c.ph] : [], pc: c.n, d: new Date(c.d * 1000).toISOString(), n: 1,
  cl: colorRu(c.cl), b: bodyRu(c.b), pl: c.f === "phev" || c.f === "erev" ? 1 : undefined, top: c.top,
  m: c.diff != null && c.mkt ? { median: c.mkt[0], diff: c.diff, count: c.mkt[1], prices: [] } : null,
});
/** Словарь поиска: названия местного рынка («бид сонг») для моделей, которые есть в Китае, и все названия из списка. */
const dictOf = (items: Car[], d: Dict | null, usd: number): Dict => {
  const md = new Map(items.map((c) => [`${c.mk}|${c.md}`, c])), mk = new Set(items.map((c) => c.mk));
  return { usd, regions: [],
    models: [...[...md.values()].map((c) => [norm(c.md), c.mk, c.md] as [string, string, string]), ...(d?.models ?? []).filter((m) => md.has(`${m[1]}|${m[2]}`))],
    makes: [...[...mk].map((m) => [norm(m), m] as [string, string]), ...(d?.makes ?? []).filter((m) => mk.has(m[1]))] };
};
const words = () => pull("/data/search.json").then((r) => (r.ok ? (r.json() as Promise<Dict>) : null)).catch(() => null);

const load = () => (pending ??= (IAPI ? fetch(`${IAPI}/pub/import/list/${q}`) : Promise.reject()).then((r) => (r.ok ? (r.json() as Promise<IData>) : null)).catch(() => null).then(async (data) => {
  if (!data) return (cache = null);
  const items = data.items.filter((c) => canImport(c, data.rates)).map((c) => row(c, data));
  const cars = items.map((c) => toCar(c, data.photos)), usd = data.rates.usdUzs;
  const cat: Feed = { data: { updated: data.updated, items: cars }, dict: dictOf(cars, await words(), usd), rate: usd, also: new Map(), fix: new Map(), full: true, gone: new Set(), byId: new Map(cars.map((c) => [c.id, c])), market: (c) => c.m ?? null };
  return (cache = { data, items, byId: new Map(items.map((c) => [c.id, c])), cat });
}));

/** undefined — грузится, null — раздела ещё нет. on = false — не грузить вовсе. */
export function useImport(on = true): IFeed | null | undefined {
  const [f, setF] = useState(cache);
  useEffect(() => { if (on && f === undefined) load().then(setF); }, [f, on]);
  return f;
}

export const loadPhotos = (id: number, base: string): Promise<string[]> =>
  fetch(`${IAPI}/pub/import/photos/${id}/${q}`).then((r) => r.json()).then((m: string[]) => m.map((p) => base + p)).catch(() => []);

export type Lead = { car: number; name: string; phone: string; contact: "call" | "telegram" | "whatsapp"; message: string; lang: string; site: string };
export const sendLead = (l: Lead) => fetch(`${IAPI}/pub/import/lead/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...l, view: VIEW || undefined }) }).then((r) => (r.ok ? "ok" : r.status === 429 ? "slow" : "bad"), () => "net");
