"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { type Car, LOW, OTHER_MODEL, ageDays, isRs, fmt, plural } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { sorter } from "@/lib/filters";
import { useStore } from "@/lib/store";
import { Glyph } from "./dots";
import { CarCard, CardSkeleton } from "./ui";

/** Быстрые входы: самые частые запросы одним нажатием. */
const QUICK: [string, string][] = [["Ниже рынка", "low=1&sort=deal"], ["Новые за сутки", "age=1"], ["До 10 000 $", "pTo=10000"], ["Автомат", "tr=automatic"], ["Газ", "f=gas"], ["Чистая краска", "pz=1"]];
const EXAMPLES = ["кобальт 2020 автомат до 12к", "gentra 4 позиция краска чистая", "малибу 2 ташкент", "нексия 3 газ до 8000$",
  "tracker 2023 кредит", "spark arzon", "byd song plus электро"];

/** Подборка: заголовок, ссылка в каталог и горизонтальная лента карточек. */
function Rail({ title, href, cars, feed }: { title: string; href: string; cars: Car[]; feed: ReturnType<typeof useFeed> }) {
  const me = useStore();
  const seen = useMemo(() => new Set(me.recent.map((r) => r.id)), [me.recent]);
  if (feed && !cars.length) return null;
  return (
    <section className="pick">
      <div className="sec-h"><span className="h2">{title}</span><Link href={href} className="link">Все<Glyph name="right" s="xs" /></Link></div>
      <div className="rail">
        {!feed ? <CardSkeleton n={4} /> : cars.map((c, i) => <CarCard key={c.id} c={c} m={feed.market(c)} rate={feed.rate} i={i} seen={seen.has(c.id)} />)}
      </div>
    </section>
  );
}

export default function Home() {
  const feed = useFeed();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [ex, setEx] = useState(0);
  const [fade, setFade] = useState(false);
  const [focus, setFocus] = useState(false);

  useEffect(() => {
    if (focus || q) return;
    const t = setInterval(() => { setFade(true); setTimeout(() => { setEx((e) => (e + 1) % EXAMPLES.length); setFade(false); }, 380); }, 3600);
    return () => clearInterval(t);
  }, [focus, q]);

  const items = feed?.data.items ?? [];
  const market = feed?.market ?? (() => null);
  const picks = useMemo(() => {
    const withPh = items.filter((c) => c.ph.length > 0 && !isRs(c));
    const fresh = [...withPh].sort(sorter("new", market)).slice(0, 12);
    const deals = withPh.filter((c) => (market(c)?.diff ?? 0) <= LOW && (market(c)?.diff ?? 0) > -0.45 && ageDays(c.d) <= 7).sort(sorter("deal", market)).slice(0, 12);
    const clean = withPh.filter((c) => c.pz && ageDays(c.d) <= 7).sort(sorter("new", market)).slice(0, 12);
    const m = new Map<string, { mk: string; md: string; n: number; min: number; ph?: string }>();
    for (const c of items) if (c.md && c.md !== OTHER_MODEL) {
      const k = `${c.mk}|${c.md}`;
      const e = m.get(k) ?? m.set(k, { mk: c.mk, md: c.md, n: 0, min: Infinity }).get(k)!;
      e.n++;
      if (c.p && c.p < e.min) e.min = c.p;
    }
    const models = [...m.values()].sort((a, b) => b.n - a.n).slice(0, 12);
    return { fresh, deals, clean, models };
  }, [items, market]);

  const go = (e: React.FormEvent) => { e.preventDefault(); router.push(q.trim() ? `/cars/?q=${encodeURIComponent(q.trim())}` : "/cars/"); };

  return (
    <main className="wrap">
      <section className="hero">
        <h1 className="sr">dot.avto — поиск машин в Узбекистане</h1>
        <form className="qbox rise" role="search" onSubmit={go}>
          <Glyph name="search" s="md" />
          <input value={q} className={fade ? "fade" : ""} placeholder={EXAMPLES[ex]} aria-label="Поиск машины: модель, год, цена, город"
            enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
            onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" type="submit">Найти</button>
        </form>
        <div className="quick rise" style={{ ["--i" as string]: 1 }}>
          <div className="chips scroll" style={{ margin: 0, padding: 0 }}>
            {QUICK.map(([label, qs]) => <Link key={label} className="chip" href={`/cars/?${qs}`}>{label}</Link>)}
            <i className="vr" aria-hidden />
            {picks.models.slice(0, 10).map((p) => (
              <Link key={p.md} className="chip" href={`/cars/?mk=${encodeURIComponent(p.mk)}&md=${encodeURIComponent(p.md)}`}>{p.md}<span className="c">{fmt(p.n)}</span></Link>))}
          </div>
        </div>
        <Link href="/cars/" className="all-link rise" style={{ ["--i" as string]: 2 }}>
          {feed ? <>Весь каталог — {fmt(items.length)} {plural(items.length, "машина", "машины", "машин")}</> : "Весь каталог"}<Glyph name="right" s="xs" />
        </Link>
      </section>

      <Rail title="Свежие" href="/cars/" cars={picks.fresh} feed={feed} />
      <Rail title="Дешевле рынка" href="/cars/?low=1&sort=deal" cars={picks.deals} feed={feed} />

      <section className="pick">
        <div className="sec-h"><span className="h2">Популярные модели</span><Link href="/cars/" className="link">Каталог<Glyph name="right" s="xs" /></Link></div>
        <div className="models">
          {picks.models.map((p) => (
            <Link key={p.mk + p.md} className="model" href={`/cars/?mk=${encodeURIComponent(p.mk)}&md=${encodeURIComponent(p.md)}`}>
              <span className="xs dim">{p.mk}</span>
              <b>{p.md}</b>
              <span className="sm dim tnum">{fmt(p.n)} · от {fmt(p.min)} $</span>
            </Link>))}
        </div>
      </section>

      <Rail title="Чистая краска" href="/cars/?pz=1" cars={picks.clean} feed={feed} />
    </main>
  );
}
