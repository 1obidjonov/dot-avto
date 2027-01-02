"use client";
import { searchExamples, t } from "@/lib/i18n";
// Блоки главной: первый экран, бюджеты, подборки, пульс рынка, баннеры.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type Car, LOW, fmt, plural } from "@/lib/data";
import { CHECK_BOT } from "@/lib/account";
import type { Feed } from "@/lib/feed";
import { probe } from "@/lib/photo";
import { BUDGETS, type BannerId, type ColStat, type ModelStat, budgetHref, homeStats, modelStats, priceBins } from "@/lib/picks";
import { DotHisto, Glyph } from "./dots";
import { Count, DotField, Strip, useInView } from "./field";
import { CarScene } from "./scene";
import { CarCard, CardSkeleton } from "./ui";

type Stats = ReturnType<typeof homeStats>;
const QUICK: [string, string][] = [["Ниже рынка", "low=1&sort=deal"], ["Подешевели", "dn=1"], ["Новые за сутки", "age=1"], ["До 10 000 $", "pTo=10000"], ["С видео", "vid=1"], ["Автомат", "tr=automatic"], ["Газ", "f=gas"], ["Чистая краска", "pz=1"]];
const mq = (m: ModelStat) => `/cars/?mk=${encodeURIComponent(m.mk)}&md=${encodeURIComponent(m.md)}`;
const n = (v: number, one: string, few: string, many: string) => `${fmt(v)} ${plural(v, one, few, many)}`;

/** Первый экран: точечное поле, одна мысль, поиск во всю ширину и быстрые входы. Ниже — бегущая строка моделей. */
export function Hero({ feed, st }: { feed: Feed | null; st: Stats | null }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [ex, setEx] = useState(0);
  const [fade, setFade] = useState(false);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (focus || q) return;
    const t = setInterval(() => { setFade(true); setTimeout(() => { setEx((e) => (e + 1) % searchExamples().length); setFade(false); }, 380); }, 3600);
    return () => clearInterval(t);
  }, [focus, q]);
  const go = (e: React.FormEvent) => { e.preventDefault(); router.push(q.trim() ? `/cars/?q=${encodeURIComponent(q.trim())}` : "/cars/"); };
  const models = feed ? modelStats(feed.data.items).slice(0, 16) : [];

  return (
    <>
    <section className="hero">
      <DotField />
      <h1 className="h-title one rise" style={{ ["--i" as string]: 1 }}><span>{t("Машины Узбекистана")}</span> <span>{t("в\u00a0одной ленте")}<i className="h-dot" /></span></h1>
      <p className="h-sub rise" style={{ ["--i" as string]: 2 }}>
        {t("Объявления из {n}", { n: st ? `${fmt(st.sources)} ` : "" })}<span className="nw">{t("Telegram-каналов")}</span> {t("и\u00a0сайтов.")}
      </p>
      <form className="qbox h-q glow rise" style={{ ["--i" as string]: 3 }} role="search" onSubmit={go}>
        <Glyph name="search" s="md" />
        <input value={q} className={fade ? "fade" : ""} placeholder={searchExamples()[ex % searchExamples().length]} aria-label={t("Поиск машины: модель, год, цена, город")}
          enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
          onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" type="submit">{t("Найти")}</button>
      </form>
      <div className="h-quick rise" style={{ ["--i" as string]: 4 }}>
        {QUICK.map(([label, qs]) => <Link key={label} className="chip" href={`/cars/?${qs}`}>{t(label)}</Link>)}
      </div>
      <div className="h-stats rise" style={{ ["--i" as string]: 5 }}>
        <Link href="/cars/"><b><Count v={st?.total ?? null} /></b><span>{t("машин в продаже")}</span></Link>
        <Link href="/cars/?age=1"><b><Count v={st?.day ?? null} pre="+" /></b><span>{t("за сутки")}</span></Link>
        <Link href="/cars/?low=1&sort=deal"><b className="acc"><Count v={st?.low ?? null} /></b><span>{t("дешевле рынка")}</span></Link>
        <Link href="/cars/"><b><Count v={st?.sources ?? null} /></b><span>{t("источников")}</span></Link>
      </div>
    </section>
    <Strip items={models.map((m) => ({ label: m.md, n: fmt(m.n), href: mq(m) }))} />
    </>
  );
}

