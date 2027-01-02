// «Уже продана»: отметки покупателей и решение команды. Действуют на объявление, пока о машине не вышел новый пост.
import { API } from "./account";
import type { Car } from "./data";

/** [id, когда в мс] */
export type Marks = { gone: [number, number][]; maybe: [number, number][] };
export const loadMarks = async (): Promise<Marks | null> => { if (!API) return null; try { const r = await fetch(`${API}/pub/sold/`, { signal: AbortSignal.timeout(9000) }); return r.ok ? await r.json() : null; } catch { return null; } };
/** Проданные убираем, сомнительные помечаем. */
export function marked(items: Car[], m: Marks | null): { items: Car[]; gone: Set<number> } {
  if (!m || !(m.gone.length + m.maybe.length)) return { items, gone: new Set() };
  const off = new Map(m.gone), maybe = new Map(m.maybe), older = (c: Car, at?: number) => at != null && Date.parse(c.d ?? "") < at, gone = new Set<number>();
  const out = items.flatMap((c) => { if (older(c, off.get(c.id))) { gone.add(c.id); return []; } return older(c, maybe.get(c.id)) ? [{ ...c, sm: 1 as const }] : [c]; });
  return { items: out, gone };
}
export async function saySold(id: number, token?: string, undo = false): Promise<boolean> {
  try { return (await fetch(`${API}/pub/sold/`, { method: undo ? "DELETE" : "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ id }) })).ok; } catch { return false; }
}
/** Просьба убрать объявление: форма /remove/. */
export async function askRemove(b: { id: number | null; who: string; note: string; contact: string; site: string }): Promise<boolean> {
  try { return (await fetch(`${API}/pub/remove/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).ok; } catch { return false; }
}
