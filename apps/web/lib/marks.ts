// «Уже продана»: отметки покупателей и решение команды. Действуют на объявление, пока о машине не вышел новый пост.
import { API } from "./account";
import type { Car } from "./data";

/** Что команда исправила в машине руками. rs: 0 — цена полная, 1 — первый взнос, 2 — плюс остаток чужого кредита. */
export type Fix = Partial<Pick<Car, "mk" | "md" | "y" | "km" | "p" | "rg" | "ct">> & { rs?: 0 | 1 | 2 };
/** gone и maybe — [id, когда в мс]; fix — [id, что было, что стало]; off — выключенные источники; old — скрыть забытые объявления площадок */
export type Marks = { gone: [number, number][]; maybe: [number, number][]; fix?: [number, Fix, Fix][]; off?: string[]; old?: 1 };
export const loadMarks = async (): Promise<Marks | null> => { if (!API) return null; try { const r = await fetch(`${API}/pub/sold/`, { signal: AbortSignal.timeout(9000) }); return r.ok ? await r.json() : null; } catch { return null; } };

// цену в сумах пересчитываем по курсу, поэтому «та же» — с точностью до 3%
const same = (k: keyof Fix, a: unknown, b: unknown) => (k === "p" && typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= b * 0.03 : (a || null) === (b || null));
/** Машина с правками команды. Правка живёт, пока в объявлении то же, что было: продавец поменял сам — верим ему. */
export function fixed(c: Car, was: Fix, now: Fix): Car {
  const x: Car = { ...c };
  for (const k of Object.keys(now) as (keyof Fix)[]) {
    const had = k === "rs" ? c.rs ?? c.x?.rs : c[k];
    if (!same(k, had, was[k])) continue;
    if (k === "rs") { x.rs = now.rs || undefined; if (x.x) x.x = { ...x.x, rs: x.rs }; } else Object.assign(x, { [k]: now[k] ?? null });
    if (x.hd) x.hd = x.hd.filter((h) => h !== k); // уже не «на слух»
  }
  return x;
}
export function fixAll(items: Car[], m: Marks | null): Car[] {
  if (!m?.fix?.length) return items;
  const by = new Map(m.fix.map(([id, a, b]) => [id, [a, b] as const]));
  return items.map((c) => { const f = by.get(c.id); return f ? fixed(c, ...f) : c; });
}
/** Исправляем, проданные и скрытые убираем, сомнительные помечаем. */
export function marked(all: Car[], m: Marks | null): { items: Car[]; gone: Set<number> } {
  if (!m || !(m.gone.length + m.maybe.length + (m.fix?.length ?? 0) + (m.off?.length ?? 0) + (m.old ?? 0))) return { items: all, gone: new Set() };
  const hide = new Map(m.gone), maybe = new Map(m.maybe), off = new Set(m.off), older = (c: Car, at?: number) => at != null && Date.parse(c.d ?? "") < at, gone = new Set<number>();
  const items = fixAll(all, m).flatMap((c) => { if (older(c, hide.get(c.id)) || off.has(c.src) || (m.old && c.dead)) { gone.add(c.id); return []; } return older(c, maybe.get(c.id)) ? [{ ...c, sm: 1 as const }] : [c]; });
  return { items, gone };
}
export async function saySold(id: number, token?: string, undo = false): Promise<boolean> {
  try { return (await fetch(`${API}/pub/sold/`, { method: undo ? "DELETE" : "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ id }) })).ok; } catch { return false; }
}
/** Просьба убрать объявление: форма /remove/. */
export async function askRemove(b: { id: number | null; who: string; note: string; contact: string; site: string }): Promise<boolean> {
  try { return (await fetch(`${API}/pub/remove/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).ok; } catch { return false; }
}