/** Бюджет одним касанием: сколько машин в каждой вилке и какая это доля рынка. */
export function Budgets({ st }: { st: Stats | null }) {
  const max = st ? Math.max(...st.budgets) : 1;
  return (
    <section className="pick">
      <div className="sec-h"><h2 className="h2">{t("Сколько готовы потратить?")}</h2></div>
      <div className="budgets">
        {BUDGETS.map((b, i) => {
          const v = st?.budgets[i] ?? 0;
          return (
            <Link key={b.label} className="budget" href={budgetHref(b)}>
              <b>{t(b.label)}</b>
              <span className="share" aria-hidden>{Array.from({ length: 10 }, (_, k) => <i key={k} className={st && k < Math.max(1, Math.round((v / max) * 10)) ? "on" : ""} />)}</span>
              <span className="sm dim tnum">{st ? n(v, "машина", "машины", "машин") : " "}</span>
            </Link>);
        })}
      </div>
    </section>
  );
}

/** На главной машины без фото портят вид: проверяем ссылки заранее и убираем такие карточки. */
export function Rail({ title, sub, href, cars, feed, seen }: { title: string; sub?: string; href: string; cars: Car[] | null; feed: Feed | null; seen: Set<number> }) {
  const [bad, setBad] = useState<Set<number>>(() => new Set());
  const drop = (id: number) => setBad((b) => (b.has(id) ? b : new Set(b).add(id)));
  useEffect(() => {
    if (!cars) return;
    let live = true;
    for (const c of cars) {
      if (!c.ph[0]) { drop(c.id); continue; }
      probe(c.ph[0]).then((ok) => { if (ok === false && live) drop(c.id); });
    }
    return () => { live = false; };
  }, [cars]);
  const ok = cars?.filter((c) => !bad.has(c.id));
  if (ok && ok.length < 4) return null;
  return (
    <section className="pick">
      <div className="sec-h">
        <div className="sec-t"><h2 className="h2">{title}</h2>{sub && <span className="sm dim">{sub}</span>}</div>
        <Link href={href} className="link">{t("Все")}<Glyph name="right" s="xs" /></Link>
      </div>
      <div className="rail">
        {!feed || !ok ? <CardSkeleton n={4} /> : ok.map((c, i) => <CarCard key={c.id} c={c} m={feed.market(c)} rate={feed.rate} i={i} seen={seen.has(c.id)} onNoPhoto={() => drop(c.id)} />)}
      </div>
    </section>
  );
}

export function Models({ title, models }: { title: string; models: ModelStat[] }) {
  return (
    <section className="pick">
      <div className="sec-h"><h2 className="h2">{title}</h2><Link href="/cars/" className="link">{t("Каталог")}<Glyph name="right" s="xs" /></Link></div>
      <div className="models">
        {models.map((m) => (
          <Link key={m.mk + m.md} className="model" href={mq(m)}>
            <span className="xs dim">{m.mk}</span>
            <b>{m.md}</b>
            <span className="sm dim tnum">{t("{n} · обычно {p} $", { n: fmt(m.n), p: fmt(Math.round(m.med / 100) * 100) })}</span>
          </Link>))}
      </div>
    </section>
  );
}

