// Посещения сайта: сколько устройств за день, какие разделы и машины открывали, сколько раз решили позвонить.
import { sql } from "./db.ts";

const KEYS = ["new", "day", "car", "call", "p:home", "p:cars", "p:market", "p:price", "p:import", "p:sell"];
export const PAGES: [string, string][] = [["p:home", "Главная"], ["p:cars", "Каталог"], ["p:market", "Рынок и цены"], ["p:price", "Сколько стоит моя"], ["p:import", "Из Китая"], ["p:sell", "Продать"]];
export type Hit = [k: string, id: number | null];
/** Из запроса берём только известное: машине нужен номер, остальному — нет. */
export function tidy(text: string): Hit[] {
  let a: unknown; try { a = JSON.parse(text); } catch { return []; }
  if (!Array.isArray(a)) return [];
  return a.slice(0, 80).flatMap((x): Hit[] => {
    if (!Array.isArray(x) || !KEYS.includes(x[0])) return [];
    const car = x[0] === "car" || x[0] === "call";
    return car ? (Number.isSafeInteger(x[1]) && x[1] !== 0 && Math.abs(x[1]) < 2e9 ? [[x[0], x[1]]] : []) : [[x[0], null]];
  });
}
const today = sql`(now() at time zone 'Asia/Tashkent')::date`;
export async function add(xs: Hit[]) {
  const sum = new Map<string, number>(), cars = new Map<number, [number, number]>();
  for (const [k, id] of xs) {
    sum.set(k, (sum.get(k) ?? 0) + 1);
    if (id != null) { const c = cars.get(id) ?? cars.set(id, [0, 0]).get(id)!; c[k === "call" ? 1 : 0]++; }
  }
  // порядок строк общий для всех запросов: два одновременных не заблокируют друг друга
  const ks = [...sum].sort(([a], [b]) => (a < b ? -1 : 1)), cs = [...cars].sort(([a], [b]) => a - b);
  await sql`insert into hits (day, k, n) select ${today}, k, n from unnest(${ks.map((x) => x[0])}::text[], ${ks.map((x) => x[1])}::int[]) as t(k, n) on conflict (day, k) do update set n = hits.n + excluded.n`;
  if (cs.length) await sql`insert into car_hits (car_id, day, views, calls) select id, ${today}, v, c from unnest(${cs.map((x) => x[0])}::bigint[], ${cs.map((x) => x[1][0])}::int[], ${cs.map((x) => x[1][1])}::int[]) as t(id, v, c)
    on conflict (car_id, day) do update set views = car_hits.views + excluded.views, calls = car_hits.calls + excluded.calls`;
  if (Math.random() < 0.002) await sql`delete from car_hits where day < now() - interval '90 days'`;
}

/** Дни Ташкента от старого к сегодняшнему: «2027-01-02». */
export const dayKeys = (n: number, now = Date.now()) => Array.from({ length: n }, (_, i) => new Date(now + 5 * 36e5 - (n - 1 - i) * 864e5).toISOString().slice(0, 10));
/** Счёт по дням: [ключ][номер дня]. */
export async function byDay(n: number): Promise<Record<string, number[]>> {
  const days = dayKeys(n), out: Record<string, number[]> = Object.fromEntries(KEYS.map((k) => [k, days.map(() => 0)]));
  for (const r of await sql`select to_char(day, 'YYYY-MM-DD') as d, k, n from hits where day >= ${days[0]}`) { const i = days.indexOf(r.d); if (i >= 0 && out[r.k]) out[r.k][i] = r.n; }
  return out;
}
/** Что открывают чаще: за столько дней. */
export const topCars = (days: number, limit: number, china = false) => sql<{ id: number; views: number; calls: number }[]>`select car_id::float8 as id, sum(views)::int as views, sum(calls)::int as calls from car_hits
  where day > ${today} - ${days}::int and ${china ? sql`car_id < 0` : sql`car_id > 0`} group by car_id order by sum(views) + 3 * sum(calls) desc limit ${limit}`;
export const carHits = async (id: number) => (await sql`select coalesce(sum(views), 0)::int as views, coalesce(sum(calls), 0)::int as calls from car_hits where car_id = ${id} and day > ${today} - 30`)[0] as { views: number; calls: number };
