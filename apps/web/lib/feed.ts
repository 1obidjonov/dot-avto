"use client";
// Лента и словарь поиска грузятся один раз на сессию и переживают переходы между страницами.
import { pull } from "./pull";
import { useEffect, useSyncExternalStore } from "react";
import { type Car, type Data, marketIndex } from "./data";
import { ownList } from "./own";
import { unpack } from "./pack";
import { type Also, type SitesFile, dress } from "./ext";
import { type Fix, type Marks, loadMarks, marked } from "./marks";
import type { Dict } from "./search";

export type Feed = { data: Data; dict: Dict | null; rate: number; gone: Set<number>; /** правки команды: [что было, что стало] */ fix: Map<number, [Fix, Fix]>; byId: Map<number, Car>; market: ReturnType<typeof marketIndex>;
  /** та же машина на площадках */ also: Map<number, Also>; /** машины площадок уже здесь */ full: boolean };
type Sites = ReturnType<typeof dress>;
let cache: Feed | null = null;
let pending: Promise<Feed> | null = null;
const subs = new Set<() => void>();
const build = (data: Data, dict: Dict | null, gone: Set<number>, sites: Sites | null, full: boolean, m: Marks | null): Feed => ({ data, fix: new Map((m?.fix ?? []).map(([id, a, b]) => [id, [a, b]])), also: sites?.also ?? new Map(), full, dict, gone, rate: dict?.usd ?? 0, byId: new Map(data.items.map((c) => [c.id, c])), market: marketIndex(data.items) });

export function loadFeed(): Promise<Feed> {
  if (cache) return Promise.resolve(cache);
  pending ??= (async () => {
    // поданные у нас спрашиваем сразу, чтобы не ждать их после большой ленты
    const words = pull("/data/search.json").then((r) => (r.ok ? (r.json() as Promise<Dict>) : null)).catch(() => null);
    const own = Promise.all([words.then((d) => ownList(d?.usd ?? 0)), loadMarks()]);
    const ext = pull("/data/sites.json").then((r) => (r.ok ? (r.json() as Promise<SitesFile>) : null)).then((f) => f && dress(unpack(f).items, f)).catch(() => null);
    const [base, dict] = await Promise.all([pull("/data/listings.json").then((r) => r.json()).then(unpack), words]);
    let ours: [Car[], Marks | null] = [[], null], sites: Sites | null = null, full = false;
    const put = () => { const { items, gone } = marked([...ours[0], ...base.items, ...(sites?.items ?? [])], ours[1]); cache = build({ ...base, items }, dict, gone, sites, full, ours[1]); subs.forEach((f) => f()); return cache; };
    // кто-то отвечает дольше секунды — показываем ленту без них и добавим, когда придут
    const a = own.then((x) => { ours = x; }), b = ext.then((x) => { sites = x; full = true; });
    let late = false;
    const wait = Promise.all([a, b]).then(() => { if (late) put(); });
    await Promise.race([wait, new Promise((r) => setTimeout(r, 1200))]);
    late = true;
    if (!full) void a.then(() => { if (!full && (ours[0].length || ours[1])) put(); });
    return put();
  })();
  return pending;
}

export function useFeed(): Feed | null {
  useEffect(() => { void loadFeed(); }, []);
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cache, () => null);
}
