// Цены по моделям: общий вид для /cena/ (русский) и /narxi/ (узбекский). Собирается заранее, чтобы страницу видел поиск.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Car } from "@/lib/data";
import { type Model, SITE, modelBy, prices, yearWorth, yearsOf } from "@/lib/prices";
import { type Lang, many, num, say } from "@/lib/say";
import { DotHisto } from "../dots";

const ROOT = { ru: "/cena/", uz: "/narxi/" } as const;
const path = (L: Lang, slug?: string, y?: number | string) => ROOT[L] + (slug ? `${slug}/` : "") + (y ? `${y}/` : "");
type P = { car?: string; year?: string };
const sum = (usd: number, L: Lang) => { const { rate } = prices(); return rate ? `≈ ${num(Math.round((usd * rate) / 1e6))} ${say(L, "млн сум")}` : ""; };
const day = () => { const [y, m, d] = prices().updated.slice(0, 10).split("-"); return `${d}.${m}.${y}`; };
const of = ({ car, year }: P) => { const m = car ? modelBy(car) : null, y = Number(year) || 0; return { m, y, w: m && y ? yearWorth(m, y) : null, cars: m ? (y ? m.cars.filter((c) => c.y === y) : m.cars) : [] }; };

/** Ищут пока старым алфавитом: в заголовке для поиска ş ç ö ğ пишем как sh ch oʻ gʻ. */
const typed = (L: Lang, s: string) => (L === "uz" ? s.replace(/[şçöğŞÇÖĞ]/g, (c) => ({ ş: "sh", ç: "ch", ö: "oʻ", ğ: "gʻ", Ş: "Sh", Ç: "Ch", Ö: "Oʻ", Ğ: "Gʻ" })[c]!) : s);
/** Заголовок отвечает на запрос сразу: «Chevrolet Cobalt 2021 narxi: 9 300 $». */
export function meta(L: Lang, x: P): Metadata {
  const { m, y, w, cars } = of(x), p = num(w?.mid ?? m?.p ?? 0), { car, year } = x;
  const title = typed(L, m ? say(L, y ? "{x} {y}: цена {p} $" : "{x}: цена от {a} до {b} $", { x: m.name, y, p, a: num(m.lo), b: num(m.hi) }) : say(L, "Цены на машины в Узбекистане"));
  const description = typed(L, m ? say(L, "Обычно просят {p} $. Сравнили {n} объявлений из Telegram-каналов Узбекистана: цены по годам и пробегу, машины в продаже.", { p, n: cars.length }) : say(L, "Сколько стоят популярные машины в Узбекистане: обычная цена по моделям и годам. Обновляем каждый день."));
  const url = SITE + path(L, car, year);
  return { title, description, robots: { index: true, follow: true }, openGraph: { title, description, url, siteName: "dot.avto", images: [`${SITE}/og.png`] },
    alternates: { canonical: url, languages: { ru: SITE + path("ru", car, year), uz: SITE + path("uz", car, year) } } };
}

const Row = ({ href, a, b, c }: { href?: string; a: React.ReactNode; b?: React.ReactNode; c: React.ReactNode }) => {
  const x = <><b>{a}</b><span className="sm dim">{b}</span><span className="mono tnum">{c}</span></>;
  return href ? <Link href={href} className="pr-r" prefetch={false}>{x}</Link> : <div className="pr-r">{x}</div>;
};
const Block = ({ h, children }: { h: string; children: React.ReactNode }) => <section className="pr-s"><h2 className="h2">{h}</h2><div className="pr-t">{children}</div></section>;
const ads = (L: Lang, n: number) => `${num(n)} ${many(L, n, "машина", "машины", "машин")}`;

/** Сколько машин на каждую цену: красным — обычная. */
function Spread({ cars, mid }: { cars: Car[]; mid: number }) {
  const ps = cars.map((c) => c.p!).sort((a, b) => a - b), lo = ps[Math.floor(ps.length * 0.02)], hi = ps[Math.ceil(ps.length * 0.98) - 1], N = 24;
  const col = (p: number) => Math.max(0, Math.min(N - 1, Math.floor(((p - lo) / (hi - lo || 1)) * N))), bins = Array<number>(N).fill(0);
  ps.forEach((p) => bins[col(p)]++);
  return <div className="pr-h"><DotHisto bins={bins} rows={8} mark={col(mid)} /><div className="axis mono dim"><span>{num(lo)} $</span><span>{num(hi)} $</span></div></div>;
}

