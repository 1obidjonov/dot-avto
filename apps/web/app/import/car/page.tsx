"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { hit } from "@/lib/hit";
import { Suspense, useEffect, useMemo, useState } from "react";
import { TRANS, fmt, fmtKm, plural } from "@/lib/data";
import { t } from "@/lib/i18n";
import { type IRow, loadPhotos, toCar, useImport } from "@/lib/import/feed";
import { BODY_L, COLOR_L, FUEL_L, FUEL_WHY, cityOf, iName, rangeOf, trimOf } from "@/lib/import/labels";
import { Glyph, type GlyphName, MarketBar } from "../../dots";
import { Reveal } from "../../field";
import { CarCard, HOT, MarketMark, Price } from "../../ui";
import { Actions, Back, BuyBar, Gallery, Viewed } from "../../car/parts";
import { CarSkeleton } from "../../car/skeleton";
import { Ask, Breakdown, Gone, Soon, arrives, range } from "../parts";

type Tile = [GlyphName, string, React.ReactNode, boolean?, string?];

function Page() {
  const id = Number(useSearchParams().get("id"));
  const feed = useImport();
  const c = feed?.byId.get(id);
  const [ph, setPh] = useState<string[] | null>(null), [ask, setAsk] = useState(false);
  const me = useMemo(() => (c && feed ? toCar(c, feed.data.photos) : null), [c, feed]);
  useEffect(() => { setPh(null); if (c && feed) loadPhotos(c.id, feed.data.photos).then((a) => setPh(a.length ? a : c.ph ? [feed.data.photos + c.ph] : [])); }, [c, feed]);
  useEffect(() => { if (c) hit("car", -Math.abs(c.id)); }, [c]);
  useEffect(() => { if (c) document.title = `${iName(c)} ${c.y} — ${fmt(c.k.total)} $ · dot.avto`; }, [c]);

  if (feed === null) return <Soon />;
  if (feed === undefined || (c && !ph)) return <CarSkeleton ratio="3 / 2" />;
  if (!c || !me) return <Gone />;

  const { rates } = feed.data, m = me.m ?? null;
  const name = iName(c), r = rangeOf(c), rs = range(c);
  const tiles = ([
    ["cal", "год", c.y, true, [c.my && c.my < c.y && t("модельный год {y}", { y: c.my }), c.reg && t("регистрация {d}", { d: c.reg.split("-").reverse().slice(1).join(".") })].filter(Boolean).join(", ") || undefined],
    ["gauge", "пробег", fmt(c.km), true, t("км")],
    ["fuel", "двигатель", FUEL_L[c.f], false, c.cc ? `${(c.cc / 1000).toFixed(1).replace(".", ",")} ${t("л")}` : undefined],
    r && ["drive", "запас хода", rs, false, t("на деле около {n} км", { n: fmt(r.real.max) })],
    c.at && ["gear", "коробка", TRANS[c.at === "auto" ? "automatic" : "manual"]],
    c.b && ["car", "кузов", BODY_L[c.b]],
    c.cl && ["color", "цвет", COLOR_L[c.cl]],
    c.st && ["user", "мест", c.st, true],
    c.ct && ["pin", "сейчас в городе", cityOf(c.ct), false, t("Китай")],
  ] as (Tile | undefined)[]).filter(Boolean) as Tile[];
  const same = feed.items.filter((x) => x.id !== c.id && x.f === c.f);
  const near = (x: IRow) => (x.mk === c.mk && x.md === c.md ? 0 : x.b === c.b ? 1 : 2) + Math.abs(x.k.total - c.k.total) / c.k.total;
  const similar = same.sort((a, b) => near(a) - near(b)).slice(0, 8);

  return (
    <main className="wrap">
      <Viewed c={me} />
      <div className="crumbs"><Back href="/import/" /><span className="sm dim">{t("Номер {n}", { n: c.id })}</span></div>
      <div className="cp">
        <div className="c-gal"><Gallery photos={ph!} alt={`${name} ${c.y}`} ratio="3 / 2" /></div>
        <div className="c-side">
          <section className={`panel pc ${m && m.diff <= HOT ? "glow once lit" : ""}`} id="price-card">
            <div className="hd"><h1 className="c-name">{name}</h1><span className="sm dim">{[c.y, fmtKm(c.km), trimOf(c)].filter(Boolean).join(" · ")}</span></div>
            <Price p={c.k.total} rate={rates.usdUzs} big />
            <ul className="pts"><li><Glyph name="check" s="xs" />{t("Под ключ: доставка и растаможка уже в цене")}</li><li><Glyph name="cal" s="xs" />{t("Приедет {d}", { d: arrives(rates.days) })}</li></ul>
            <Actions c={me} title={`${name} ${c.y}`} main={<button className="btn" onClick={() => setAsk(true)}>{t("Оставить заявку")}</button>} />
            <Ask c={c} photos={feed.data.photos} days={rates.days} tg={feed.data.tg} phone={feed.data.phone} open={ask} setOpen={setAsk} />
            {m && (
              <div className="mkt">
                <div className="verdict"><MarketMark m={m} /><span className="mono dim">{t("обычно {p} $", { p: fmt(m.median) })}</span></div>
                <MarketBar diff={m.diff} run />
                <span className="xs dim">{t("Сравнили с {n} {u} в Узбекистане.", { n: m.count, u: plural(m.count, "объявлением", "объявлениями", "объявлениями") })}</span>
              </div>)}
          </section>
          <section className="panel ibox" aria-label={t("Как сложилась цена")}>
            <h2 className="title">{t("Как сложилась цена")}</h2>
            <Breakdown k={c.k} rates={rates} />
            <p className="xs dim">{c.k.guessed && `${t("Объём двигателя не указан, посчитали как для 2,0 л.")} `}{t("Расчёт предварительный, точную сумму определит таможня.")} <Link className="link" href={`/import/calc/?p=${c.k.car}&f=${c.f}&cc=${c.k.cc}&a=${c.k.age}`}>{t("Калькулятор")}</Link></p>
          </section>
        </div>
        <div className="c-body">
          <Reveal><section aria-label={t("Характеристики")}><div className="sec-h"><h2 className="h2">{t("Характеристики")}</h2></div>
            <div className="specs">{tiles.map(([g, k, v, pix, sub], i) => <div key={k} className="spec-t" style={{ ["--i" as string]: i }}><Glyph name={g} s="md" /><span className="k">{t(k)}</span><span className={`v ${pix ? "pix" : ""}`}>{v}</span>{sub && <span className="sub">{sub}</span>}</div>)}</div></section></Reveal>
          <section className="panel safe"><Glyph name="engine" s="sm" /><div style={{ display: "grid", gap: 6 }}><b style={{ fontWeight: 500 }}>{t("Что за двигатель: {f}", { f: FUEL_L[c.f] })}</b><span className="sm dim">{FUEL_WHY[c.f]}</span></div></section>
          <section className="panel safe"><Glyph name="lock" s="sm" /><div style={{ display: "grid", gap: 6 }}><b style={{ fontWeight: 500 }}>{t("Перед оплатой запросите отчёт")}</b><span className="sm dim">{t("По запросу поставщик присылает полную информацию о машине: осмотр, кузов, историю. Для электромобиля спросите состояние батареи.")}</span></div></section>
        </div>
      </div>
      {similar.length > 0 && <section aria-label={t("Похожие машины")}><div className="sec-h"><h2 className="h2">{t("Похожие машины")}</h2></div><div className="hscroll">{similar.map((x, i) => { const y = toCar(x, feed.data.photos); return <CarCard key={x.id} c={y} m={y.m ?? null} rate={rates.usdUzs} i={i} />; })}</div></section>}
      <BuyBar c={me} rate={rates.usdUzs} onAsk={() => setAsk(true)} note={t("под ключ")} />
    </main>);
}

export default function P() { return <Suspense fallback={<CarSkeleton ratio="3 / 2" />}><Page /></Suspense>; }
