// Что ещё говорят цены: сколько стоит окрас, где дешевле, сколько машина потеряет за годы.
// Всё сравниваем при одинаковых модели, годе и пробеге — иначе у крашеных «дешевле» выходил бы просто их возраст.
import type { Car } from "./data";
import { neat, sane, slopes } from "./worth";

const mid = (a: number[]) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) / 2; return (s[Math.floor(i)] + s[Math.ceil(i)]) / 2; };
type Row = { c: Car; r: number };
export type Slope = ReturnType<typeof slopes>;
export type Model = { s: Slope; rows: Row[]; n: number };

/** На сколько цена каждой машины отличается от обычной для её года и пробега (в долях, логарифм). */
export function model(items: Car[], mk: string, md: string): Model {
  const cars = sane(items, mk, md), s = slopes(cars), by = new Map<number, Row[]>();
  for (const c of cars) if (c.km) (by.get(c.y!) ?? by.set(c.y!, []).get(c.y!)!).push({ c, r: Math.log(c.p!) - s.km * (c.km / 1e5) });
  const rows: Row[] = [];
  for (const a of by.values()) if (a.length >= 6) { const m = mid(a.map((x) => x.r)); rows.push(...a.map((x) => ({ c: x.c, r: x.r - m }))); }
  return { s, rows, n: cars.length };
}
/** Разница двух групп и её погрешность: по медианам, выбросы не мешают. */
function gap(a: number[], b: number[]) {
  const ma = mid(a), mb = mid(b), sd = (xs: number[], m: number) => 1.4826 * mid(xs.map((x) => Math.abs(x - m)));
  return { d: ma - mb, e: 1.253 * Math.hypot(sd(a, ma) / Math.sqrt(a.length), sd(b, mb) / Math.sqrt(b.length)) };
}

/** На сколько крашеная дешевле чистой, доля цены. Мало машин или разница в пределах погрешности — не говорим. */
export function paintGap(m: Model): { part: number; n: number } | null {
  const clean = m.rows.filter((x) => x.c.pz).map((x) => x.r), dyed = m.rows.filter((x) => x.c.pk).map((x) => x.r);
  if (clean.length < 20 || dyed.length < 20) return null;
  const g = gap(clean, dyed), part = 1 - Math.exp(-g.d);
  return part >= 0.01 && g.d > 2 * g.e ? { part, n: clean.length + dyed.length } : null;
}

/** Области, где такая же машина стоит иначе, чем в среднем по стране; дешёвые первыми. */
export function byRegion(m: Model): { rg: string; part: number; n: number; /** разница больше погрешности */ sure: boolean }[] {
  const by = new Map<string, number[]>(), all = m.rows.map((x) => x.r);
  for (const { c, r } of m.rows) if (c.rg) (by.get(c.rg) ?? by.set(c.rg, []).get(c.rg)!).push(r);
  return [...by].filter(([, a]) => a.length >= 15).map(([rg, a]) => { const g = gap(a, all); return { rg, part: Math.exp(g.d) - 1, n: a.length, sure: Math.abs(g.d) >= 0.015 && Math.abs(g.d) > 2 * g.e }; }).sort((a, b) => a.part - b.part);
}
/** Где дешевле, чем здесь: разница не меньше 3% и больше погрешности. */
export function cheaperIn(m: Model, rg: string | null): { rg: string; part: number; n: number } | null {
  const rs = (x: string) => m.rows.filter((y) => y.c.rg === x).map((y) => y.r), here = rg ? rs(rg) : [], best = byRegion(m)[0];
  if (!best || best.rg === rg || best.n < 30 || here.length < 30) return null;
  const g = gap(here, rs(best.rg)), part = 1 - Math.exp(-g.d);
  return part >= 0.03 && g.d > 2.5 * g.e ? { rg: best.rg, part, n: best.n } : null;
}

const PER_YEAR = 15_000;
/** Сколько такая же будет стоить через год, два, три: сегодня столько просят за машины старше и с большим пробегом. */
export function ahead(s: Slope, p: number, years = [1, 2, 3]): { y: number; p: number }[] {
  return years.map((y) => ({ y, p: neat(p * Math.exp(-s.y * y + s.km * ((PER_YEAR * y) / 1e5))) }));
}