function Index({ L }: { L: Lang }) {
  const by = new Map<string, Model[]>();
  for (const m of prices().models) (by.get(m.mk) ?? by.set(m.mk, []).get(m.mk)!).push(m);
  return <>
    <header className="pr-top"><h1 className="display">{say(L, "Цены на машины в Узбекистане")}</h1><p className="pr-d">{say(L, "Обычная цена каждой модели по объявлениям, которые сейчас в продаже. Обновили {d}.", { d: day() })}</p></header>
    {[...by].map(([mk, a]) => <Block key={mk} h={mk}>{a.map((m) => <Row key={m.slug} href={path(L, m.slug)} a={m.md} b={ads(L, m.n)} c={`${num(m.p)} $`} />)}</Block>)}
  </>;
}

export function Prices({ L, car, year }: { L: Lang } & P) {
  const { m, y, w, cars } = of({ car, year });
  if ((car && !m) || (year && !w)) notFound();
  const other: Lang = L === "ru" ? "uz" : "ru", own = new Set(m ? yearsOf(m) : []);
  const mid = w?.mid ?? m?.p ?? 0, lo = w?.lo ?? m?.lo ?? 0, hi = w?.hi ?? m?.hi ?? 0;
  const q = (o: Record<string, string>) => new URLSearchParams({ mk: m!.mk, md: m!.md, ...o }).toString();
  return (
    <main className="wrap pr" lang={L}>
      <nav className="crumbs sm">
        <span className="pr-c">{m ? <Link className="link" href={path(L)}>{say(L, "Все модели")}</Link> : <Link className="link" href="/">dot.avto</Link>}{m && y > 0 && <Link className="link" href={path(L, car)}>{m.name}</Link>}</span>
        <Link className="link" href={path(other, car, year)} hrefLang={other}>{other === "uz" ? "Özbekça" : "Русский"}</Link></nav>
      {!m ? <Index L={L} /> : <>
        <header className="pr-top">
          <h1 className="display">{say(L, y ? "Сколько стоит {x} {y} года" : "Сколько стоит {x}", { x: m.name, y })}</h1>
          <p className="pr-p">{num(mid)} $</p>
          <p className="pr-d">{say(L, "Столько обычно просят, {s}. Большинство таких машин стоит от {a} до {b} $.", { s: sum(mid, L), a: num(lo), b: num(hi) })}</p>
          <div className="sl-row"><Link className="btn" href={`/cars/?${q(y ? { yFrom: String(y), yTo: String(y) } : {})}`}>{say(L, "Смотреть в продаже")}</Link><Link className="btn ghost" href={`/price/?${q(y ? { y: String(y) } : {})}`}>{say(L, "Узнать цену своей")}</Link></div>
        </header>
        <Spread cars={cars} mid={mid} />
        {y > 0 && <Block h={say(L, "Цена по пробегу")}>{[30_000, 70_000, 120_000, 180_000, 250_000].map((km) => <Row key={km} a={`${num(km)} ${say(L, "км")}`} c={`${num(yearWorth(m, y, km)?.mid ?? mid)} $`} />)}</Block>}
        <Block h={say(L, "Цена по годам")}>{m.years.map((x) => <Row key={x.y} href={own.has(x.y) && x.y !== y ? path(L, car, x.y) : undefined} a={x.y} b={ads(L, x.n)} c={`${num(x.p)} $`} />)}</Block>
        <Block h={say(L, "Сейчас продают")}>{cars.slice(0, 12).map((c) => <Row key={c.id} href={`/car/?id=${c.id}`} a={`${m.md} ${c.y}`} b={[c.km ? `${num(c.km)} ${say(L, "км")}` : "", c.ct ?? c.rg ? say(L, (c.ct ?? c.rg)!) : ""].filter(Boolean).join(", ")} c={`${num(c.p!)} $`} />)}</Block>
        <p className="sm dim pr-n">{say(L, "Сравнили {n} объявлений, обновили {d}. Это цены, которые просят продавцы, а не цены сделок.", { n: cars.length, d: day() })}</p>
      </>}
    </main>);
}
export const carParams = () => prices().models.map((m) => ({ car: m.slug }));
export const yearParams = () => prices().models.flatMap((m) => yearsOf(m).filter((y) => yearWorth(m, y)).map((y) => ({ car: m.slug, year: String(y) })));
