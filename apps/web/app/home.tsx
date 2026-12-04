"use client";
// Блоки главной: первый экран, бюджеты, подборки, пульс рынка, баннеры.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type Car, LOW, ago, fmt, plural } from "@/lib/data";
import type { Feed } from "@/lib/feed";
import { BUDGETS, type BannerId, type ModelStat, budgetHref, homeStats, modelStats, priceBins } from "@/lib/picks";
import { DotHisto, Glyph, HeroCar, MarketBar } from "./dots";
import { CarCard, CardSkeleton } from "./ui";

type Stats = ReturnType<typeof homeStats>;
const QUICK: [string, string][] = [["Ниже рынка", "low=1&sort=deal"], ["Новые за сутки", "age=1"], ["До 10 000 $", "pTo=10000"], ["Автомат", "tr=automatic"], ["Газ", "f=gas"], ["Чистая краска", "pz=1"]];
const EXAMPLES = ["кобальт 2020 автомат до 12к", "gentra 4 позиция краска чистая", "малибу 2 ташкент", "нексия 3 газ до 8000$",
  "tracker 2023 кредит", "spark arzon", "byd song plus электро"];
const n = (v: number, one: string, few: string, many: string) => `${fmt(v)} ${plural(v, one, few, many)}`;

/** Первый экран: живая машина из точек, одна мысль, поиск и быстрые входы. */
export function Hero({ feed, st }: { feed: Feed | null; st: Stats | null }) {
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
  const go = (e: React.FormEvent) => { e.preventDefault(); router.push(q.trim() ? `/cars/?q=${encodeURIComponent(q.trim())}` : "/cars/"); };
  const models = feed ? modelStats(feed.data.items).slice(0, 8) : [];

  return (
    <section className="hero">
      <div className="h-art" aria-hidden><HeroCar size={8} gap={4} /></div>
      <p className="h-live rise"><i />{feed ? `обновлено ${ago(feed.data.updated) || "только что"}` : "загружаю ленту"}</p>
      <h1 className="h-title rise" style={{ ["--i" as string]: 1 }}>Все машины Узбекистана в&nbsp;одной ленте</h1>
      <p className="h-sub rise" style={{ ["--i" as string]: 2 }}>
        Объявления из {st ? n(st.sources, "канала", "каналов", "каналов") : "Telegram-каналов"} и сайтов. Дубли склеены, цена сравнена с рынком.
      </p>
      <form className="qbox h-q rise" style={{ ["--i" as string]: 3 }} role="search" onSubmit={go}>
        <Glyph name="search" s="md" />
        <input value={q} className={fade ? "fade" : ""} placeholder={EXAMPLES[ex]} aria-label="Поиск машины: модель, год, цена, город"
          enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
          onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" type="submit">Найти</button>
      </form>
      <div className="h-quick rise" style={{ ["--i" as string]: 4 }}>
        {QUICK.map(([label, qs]) => <Link key={label} className="chip" href={`/cars/?${qs}`}>{label}</Link>)}
        {models.map((m) => (
          <Link key={m.mk + m.md} className="chip m" href={`/cars/?mk=${encodeURIComponent(m.mk)}&md=${encodeURIComponent(m.md)}`}>{m.md}<span className="c">{fmt(m.n)}</span></Link>))}
      </div>
      <div className="h-stats rise" style={{ ["--i" as string]: 5 }}>
        <Link href="/cars/"><b>{st ? fmt(st.total) : "—"}</b><span>машин в продаже</span></Link>
        <Link href="/cars/?age=1"><b>{st ? `+${fmt(st.day)}` : "—"}</b><span>за сутки</span></Link>
        <Link href="/cars/?low=1&sort=deal"><b className="acc">{st ? fmt(st.low) : "—"}</b><span>дешевле рынка</span></Link>
        <Link href="/cars/"><b>{st ? fmt(st.sources) : "—"}</b><span>источников</span></Link>
      </div>
    </section>
  );
}

