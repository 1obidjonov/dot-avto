// Машины с площадок (OLX, A-bozor): у нас только факты, за фото, описанием и номером человек переходит на саму площадку.
// Номер машины у нас — номер объявления площадки со сдвигом (workers/dotavto/sites.py), из него же собирается ссылка.
import type { Car } from "./data";
import type { Packed } from "./pack";

const SITES = [
  { src: "olx.uz", name: "OLX", from: 100_000_000, to: 800_000_000, url: (n: number) => `https://www.olx.uz/d/obyavlenie/ID${b62(n)}.html` },
  { src: "a-bozor.uz", name: "A-bozor", from: 800_000_000, to: 1_000_000_000, url: (n: number) => `https://a-bozor.uz/ru/auto/x-${n}` },
] as const;
const ABC = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
function b62(n: number) { let s = ""; for (; n > 0; n = Math.floor(n / 62)) s = ABC[n % 62] + s; return s; }
const un62 = (s: string) => [...s].reduce((n, c) => n * 62 + ABC.indexOf(c), 0);
const of = (id: number) => SITES.find((s) => id >= s.from && id < s.to);

export const isExt = (id: number) => id >= SITES[0].from && id < SITES[1].to;
export const extUrl = (id: number) => { const s = of(id); return s ? s.url(id - s.from) : undefined; };
/** «olx.uz» -> «OLX»: так площадку называем в кнопках. */
export const siteName = (src: string) => SITES.find((s) => s.src === src)?.name ?? src;
/** Ссылка на объявление площадки -> номер машины у нас. */
export function extId(text: string): number | null {
  const o = /olx\.uz\/\S*-?ID([0-9A-Za-z]{4,7})\b/.exec(text), a = /a-bozor\.uz\/(?:\w\w\/)?auto\/\S*?-?(\d{4,8})\b/.exec(text), id = o ? SITES[0].from + un62(o[1]) : a ? SITES[1].from + Number(a[1]) : 0;
  return isExt(id) ? id : null;
}

const BODY: Record<string, string> = { "седан": "sedan", "хэтчбек": "hatch", "универсал": "hatch", "купе": "sedan", "кроссовер": "suv", "минивэн": "van", "фургон": "van", "пикап": "pickup" };
const TONE: [RegExp, string][] = [[/бел|молоч|жемч/, "white"], [/ч[её]рн/, "black"], [/асфальт|сер(ый|о)|дельфин/, "grey"], [/стал|серебр/, "silver"], [/син|голуб|бирюз/, "blue"], [/красн|вишн|бордов|оранж|малин/, "red"], [/зел[её]н/, "green"], [/корич|беж|золот|жёлт|шокол|крем/, "brown"]];
/** Размытая картинка вместо чужого фото: свой рисунок того же кузова и цвета, не снимок этой машины. */
export const blurOf = (c: Pick<Car, "b" | "cl">) => `/blur/${BODY[c.b ?? ""] ?? "sedan"}-${TONE.find(([re]) => re.test(c.cl ?? ""))?.[1] ?? "silver"}.webp`;

export type Also = NonNullable<Car["also"]>;
export type SitesFile = Packed & { also: Record<string, [id: number, p: number, d: number][]>; body: Record<string, string>; hist?: Record<string, [number, number][]>;
  /** «марка|модель» -> [обычно уходит за, с какого дня в конец каталога, с какого дня забыто]; считает сборщик (workers/dotavto/term.py) */ life?: Record<string, [number, number, number]> };
/** Когда срок модели неизвестен, в конец каталога уходим через три месяца: площадка поднимает объявления сама, а цена в них старая. Убирать такие нельзя. */
const OLD = 90;
/** Дополняем машины площадок тем, что не возим в файле: ссылкой, кузовом и тем, не забыто ли объявление. */
export function dress(items: Car[], f: SitesFile): { items: Car[]; also: Map<number, Also> } {
  for (const c of items) { const age = c.fd ? (Date.now() - Date.parse(c.fd)) / 864e5 : 0, [, last, far] = f.life?.[`${c.mk}|${c.md}`] ?? []; if (age > (last ?? OLD)) c.old = 1; if (far && age > far) c.dead = 1; c.url = extUrl(c.id); c.b = f.body[`${c.mk}|${c.md}`]; c.n = 1; const h = f.hist?.[c.id]; if (h) c.hs = h; }
  const iso = (m: number) => new Date(m * 60_000).toISOString();
  return { items, also: new Map(Object.entries(f.also).map(([id, xs]) => [Number(id), xs.map(([x, p, d]) => ({ src: of(x)?.src ?? "", url: extUrl(x) ?? "", p, d: iso(d) }))])) };
}
/** Машина с площадки для своей страницы: подробности — из полей ленты. */
export const extCar = (c: Car): Car => ({ ...c, x: { cl: c.cl, posn: c.ps, gas: c.gs, drive: c.dr, kredit: c.kr, obmen: c.ob } });