/** Иномарки: японские, китайские, корейские, немецкие — и все сразу. Внутри подборки любую марку можно выключить. */
export function Cols({ title, cols }: { title: string; cols: ColStat[] }) {
  return (
    <section className="pick">
      <div className="sec-h"><div className="sec-t"><h2 className="h2">{title}</h2><span className="sm dim">{t("Кроме Chevrolet и Daewoo — по странам. Лишнюю марку выключите в фильтре.")}</span></div></div>
      <div className="cols">
        {cols.map((c) => (
          <Link key={c.key} className={`col-c ${c.key === "ino" ? "wide" : ""}`} href={c.href}>
            <b className="t">{c.title}</b>
            <span className="n"><span className="pix">{fmt(c.n)}</span><span className="sm dim">{t("в продаже")}{c.med ? ` · ${t("обычно {p} $", { p: fmt(Math.round(c.med / 100) * 100) })}` : ""}</span></span>
            <span className="br-t sm dim">{c.top.map(([m, n]) => `${m} ${fmt(n)}`).join(" · ")}</span>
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
          <h2 className="h">{t("Чаще всего машины продают за {a}–{b} $", { a: fmt(peak * step), b: fmt((peak + 1) * step) })}</h2>
        </div>
        <div className="p-nums">
          <div><b className="num-m">+{fmt(st.day)}</b><span className="sm dim">{t("новых за сутки")}</span></div>
          {feed.data.sold7 ? <div><b className="num-m">{fmt(feed.data.sold7)}</b><span className="sm dim">{t("продали или сняли за неделю")}</span></div> : null}
          <div><b className="num-m acc">{fmt(st.low)}</b><span className="sm dim">{t("дешевле рынка на {n}%+", { n: Math.round(-LOW * 100) })}</span></div>
        </div>
        <div className="p-histo">
          <span className="sm dim">{t("Цены в продаже, $ — нажмите на столбец")}</span>
          <DotHisto bins={bins} rows={9} mark={peak} onPick={(i) => router.push(`/cars/?pFrom=${i * step}&pTo=${(i + 1) * step}`)} />
          <div className="axis mono dim"><span>0</span><span>10 000</span><span>20 000</span><span>30 000</span><span>40 000</span><span>50 000</span></div>
        </div>
        <div className="p-models">
          <span className="sm dim">{t("Обычная цена популярных моделей")}</span>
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

/** Проверка объявления в общем боте dot: на главной и на странице цены. */
export function CheckBanner() {
  return (
    <section className="ban">
      <div className="ban-t">
        <p className="ban-h">{t("Проверим любое объявление")}</p>
        <p className="sm ban-p">{t("Перешлите боту пост из канала или скриншот с любого сайта. Он скажет, нормальная ли цена, вся ли она, где ещё висит эта машина и на чём торговаться.")}</p>
        <a href={CHECK_BOT} target="_blank" rel="noreferrer" className="btn">{t("Проверить в Telegram")}</a>
      </div>
      <div className="ban-art talk" aria-hidden>
        <p className="talk-q"><b>Cobalt 2023</b>{fmt(45000)} {t("км")}<br />11 000 $</p>
        <p><b>{t("Дороже рынка на {n}%", { n: 9 })}</b>{t("Висит ещё в {n} каналах", { n: 3 })}<br />{t("Продаётся уже {n} {u}.", { n: 24, u: plural(24, "день", "дня", "дней") })}</p>
      </div>
    </section>
  );
}

/** Свои баннеры между подборками. Место под рекламу партнёров — тот же блок. */
export function Banner({ id, st }: { id: BannerId; st: Stats }) {
  if (id === "market") return (
    <section className="ban inv">
      <div className="ban-t">
        <p className="ban-h">{t("Красная точка — дешевле рынка")}</p>
        <p className="sm ban-p">{t("Сравниваем с похожими машинами: та же модель, близкий год и пробег. Ниже обычной цены на 10% и больше — отмечаем красным. Сейчас таких {n}.", { n: fmt(st.low) })}</p>
        <Link href="/cars/?low=1&sort=deal" className="btn">{t("Смотреть выгодные")}</Link>
      </div>
      <MarketPlay />
    </section>
  );
  if (id === "check") return <CheckBanner />;
  if (id === "save") return (
    <section className="ban">
      <div className="ban-t">
        <p className="ban-h">{t("Сохраните поиск — новые машины покажем первыми")}</p>
        <p className="sm ban-p">{t("Выберите модель, год и цену в каталоге и нажмите «Сохранить». В «Поисках» будет видно, сколько появилось нового с прошлого раза.")}</p>
        <Link href="/cars/" className="btn">{t("Настроить поиск")}</Link>
      </div>
      <SavePlay />
    </section>
  );
  if (id === "one") return (
    <section className="ban">
      <div className="ban-t">
        <p className="ban-h">{t("Одна машина — одна карточка")}</p>
        <p className="sm ban-p">{t("Одну машину часто выкладывают сразу в нескольких местах. Мы склеиваем такие объявления и показываем, где она дешевле. Каналов и сайтов в ленте: {n}.", { n: fmt(st.sources) })}</p>
        <Link href="/cars/?age=1" className="btn">{t("Свежие за сутки")}</Link>
      </div>
      <div className="ban-art merge" aria-hidden>
        <span className="src">{Array.from({ length: Math.min(st.sources, 40) }, (_, k) => <i key={k} style={{ ["--c" as string]: k % 8 }} />)}</span>
        <Glyph name="right" s="md" />
        <span className="one"><i /></span>
      </div>
    </section>
  );
  if (id === "sell") return (
    <section className="ban">
      <div className="ban-t">
        <p className="ban-h">{t("Продаёте машину?")}</p>
        <p className="sm ban-p">{t("Подайте объявление бесплатно. Сразу видно, за сколько продают такие же, а ваше стоит выше собранных из каналов.")}</p>
        <div className="sl-row"><Link href="/sell/" className="btn">{t("Подать объявление")}</Link><Link href="/price/" className="btn ghost">{t("Узнать цену")}</Link></div>
      </div>
      <CarScene className="ban-sc" mode="lit" />
    </section>
  );
  return (
    <section className="ban inv">
      <div className="ban-t">
        <p className="ban-h">{t("Избранное и поиски — на всех устройствах")}</p>
        <p className="sm ban-p">{t("Один dot ID для notes, browser, avto и forms. dot.avto увидит вашу почту, а также имя, ник и фото, если вы их добавите.")}</p>
        <Link href="/login/?back=/" className="btn">{t("Войти с dot ID")}</Link>
      </div>
      <div className="ban-art sync" aria-hidden>
        <span className="dev phone"><Glyph name="heart" s="md" /></span>
        <span className="wire"><i /></span>
        <span className="dev desk"><Glyph name="heart" s="md" /></span>
      </div>
    </section>
  );
}

/** Шкала «дешевле рынка»: точка сама гуляет по шкале, а пальцем или мышью её можно вести. */
function MarketPlay() {
  const [ref, on] = useInView<HTMLDivElement>();
  const [tgt, setTgt] = useState(-0.2);
  const [pos, setPos] = useState(11);
  const [hand, setHand] = useState(false);
  useEffect(() => {
    if (!on || hand) return;
    const seq = [-0.2, 0, 0.18, -0.26, -0.04];
    let i = 0;
    setTgt(seq[0]);
    const t = setInterval(() => { i = (i + 1) % seq.length; setTgt(seq[i]); }, 2600);
    return () => clearInterval(t);
  }, [on, hand]);
  const want = Math.max(0, Math.min(23, Math.round(((tgt + 0.3) / 0.6) * 23)));
  useEffect(() => {
    if (pos === want) return;
    const t = setTimeout(() => setPos((p) => p + Math.sign(want - p)), hand ? 0 : 45);
    return () => clearTimeout(t);
  }, [pos, want, hand]);
  const d = (pos / 23) * 0.6 - 0.3;
  const pct = Math.round(Math.abs(d) * 100);
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHand(true);
    setTgt(((e.clientX - r.left) / r.width) * 0.6 - 0.3);
  };
  return (
    <div ref={ref} className="ban-art">
      <div className="mplay" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHand(false)}>
        <div className="dotbar" aria-hidden>{Array.from({ length: 24 }, (_, i) => <i key={i} className={i === pos ? (d <= LOW ? "now" : "me") : i === 11 || i === 12 ? "on" : ""} />)}</div>
      </div>
      <div className="ban-scale mono"><span>−30%</span><span>{t("рынок")}</span><span>+30%</span></div>
      <span className={`mk ${d <= LOW ? "low" : pct < 10 ? "mid" : ""}`}><i />{d <= LOW ? t("ниже рынка на {n}%", { n: pct }) : pct < 10 ? t("в рынке") : t("выше рынка на {n}%", { n: pct })}</span>
      <span className="sm dim">{t("Проведите по шкале — так отмечаем каждую машину")}</span>
    </div>
  );
}

/** Сохранённые поиски: счётчик новых машин тикает, колокольчик вздрагивает. */
function SavePlay() {
  const [ref, on] = useInView<HTMLDivElement>();
  const [n, setN] = useState(5);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setN((v) => (v >= 9 ? 3 : v + 1)), 2800);
    return () => clearInterval(t);
  }, [on]);
  return (
    <div ref={ref} className="ban-art">
      <div className="ban-mock">
        <span key={n} className="ring"><Glyph name="bell" s="lg" /></span>
        <div><b>{t("Cobalt · автомат")}</b><span className="sm dim">{t("2019–2022 · до 13 000 $")}</span></div>
        <span key={"n" + n} className="new-n">+{n}</span>
      </div>
      <div className="ban-mock ghost">
        <Glyph name="bell" s="lg" />
        <div><b>{t("Gentra · 3 позиция")}</b><span className="sm dim">{t("Ташкент · чистая краска")}</span></div>
        <span className="new-n">+2</span>
      </div>
    </div>
  );
}