/** Бюджет одним касанием: сколько машин в каждой вилке и какая это доля рынка. */
export function Budgets({ st }: { st: Stats | null }) {
  const max = st ? Math.max(...st.budgets) : 1;
  return (
    <section className="pick">
      <div className="sec-h"><h2 className="h2">Сколько готовы потратить?</h2></div>
      <div className="budgets">
        {BUDGETS.map((b, i) => {
          const v = st?.budgets[i] ?? 0;
          return (
            <Link key={b.label} className="budget" href={budgetHref(b)}>
              <span className="lbl">$</span>
              <b>{b.label}</b>
              <span className="share" aria-hidden>{Array.from({ length: 10 }, (_, k) => <i key={k} className={st && k < Math.max(1, Math.round((v / max) * 10)) ? "on" : ""} />)}</span>
              <span className="sm dim tnum">{st ? n(v, "машина", "машины", "машин") : " "}</span>
            </Link>);
        })}
      </div>
    </section>
  );
}

export function Rail({ title, sub, href, cars, feed, seen }: { title: string; sub?: string; href: string; cars: Car[] | null; feed: Feed | null; seen: Set<number> }) {
  return (
    <section className="pick">
      <div className="sec-h">
        <div className="sec-t"><h2 className="h2">{title}</h2>{sub && <span className="sm dim">{sub}</span>}</div>
        <Link href={href} className="link">Все<Glyph name="right" s="xs" /></Link>
      </div>
      <div className="rail">
        {!feed || !cars ? <CardSkeleton n={4} /> : cars.map((c, i) => <CarCard key={c.id} c={c} m={feed.market(c)} rate={feed.rate} i={i} seen={seen.has(c.id)} />)}
      </div>
    </section>
  );
}

const mq = (m: ModelStat) => `/cars/?mk=${encodeURIComponent(m.mk)}&md=${encodeURIComponent(m.md)}`;

export function Models({ title, models }: { title: string; models: ModelStat[] }) {
  return (
    <section className="pick">
      <div className="sec-h"><h2 className="h2">{title}</h2><Link href="/cars/" className="link">Каталог<Glyph name="right" s="xs" /></Link></div>
      <div className="models">
        {models.map((m) => (
          <Link key={m.mk + m.md} className="model" href={mq(m)}>
            <span className="xs dim">{m.mk}</span>
            <b>{m.md}</b>
            <span className="sm dim tnum">{fmt(m.n)} · обычно {fmt(Math.round(m.med / 100) * 100)} $</span>
          </Link>))}
      </div>
    </section>
  );
}

export function Regions({ title, regions }: { title: string; regions: { rg: string; n: number }[] }) {
  return (
    <section className="pick">
      <div className="sec-h"><h2 className="h2">{title}</h2></div>
      <div className="chips">
        {regions.map((r) => <Link key={r.rg} className="chip" href={`/cars/?rg=${encodeURIComponent(r.rg)}`}>{r.rg}<span className="c">{fmt(r.n)}</span></Link>)}
      </div>
    </section>
  );
}

/** Пульс рынка: что сейчас продают и по каким ценам. Столбец гистограммы ведёт в каталог с этой ценой. */
export function Pulse({ feed, st }: { feed: Feed; st: Stats }) {
  const router = useRouter();
  const step = 2000;
  const bins = priceBins(feed.data.items, step);
  const top = modelStats(feed.data.items).slice(0, 6);
  const maxMed = Math.max(...top.map((m) => m.med));
  const peak = bins.indexOf(Math.max(...bins));
  return (
    <section className="pick">
      <div className="pulse">
        <div className="p-head">
          <span className="lbl">пульс рынка</span>
          <h2 className="h">Чаще всего машины продают за {fmt(peak * step)}–{fmt((peak + 1) * step)} $</h2>
        </div>
        <div className="p-nums">
          <div><b className="num-m">+{fmt(st.day)}</b><span className="sm dim">новых за сутки</span></div>
          {feed.data.sold7 ? <div><b className="num-m">{fmt(feed.data.sold7)}</b><span className="sm dim">продали или сняли за неделю</span></div> : null}
          <div><b className="num-m acc">{fmt(st.low)}</b><span className="sm dim">дешевле рынка на {Math.round(-LOW * 100)}%+</span></div>
        </div>
        <div className="p-histo">
          <span className="lbl">цены в продаже, $</span>
          <DotHisto bins={bins} rows={9} mark={peak} onPick={(i) => router.push(`/cars/?pFrom=${i * step}&pTo=${(i + 1) * step}`)} />
          <div className="axis mono dim"><span>0</span><span>10 000</span><span>20 000</span><span>30 000</span><span>40 000</span><span>50 000</span></div>
        </div>
        <div className="p-models">
          <span className="lbl">обычная цена</span>
          {top.map((m) => (
            <Link key={m.mk + m.md} href={mq(m)} className="p-row">
              <span>{m.md}</span>
              <span className="share wide" aria-hidden>{Array.from({ length: 16 }, (_, k) => <i key={k} className={k < Math.round((m.med / maxMed) * 16) ? "on" : ""} />)}</span>
              <span className="mono tnum">{fmt(Math.round(m.med / 100) * 100)} $</span>
            </Link>))}
        </div>
      </div>
    </section>
  );
}

