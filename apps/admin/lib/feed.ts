// Лента сайта на сервере: та же, что видит человек (файлы сайта + объявления, поданные у нас). Нужна уведомлениям, картинкам для ссылок и отметкам.
import { type Car, marketIndex } from "@/lib/data";
import { toCar } from "@/lib/own";
import { marked } from "@/lib/marks";
import { type SitesFile, dress } from "@/lib/ext";
import { unpack } from "@/lib/pack";
import type { Dict } from "@/lib/search";
import { rows, toPublic, visible } from "./ads";
import { sql } from "./db";
import { marks } from "./sold";

export const SITE = (process.env.SITE_URL || (process.env.SITE_ORIGINS ?? "").split(",")[0]?.trim() || "https://dotavto.vercel.app").replace(/\/$/, "");
type Base = { at: number; updated: string; items: Car[]; dict: Dict | null };
export type Feed = { updated: string; items: Car[]; dict: Dict | null; rate: number; byId: Map<number, Car>; market: ReturnType<typeof marketIndex> };
let base: Base | null = null, wait: Promise<Base> | null = null;
const get = async (path: string) => { const r = await fetch(SITE + path, { headers: { "x-dot": "avto" }, signal: AbortSignal.timeout(15_000), cache: "no-store" }); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); };

async function pull(): Promise<Base> {
  const [d, s, dict] = await Promise.all([get("/data/listings.json"), get("/data/sites.json").catch(() => null) as Promise<SitesFile | null>, get("/data/search.json").catch(() => null)]);
  const x = unpack(d), y = s ? dress(unpack(s).items, s) : null;
  if (y) for (const c of x.items) { const a = y.also.get(c.id); if (a) c.also = a; }
  return (base = { at: Date.now(), updated: x.updated, items: y ? [...x.items, ...y.items] : x.items, dict });
}
/** ms — насколько старая лента годится. Не ответил сайт — отдаём ту, что есть. */
export async function feed(ms = 600_000): Promise<Feed> {
  if (!base || Date.now() - base.at > ms) { wait ??= pull().finally(() => { wait = null; }); try { await wait; } catch (e) { if (!base) throw e; } }
  const b = base!, rate = b.dict?.usd ?? 0;
  const own = (await rows(sql`${visible} order by a.bumped_at desc limit 2000`)).map((r) => toCar(toPublic(r) as never, rate, false));
  const { items } = marked([...own, ...b.items], await marks());
  return { updated: b.updated, items, dict: b.dict, rate, byId: new Map(items.map((c) => [c.id, c])), market: marketIndex(items) };
}

// пост канала → машина; файл собирает сайт (apps/web/scripts/shards.mjs)
let idx: { v: string; m: Record<string, Record<string, number>> } | null = null;
/** Машина по посту «канал/123». У альбома человек пересылает любое из фото: смотрим и несколько номеров назад, но тогда exact = false. */
export async function posts(p: string): Promise<{ id: number; exact: boolean } | null> {
  const v = base?.updated ?? "", [ch, n] = p.toLowerCase().split("/");
  if (idx?.v !== v) { const m = await get("/data/posts.json").catch(() => null); if (m) idx = { v, m }; }
  const of = idx?.m[ch];
  for (let i = 0; of && i < 10; i++) if (of[Number(n) - i]) return { id: of[Number(n) - i], exact: !i };
  return null;
}

/** Подробности машины из файлов сайта: все фото и другие каналы. */
export async function full(id: number): Promise<Car | null> {
  try {
    return ((await get(`/data/car/${Math.floor(id / 100)}.json`)) as Car[]).find((x) => x.id === id) ?? null;
  } catch { return null; }
}
