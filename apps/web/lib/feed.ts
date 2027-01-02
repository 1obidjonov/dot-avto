"use client";
// Лента и словарь поиска грузятся один раз на сессию и переживают переходы между страницами.
import { pull } from "./pull";
import { useEffect, useSyncExternalStore } from "react";
import { type Car, type Data, marketIndex } from "./data";
import { ownList } from "./own";
import { unpack } from "./pack";
import { type Marks, loadMarks, marked } from "./marks";
import type { Dict } from "./search";

export type Feed = { data: Data; dict: Dict | null; rate: number; gone: Set<number>; byId: Map<number, Car>; market: ReturnType<typeof marketIndex> };
let cache: Feed | null = null;
let pending: Promise<Feed> | null = null;
const subs = new Set<() => void>();
const build = (data: Data, dict: Dict | null, gone: Set<number>): Feed => ({ data, dict, gone, rate: dict?.usd ?? 0, byId: new Map(data.items.map((c) => [c.id, c])), market: marketIndex(data.items) });

export function loadFeed(): Promise<Feed> {
  if (cache) return Promise.resolve(cache);
  pending ??= (async () => {
    // поданные у нас спрашиваем сразу, чтобы не ждать их после большой ленты
    const words = pull("/data/search.json").then((r) => (r.ok ? (r.json() as Promise<Dict>) : null)).catch(() => null);
    const own = Promise.all([words.then((d) => ownList(d?.usd ?? 0)), loadMarks()]);
    const [base, dict] = await Promise.all([pull("/data/listings.json").then((r) => r.json()).then(unpack), words]);
    const put = ([xs, mk]: [Car[], Marks | null]) => { const { items, gone } = marked([...xs, ...base.items], mk); cache = build({ ...base, items }, dict, gone); subs.forEach((f) => f()); return cache; };
    // сервер отвечает дольше секунды — показываем ленту без них и добавим, когда придут
    const soon = await Promise.race([own, new Promise<null>((r) => setTimeout(() => r(null), 900))]);
    if (!soon) void own.then((xs) => { if (xs[0].length || xs[1]) put(xs); });
    return put(soon ?? [[], null]);
  })();
  return pending;
}

export function useFeed(): Feed | null {
  useEffect(() => { void loadFeed(); }, []);
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cache, () => null);
}
