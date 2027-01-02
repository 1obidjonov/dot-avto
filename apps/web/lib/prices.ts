// Страницы «сколько стоит модель» для поиска: собираются вместе с сайтом из той же ленты. /cena/… — по-русски, /narxi/… — по-узбекски.
import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { type Car, type Data, carName } from "./data";
import { type SitesFile, dress } from "./ext";
import { type Packed, unpack } from "./pack";
import { type Worth, neat, sane, worth } from "./worth";

export const SITE = (process.env.NEXT_PUBLIC_SITE || "https://dotavto.vercel.app").replace(/\/$/, "");
const MIN = 8; // меньше машин — обычную цену не называем, и страницы нет
export type Year = { y: number; n: number; p: number };
export type Model = { slug: string; mk: string; md: string; name: string; n: number; p: number; lo: number; hi: number; years: Year[]; cars: Car[] };
const at = (a: number[], q: number) => a[Math.round((a.length - 1) * q)];
const sorted = (cars: Car[]) => cars.map((c) => c.p!).sort((a, b) => a - b);
export const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

let all: { updated: string; rate: number; models: Model[]; items: Car[] } | null = null;
export function prices() {
  if (all) return all;
  const read = (f: string) => JSON.parse(readFileSync(`${process.cwd()}/public/data/${f}`, "utf8"));
  const d = unpack(read("listings.json") as Data | Packed), keys = new Map<string, [string, string]>();
  if (existsSync(`${process.cwd()}/public/data/sites.json`)) { const s = read("sites.json") as SitesFile; d.items = [...d.items, ...dress(unpack(s).items, s).items]; } // те же машины, что в каталоге: иначе цены разойдутся
  for (const c of d.items) if (c.mk && c.md) keys.set(`${c.mk}|${c.md}`, [c.mk, c.md]);
  const models = [...keys.values()].flatMap(([mk, md]): Model[] => {
    const cars = sane(d.items, mk, md), name = carName({ mk, md, t: "" }), slug = slugOf(name);
    if (cars.length < MIN || !slug) return [];
    const by = new Map<number, Car[]>(), ps = sorted(cars);
    for (const c of cars) (by.get(c.y!) ?? by.set(c.y!, []).get(c.y!)!).push(c);
    const years = [...by].filter(([, a]) => a.length >= 3).map(([y, a]) => ({ y, n: a.length, p: neat(at(sorted(a), 0.5)) })).sort((a, b) => b.y - a.y);
    return [{ slug, mk, md, name, n: cars.length, p: neat(at(ps, 0.5)), lo: neat(at(ps, 0.1)), hi: neat(at(ps, 0.9)), years, cars: cars.sort((a, b) => (b.d ?? "").localeCompare(a.d ?? "")) }];
  }).sort((a, b) => b.n - a.n);
  const seen = new Set<string>();
  return (all = { updated: d.updated, rate: (read("search.json").usd as number) ?? 0, models: models.filter((m) => !seen.has(m.slug) && seen.add(m.slug)), items: d.items });
}
export const modelBy = (slug: string) => prices().models.find((m) => m.slug === slug) ?? null;
/** У года своя страница, если таких машин хватает для честной цены. */
export const yearsOf = (m: Model) => m.years.filter((y) => y.n >= MIN).map((y) => y.y);
export const yearWorth = (m: Model, y: number, km?: number): Worth | null => worth(prices().items, { mk: m.mk, md: m.md, y, km });
