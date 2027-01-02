// Лента сайта на сервере: с ней сравниваем цены — машин из Китая и объявлений, поданных у нас.
import { readFile } from "node:fs/promises";
import type { Car } from "../../web/lib/data.ts";
import { type SitesFile, dress } from "../../web/lib/ext.ts";
import { unpack } from "../../web/lib/pack.ts";

const open = async (src: string) => {
  const raw = /^https?:/.test(src) ? await fetch(src, { headers: { "x-dot": "avto" }, signal: AbortSignal.timeout(20_000) }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }) : JSON.parse(await readFile(src, "utf8"));
  return raw;
};
export async function listings(): Promise<Car[]> {
  const src = process.env.MARKET_JSON || "../web/public/data/listings.json";
  const [a, s] = await Promise.all([open(src), open(src.replace("listings.json", "sites.json")).catch(() => null) as Promise<SitesFile | null>]);
  return [...unpack(a).items, ...(s ? dress(unpack(s).items, s).items : [])];
}
let kept: { at: number; by: Map<string, number[]> } | null = null;
/** За сколько продают такую же машину (год ±1): середина и число объявлений. Меньше восьми — не судим. */
export async function usualPrice(c: { mk: string; md: string; y: number }): Promise<{ med: number; n: number } | null> {
  if (!kept || Date.now() - kept.at > 30 * 60_000) {
    const by = new Map<string, number[]>();
    for (const x of await listings().catch(() => [] as Car[])) if (x.p && x.y && !x.rs) { const k = `${x.mk}|${x.md}|${x.y}`; by.set(k, [...(by.get(k) ?? []), x.p]); }
    if (by.size) kept = { at: Date.now(), by }; else return null;
  }
  const ps = [-1, 0, 1].flatMap((d) => kept!.by.get(`${c.mk}|${c.md}|${c.y + d}`) ?? []).sort((a, b) => a - b);
  return ps.length >= 8 ? { med: ps[ps.length >> 1], n: ps.length } : null;
}