/** Свои баннеры между подборками. Место под рекламу партнёров — тот же блок. */
export function Banner({ id, st }: { id: BannerId; st: Stats }) {
  if (id === "market") return (
    <section className="ban inv">
      <div className="ban-t">
        <span className="lbl">как читать цену</span>
        <p className="ban-h">Красная точка — дешевле рынка</p>
        <p className="sm ban-p">Сравниваем с похожими машинами: та же модель, близкий год и пробег. Ниже обычной цены на 10% и больше — отмечаем красным. Сейчас таких {fmt(st.low)}.</p>
        <Link href="/cars/?low=1&sort=deal" className="btn">Смотреть выгодные</Link>
      </div>
      <div className="ban-art">
        <MarketBar diff={-0.2} />
        <div className="ban-scale mono"><span>−30%</span><span>рынок</span><span>+30%</span></div>
        <span className="mk low"><i />ниже рынка на 20%</span>
      </div>
    </section>
  );
  if (id === "save") return (
    <section className="ban">
      <div className="ban-t">
        <span className="lbl">поиски</span>
        <p className="ban-h">Сохраните поиск — новые машины покажем первыми</p>
        <p className="sm ban-p">Выберите модель, год и цену в каталоге и нажмите «Сохранить». В «Поисках» будет видно, сколько появилось нового с прошлого раза.</p>
        <Link href="/cars/" className="btn">Настроить поиск</Link>
      </div>
      <div className="ban-art">
        <div className="ban-mock">
          <Glyph name="bell" s="lg" />
          <div><b>Cobalt · автомат</b><span className="sm dim">2019–2022 · до 13 000 $</span></div>
          <span className="new-n">+5</span>
        </div>
        <div className="ban-mock ghost">
          <Glyph name="bell" s="lg" />
          <div><b>Gentra · 3 позиция</b><span className="sm dim">Ташкент · чистая краска</span></div>
          <span className="new-n">+2</span>
        </div>
      </div>
    </section>
  );
  if (id === "one") return (
    <section className="ban">
      <div className="ban-t">
        <span className="lbl">дубли</span>
        <p className="ban-h">Одна машина — одна карточка</p>
        <p className="sm ban-p">Одну машину часто выкладывают в несколько каналов сразу. Мы склеиваем такие объявления и показываем, где она дешевле. Каналов и сайтов в ленте: {fmt(st.sources)}.</p>
        <Link href="/cars/?age=1" className="btn">Свежие за сутки</Link>
      </div>
      <div className="ban-art merge" aria-hidden>
        <span className="src">{Array.from({ length: Math.min(st.sources, 40) }, (_, k) => <i key={k} />)}</span>
        <Glyph name="right" s="md" />
        <span className="one"><i /></span>
      </div>
    </section>
  );
  return (
    <section className="ban inv">
      <div className="ban-t">
        <span className="lbl">dot ID</span>
        <p className="ban-h">Избранное и поиски — на всех устройствах</p>
        <p className="sm ban-p">Войдите через dot: один аккаунт на всю семью dot. dot.avto узнает только вашу почту.</p>
        <Link href="/login/?back=/" className="btn">Войти через dot</Link>
      </div>
      <div className="ban-art"><Glyph name="user" s="xl" /></div>
    </section>
  );
}

/** Конец ленты подборок: дальше — весь каталог. */
export function End({ st }: { st: Stats }) {
  return (
    <section className="h-end">
      <span className="h-live"><i />лента обновляется каждые несколько часов</span>
      <p className="h-title">Это все подборки на сегодня</p>
      <p className="h-sub">В каталоге — все {n(st.total, "машина", "машины", "машин")} с фильтрами по году, цене, пробегу и региону.</p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
        <Link href="/cars/" className="btn">Открыть каталог</Link>
        <Link href="/cars/?low=1&sort=deal" className="btn ghost">Дешевле рынка</Link>
      </div>
    </section>
  );
}
