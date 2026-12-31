"use client";
// Машины из Китая: список грузится один раз на сессию, фото — на странице машины.
import { useEffect, useState } from "react";
import { type ICar, type IData, type Turnkey, canImport, turnkey } from "./types.ts";

/** Адрес админки (она отдаёт машины и принимает заявки). Пусто или раздел закрыт в админке — показываем «скоро». */
export const IAPI = (process.env.NEXT_PUBLIC_IMPORT_API ?? "").replace(/\/$/, "");

/** Ключ закрытого просмотра из ссылки /import/?view=…: запоминается на устройстве, чтобы работали и страницы машин. */
const VIEW = (() => {
  if (typeof window === "undefined") return "";
  try { const k = new URLSearchParams(location.search).get("view"); if (k) localStorage.setItem("dot-avto:view", k); return k ?? localStorage.getItem("dot-avto:view") ?? ""; } catch { return ""; }
})();
const q = VIEW ? `?view=${encodeURIComponent(VIEW)}` : "";

export type IRow = ICar & { k: Turnkey; diff: number | null };
export type IFeed = { data: IData; items: IRow[]; byId: Map<number, IRow> };
let cache: IFeed | null | undefined;
let pending: Promise<IFeed | null> | null = null;

const row = (c: ICar, d: IData): IRow => {
  const k = turnkey(c, d.rates);
  const diff = c.mkt ? (k.total - c.mkt[0]) / c.mkt[0] : null;
  // вдвое дешевле рынка — скорее всего, под одним названием разные машины: не сравниваем
  return { ...c, k, diff: diff != null && diff > -0.45 ? diff : null };
};

const load = () => (pending ??= (IAPI ? fetch(`${IAPI}/pub/import/list/${q}`) : Promise.reject()).then((r) => (r.ok ? (r.json() as Promise<IData>) : null)).catch(() => null).then((data) => {
  if (!data) return (cache = null);
  const items = data.items.filter((c) => canImport(c, data.rates)).map((c) => row(c, data));
  return (cache = { data, items, byId: new Map(items.map((c) => [c.id, c])) });
}));

/** undefined — грузится, null — раздела ещё нет. */
export function useImport(): IFeed | null | undefined {
  const [f, setF] = useState(cache);
  useEffect(() => { if (f === undefined) load().then(setF); }, [f]);
  return f;
}

export const loadPhotos = (id: number, base: string): Promise<string[]> =>
  fetch(`${IAPI}/pub/import/photos/${id}/${q}`).then((r) => r.json()).then((m: string[]) => m.map((p) => base + p)).catch(() => []);

export type Lead = { car: number; name: string; phone: string; contact: "call" | "telegram" | "whatsapp"; message: string; lang: string; site: string };
export const sendLead = (l: Lead) => fetch(`${IAPI}/pub/import/lead/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...l, view: VIEW || undefined }) }).then((r) => (r.ok ? "ok" : r.status === 429 ? "slow" : "bad"), () => "net");
