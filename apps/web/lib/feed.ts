"use client";
// Лента и словарь поиска грузятся один раз на сессию и переживают переходы между страницами.
import { useEffect, useState } from "react";
import { type Car, type Data, marketIndex } from "./data";
import { unpack } from "./pack";
import type { Dict } from "./search";

export type Feed = { data: Data; dict: Dict | null; rate: number; byId: Map<number, Car>; market: ReturnType<typeof marketIndex> };
let cache: Feed | null = null;
let pending: Promise<Feed> | null = null;

export function loadFeed(): Promise<Feed> {
  if (cache) return Promise.resolve(cache);
  pending ??= Promise.all([
    fetch("/data/listings.json").then((r) => r.json()).then(unpack),
    fetch("/data/search.json").then((r) => (r.ok ? (r.json() as Promise<Dict>) : null)).catch(() => null),
  ]).then(([data, dict]) => (cache = {
    data, dict, rate: dict?.usd ?? 0, byId: new Map(data.items.map((c) => [c.id, c])), market: marketIndex(data.items),
  }));
  return pending;
}

export function useFeed(): Feed | null {
  const [f, setF] = useState<Feed | null>(cache);
  useEffect(() => { if (!f) loadFeed().then(setF); }, [f]);
  return f;
}
