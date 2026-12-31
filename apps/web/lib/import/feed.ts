"use client";
// Машины из Китая: список грузится один раз на сессию, фото — частями на странице машины.
import { useEffect, useState } from "react";
import { type ICar, type IData, type Turnkey, canImport, turnkey } from "./types.ts";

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

const load = () => (pending ??= fetch("/data/import/list.json").then((r) => (r.ok ? (r.json() as Promise<IData>) : null)).catch(() => null).then((data) => {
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
  fetch(`/data/import/${id % 64}.json`).then((r) => r.json()).then((m: Record<string, string[]>) => (m[id] ?? []).map((p) => base + p)).catch(() => []);
