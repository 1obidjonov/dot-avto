// Лента приходит столбцами (workers/dotavto/cli.py, _pack): так она весит втрое меньше. Здесь — обратно в машины.
import type { Car, Data } from "./data";

type Col = unknown[] | { v: unknown[]; i: number[] };
export type Packed = { updated: string; sold7?: number; n: number; pre: string[]; sell?: Data["sell"]; cols: Record<string, Col> };

/** «1|хвост» -> полная ссылка на фото. */
export const long = (u: string, pre: string[]) => { const m = /^(\d)\|/.exec(u); return m ? pre[+m[1]] + u.slice(2) : u; };

export function unpack(d: Data | Packed): Data {
  if (!("cols" in d)) return d;
  const items = Array.from({ length: d.n }, () => ({ ph: [], y: null, km: null, p: null, f: null, tr: null, e: null, rg: null, ct: null, d: null }) as unknown as Record<string, unknown>);
  for (const [k, c] of Object.entries(d.cols)) {
    const list = Array.isArray(c);
    for (let i = 0; i < d.n; i++) {
      const v = list ? c[i] : c.v[c.i[i]];
      if (v == null || (v === 0 && k !== "km" && k !== "pc")) continue;
      items[i][k] = k === "ph" ? [long(v as string, d.pre)] : k === "d" || k === "fd" ? new Date((v as number) * 60_000).toISOString() : v;
    }
  }
  for (const c of items) c.t ??= [c.mk, c.md, c.y].filter(Boolean).join(" ");
  return { updated: d.updated, sold7: d.sold7, sell: d.sell, items: items as unknown as Car[] };
}
