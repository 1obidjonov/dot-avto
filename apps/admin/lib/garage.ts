// Все машины площадки для команды: и те, что на сайте, и те, что убрали. Поиск понимает то же, что на сайте, плюс номер машины и ссылку.
import { type Car, ODD, ageDays, carName, isExt, isOwn, isRs, isSite } from "@/lib/data";
import { blurOf, extId, siteName } from "@/lib/ext";
import { EMPTY, type F, type FKey, matcher, sorter } from "@/lib/filters";
import { norm, parseQuery } from "@/lib/search";
import { sql } from "./db";
import { type Feed, SITE, feed, posts } from "./feed";
import { topCars } from "./hits";

export const srcName = (s: string) => (s === "dot.avto" ? "Поданы у нас" : isSite(s) ? siteName(s) : `@${s}`);
/** Фото для строки списка: у машин с площадок — наш размытый рисунок, как на сайте. */
export const shot = (c: Car) => (isExt(c.id) ? SITE + blurOf(c) : c.ph[0] ?? null);

export type Mark = "sold" | "ok" | "removed" | "hidden";
const WHY: Record<string, string> = { sold: "продана, убрали", hidden: "скрыли вы", removed: "убрана по просьбе" };
/** Почему машины нет на сайте; пусто — она на сайте. */
export function why(c: Car, f: Feed, mark?: Mark): string {
  if (f.byId.has(c.id)) return "";
  return (mark && WHY[mark]) || (f.marks.off?.includes(c.src) ? "источник выключен" : c.dead && f.marks.old ? "забытое объявление" : "скрыта");
}
export const marksOf = async (ids?: number[]) => new Map((await sql<{ id: number; state: Mark }[]>`select car_id::float8 as id, state from car_marks ${ids ? sql`where car_id = any(${ids})` : sql``}`).map((x) => [x.id, x.state]));

export type Place = { id: number; t: string; p: number | null; km: number | null; from: string; place: string; ph: string | null; d: string | null; diff: number | null; rs: boolean; state: string; off: boolean; /** вернуть отсюда нельзя: убрана по просьбе или выключен источник */ lock: boolean; own: boolean; fix: boolean; views: number };
type Ask = { q?: string; v?: string; src?: string; s?: string; n?: number };

/** Номер машины, ссылка на неё, на пост или на объявление площадки. */
async function direct(q: string): Promise<number | null> {
  const s = q.trim(), own = /(?:^|[?&/]id=|№\s*)(\d{1,10})$/.exec(s), tg = /t\.me\/(?:s\/)?(\w{4,32}\/\d+)/.exec(s);
  if (tg) return (await posts(tg[1]))?.id ?? null;
  return extId(s) ?? (own ? Number(own[1]) : null);
}
export async function look({ q = "", v = "", src = "", s = "", n = 50 }: Ask) {
  const f = await feed(), [marks, top, one] = await Promise.all([marksOf(), topCars(30, 5000), q ? direct(q) : null]), views = new Map(top.map((x) => [x.id, x.views]));
  const fix = new Set(f.marks.fix?.map(([id]) => id)), on = (c: Car) => f.byId.has(c.id), hit = one != null ? f.all.find((c) => c.id === one) : undefined;
  let base = f.all;
  if (hit) base = [hit];
  else if (q.trim()) {
    const { filters, rest } = parseQuery(q, f.dict), eff = { ...EMPTY } as Record<string, string | boolean>;
    for (const [k, x] of Object.entries(filters)) eff[k] = x as string | boolean;
    const ok = matcher(eff as F, f.market, eff.rs ? undefined : "rs" as FKey), words = rest.map(norm).filter(Boolean);
    base = base.filter((c) => ok(c) && (!words.length || ((h) => words.every((w) => h.includes(w)))(norm(`${c.mk} ${c.md} ${c.t} ${c.src} ${c.ct ?? ""} ${c.rg ?? ""} ${c.cl ?? ""}`))));
  }
  const pick: Record<string, (c: Car) => boolean> = {
    "": on, new: (c) => on(c) && ageDays(c.fd ?? c.d) <= 1, odd: (c) => on(c) && !c.old && (f.market(c)?.diff ?? 0) <= ODD, rs: (c) => on(c) && isRs(c), nop: (c) => on(c) && !c.p, dn: (c) => on(c) && !!c.dn, fix: (c) => fix.has(c.id),
    off: (c) => !on(c) && marks.has(c.id), old: (c) => !!c.dead,
  };
  const kind = (c: Car) => (isSite(c.src) ? c.src : "tg"), by: Record<string, number> = {};
  for (const c of base) if (on(c)) by[kind(c)] = (by[kind(c)] ?? 0) + 1;
  if (src) base = base.filter((c) => (src === "tg" ? kind(c) === "tg" : c.src === src));
  const view = hit || !(v in pick) ? (hit ? "all" : "") : v, found = view === "all" ? base : base.filter(pick[view]);
  const order = sorter(s === "seen" ? "new" : s || "new", f.market);
  // «подешевели», «исправили» и прочее — по свежести; поданные у нас первыми, как на сайте
  const list = found.sort(s === "seen" ? (a, b) => (views.get(b.id) ?? 0) - (views.get(a.id) ?? 0) || order(a, b) : order);
  const rows: Place[] = list.slice(0, n).map((c) => { const state = why(c, f, marks.get(c.id)); return { id: c.id, t: [carName(c), c.y].filter(Boolean).join(" "), p: c.p, km: c.km, from: srcName(c.src), place: c.ct ?? c.rg ?? "", ph: shot(c), d: c.d, diff: f.market(c)?.diff ?? null, rs: isRs(c),
    state, off: !!state, lock: !!state && !["sold", "hidden"].includes(marks.get(c.id) ?? ""), own: isOwn(c.id), fix: fix.has(c.id), views: views.get(c.id) ?? 0 }; });
  return { rows, total: found.length, direct: !!hit, by, counts: Object.fromEntries(Object.keys(pick).map((k) => [k, base.filter(pick[k]).length])) as Record<string, number>, updated: f.updated };
}

export type Source = { src: string; name: string; url: string; site: boolean; n: number; day: number; week: number; last: string; off: boolean };
/** Откуда машины: сколько с каждого источника, сколько пришло нового и жив ли он. */
export function sources(f: Feed): Source[] {
  const by = new Map<string, Source>(), off = new Set(f.marks.off);
  for (const c of f.all) {
    if (isOwn(c.id)) continue;
    const s = by.get(c.src) ?? by.set(c.src, { src: c.src, name: srcName(c.src), url: isSite(c.src) ? `https://${c.src === "olx.uz" ? "www.olx.uz" : c.src}/` : `https://t.me/${c.src}`, site: isSite(c.src), n: 0, day: 0, week: 0, last: "", off: off.has(c.src) }).get(c.src)!;
    const a = ageDays(c.fd ?? c.d);
    s.n++; if (a <= 1) s.day++; if (a <= 7) s.week++; if ((c.d ?? "") > s.last) s.last = c.d ?? "";
  }
  for (const src of off) if (!by.has(src)) by.set(src, { src, name: srcName(src), url: `https://t.me/${src}`, site: isSite(src), n: 0, day: 0, week: 0, last: "", off: true });
  return [...by.values()].sort((a, b) => Number(b.site) - Number(a.site) || b.week - a.week || b.n - a.n);
}
/** Сбор идёт по расписанию: Telegram раз в три часа, площадки раз в четыре. Молчит вдвое дольше — что-то сломалось. */
export const late = (at: string, hours: number) => !at || ageDays(at) * 24 > hours;
