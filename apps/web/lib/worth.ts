// Сколько стоит машина: смотрим, за сколько продают такие же, и приводим их цены к нашему году и пробегу.
// Чистый расчёт без React: им пользуются калькулятор «Сколько стоит моя машина» и страницы моделей.
import { type Car, OTHER_MODEL, isRs } from "./data";

export type Worth = { mid: number; lo: number; hi: number; n: number; prices: number[]; near: Car[]; span: number; sure: boolean };
const MIN = 6;
const at = (s: number[], q: number) => { const i = (s.length - 1) * q, a = Math.floor(i); return s[a] + (s[Math.min(a + 1, s.length - 1)] - s[a]) * (i - a); };
const mid = (a: number[]) => at([...a].sort((x, y) => x - y), 0.5);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Цена «как говорят»: до 50 $ у недорогих и до 100 $ у остальных. */
export const neat = (p: number) => (p < 10_000 ? Math.round(p / 50) * 50 : Math.round(p / 100) * 100);

/** Машины этой модели с ценой, без рассрочек и явных ошибок (в 2,5 раза мимо обычной для своего года). */
export function sane(items: Car[], mk: string, md: string) {
  if (md === OTHER_MODEL) return [];
  const all = items.filter((c) => c.mk === mk && c.md === md && c.p && c.y && !isRs(c)), by = new Map<number, number[]>();
  for (const c of all) for (const d of [-1, 0, 1]) (by.get(c.y! + d) ?? by.set(c.y! + d, []).get(c.y! + d)!).push(c.p!);
  const med = new Map([...by].map(([y, a]) => [y, mid(a)]));
  return all.filter((c) => { const m = med.get(c.y!)!; return c.p! > m / 2 && c.p! < m * 2; });
}

/** Насколько дешевеет модель за год и за каждые 100 тыс. км: медиана наклонов между парами машин, её не сбивают единичные ошибки. */
export function slopes(cars: Car[]) {
  const step = Math.max(1, Math.floor(cars.length / 160)), xs = cars.filter((_, i) => i % step === 0), ys: number[] = [], ks: number[] = [];
  for (let i = 0; i < xs.length; i++) for (let j = 0; j < i; j++) {
    const a = xs[i], b = xs[j], d = a.y! - b.y!;
    if (d && Math.abs(d) <= 6) ys.push(Math.log(a.p! / b.p!) / d);
    if (Math.abs(d) <= 1 && a.km && b.km && Math.abs(a.km - b.km) > 40_000) ks.push(Math.log(a.p! / b.p!) / ((a.km - b.km) / 1e5));
  }
  return { y: ys.length > 20 ? clamp(mid(ys), 0, 0.2) : 0.06, km: ks.length > 20 ? clamp(mid(ks), -0.25, 0) : -0.05 };
}

/** Похожие берём по своему году; мало — расширяем до ±2, ±3 лет. Цены приводим к нужному году и пробегу, середину и обычный разброс берём из них. */
export function worth(items: Car[], q: { mk: string; md: string; y: number; km?: number | null; tr?: string; skip?: number }): Worth | null {
  const cars = sane(items, q.mk, q.md).filter((c) => c.id !== q.skip);
  if (cars.length < MIN) return null;
  const s = slopes(cars);
  for (const span of [0, 1, 2, 3]) {
    const close = cars.filter((c) => Math.abs(c.y! - q.y) <= span), same = q.tr ? close.filter((c) => c.tr === q.tr) : close, near = same.length >= MIN ? same : close;
    if (near.length < (span < 2 ? 12 : MIN)) continue;
    const kmMid = mid(near.map((c) => c.km ?? 0).filter(Boolean).concat(near.some((c) => c.km) ? [] : [q.km ?? 0]));
    const ps = near.map((c) => c.p! * Math.exp(s.y * (q.y - c.y!) + (q.km != null ? s.km * ((q.km - (c.km || kmMid)) / 1e5) : 0))).sort((a, b) => a - b);
    const m = at(ps, 0.5);
    return { mid: neat(m), lo: neat(at(ps, 0.2)), hi: neat(at(ps, 0.8)), n: near.length, prices: ps, span, sure: near.length >= 12 && span <= 1,
      near: [...near].sort((a, b) => Math.abs(a.y! - q.y) - Math.abs(b.y! - q.y) || Math.abs((a.km ?? kmMid) - (q.km ?? kmMid)) - Math.abs((b.km ?? kmMid) - (q.km ?? kmMid))) };
  }
  return null;
}
