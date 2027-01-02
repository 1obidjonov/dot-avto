// Лента сайта на сервере: та же, что видит человек (файлы сайта + объявления, поданные у нас). Нужна уведомлениям, картинкам для ссылок и отметкам.
import { type Car, marketIndex } from "@/lib/data";
import { toCar } from "@/lib/own";
import { type Marks, fixAll, marked } from "@/lib/marks";
import { type SitesFile, dress } from "@/lib/ext";
import { unpack } from "@/lib/pack";
import type { Dict } from "@/lib/search";
import { rows, toPublic, visible } from "./ads";
import { sql } from "./db";
import { SITE, get } from "./files";
import { marks } from "./sold";

export { SITE };
type Base = { at: number; updated: string; sites: string; items: Car[]; dict: Dict | null; life: NonNullable<SitesFile["life"]> };
export type Feed = { updated: string; /** когда обошли площадки */ sites: string; items: Car[]; /** вместе с убранными с сайта, с правками команды */ all: Car[]; marks: Marks; /** за сколько уходят модели и когда объявление забыто */ life: Base["life"]; dict: Dict | null; rate: number; byId: Map<number, Car>; market: ReturnType<typeof marketIndex> };
let base: Base | null = null, wait: Promise<Base> | null = null;

async function pull(): Promise<Base> {
  const [d, s, dict] = await Promise.all([get("/data/listings.json"), get("/data/sites.json").catch(() => null) as Promise<SitesFile | null>, get("/data/search.json").catch(() => null)]);
  const x = unpack(d), y = s ? dress(unpack(s).items, s) : null;
  if (y) for (const c of x.items) { const a = y.also.get(c.id); if (a) c.also = a; }
  return (base = { at: Date.now(), updated: x.updated, sites: s?.updated ?? "", items: y ? [...x.items, ...y.items] : x.items, dict, life: s?.life ?? {} });
}
/** ms — насколько старая лента годится. Не ответил сайт — отдаём ту, что есть. */
export async function feed(ms = 600_000): Promise<Feed> {
  if (!base || Date.now() - base.at > ms) { wait ??= pull().finally(() => { wait = null; }); try { await wait; } catch (e) { if (!base) throw e; } }
  const b = base!, rate = b.dict?.usd ?? 0;
  const own = (await rows(sql`${visible} order by a.bumped_at desc limit 2000`)).map((r) => toCar(toPublic(r) as never, rate, false));
  const m = await marks(), all = fixAll([...own, ...b.items], m), { items } = marked(all, { ...m, fix: undefined });
  return { updated: b.updated, sites: b.sites, items, all, marks: m, life: b.life, dict: b.dict, rate, byId: new Map(items.map((c) => [c.id, c])), market: marketIndex(items) };
}

/** Машина как в файлах сборщика, без правок команды. */
export async function raw(id: number): Promise<Car | undefined> { if (!base) await feed(); return base?.items.find((c) => c.id === id); }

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
