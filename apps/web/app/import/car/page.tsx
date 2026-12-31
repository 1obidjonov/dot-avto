"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { TRANS, fmt, fmtKm, plural } from "@/lib/data";
import { t } from "@/lib/i18n";
import { type IRow, loadPhotos, useImport } from "@/lib/import/feed";
import { BODY_L, COLOR_L, FUEL_L, FUEL_WHY, iName, rangeOf } from "@/lib/import/labels";
import { Glyph, type GlyphName } from "../../dots";
import { Price } from "../../ui";
import { Gallery } from "../../car/parts";
import { CarSkeleton } from "../../car/skeleton";
import { Ask, Breakdown, ImportCard, Soon, Versus, range } from "../parts";

type Tile = [GlyphName, string, React.ReactNode, boolean?, string?];

function Page() {
  const id = Number(useSearchParams().get("id"));
  const feed = useImport();
  const c = feed?.byId.get(id);
  const [ph, setPh] = useState<string[] | null>(null);
  useEffect(() => { setPh(null); if (c && feed) loadPhotos(c.id, feed.data.photos).then((a) => setPh(a.length ? a : c.ph ? [feed.data.photos + c.ph] : [])); }, [c, feed]);
  useEffect(() => { if (c) document.title = `${iName(c)} ${c.y} — ${fmt(c.k.total)} $ · dot.avto`; }, [c]);

  if (feed === null) return <Soon />;
  if (feed === undefined || (c && !ph)) return <CarSkeleton />;
  if (!c) return (
    <main className="wrap" style={{ maxWidth: 560 }}><section className="blank" style={{ marginTop: 32 }}><Glyph name="car" s="xl" />
      <p className="title" style={{ margin: 0 }}>{t("Эту машину уже продали")}</p><Link href="/import/" className="btn">{t("Машины из Китая")}</Link></section></main>);

  const { rates, photos } = feed.data;
  const name = iName(c), r = rangeOf(c), rs = range(c);
  const tiles = ([
    ["cal", "год", c.y, true, c.reg ? t("регистрация {d}", { d: c.reg.split("-").reverse().slice(1).join(".") }) : undefined],
    ["gauge", "пробег", fmt(c.km), true, t("км")],
    ["fuel", "двигатель", FUEL_L[c.f], false, c.cc ? `${(c.cc / 1000).toFixed(1)} ${t("л")}` : undefined],
    r && ["drive", "запас хода", rs, false, t("на деле около {n} км", { n: fmt(r.real.max) })],
    c.at && ["gear", "коробка", TRANS[c.at === "auto" ? "automatic" : "manual"]],
    c.b && ["car", "кузов", BODY_L[c.b]],
    c.cl && ["color", "цвет", COLOR_L[c.cl]],
    c.st && ["user", "мест", c.st, true],
    c.ct && ["pin", "сейчас в городе", c.ct, false, t("Китай")],
  ] as (Tile | undefined)[]).filter(Boolean) as Tile[];
  const same = feed.items.filter((x) => x.id !== c.id && x.f === c.f);
  const near = (x: IRow) => (x.mk === c.mk && x.md === c.md ? 0 : x.b === c.b ? 1 : 2) + Math.abs(x.k.total - c.k.total) / c.k.total;
  const similar = same.sort((a, b) => near(a) - near(b)).slice(0, 8);

  return (
    <main className="wrap">
      <div className="crumbs"><Link href="/import/" className="link" onClick={(e) => { if (history.length > 1) { e.preventDefault(); history.back(); } }}><Glyph name="left" s="sm" /> {t("Машины из Китая")}</Link><span className="sm dim">{t("Номер {n}", { n: c.id })}</span></div>
      <div className="cp">
        <div className="c-gal"><Gallery photos={ph!} alt={`${name} ${c.y}`} /></div>
        <section className="panel pc c-price">
          <div className="hd"><h1 className="c-name">{name}</h1><span className="sm dim">{[c.y, fmtKm(c.km), c.tr].filter(Boolean).join(" · ")}</span></div>
          <Price p={c.k.total} rate={rates.usdUzs} big />
          <span className="sm dim">{t("Под ключ в Ташкенте: машина, доставка и растаможка. Предварительный расчёт.")}</span>
          <Ask code={c.id} label={t("Узнать о машине")} text={t("Здравствуйте! Интересует {car}, номер {n}", { car: `${name} ${c.y}`, n: c.id })} />
          {c.diff != null && <div className="mkt"><div className="verdict"><Versus diff={c.diff} all /></div>
            <span className="sm dim">{t("Такие в Узбекистане просят около {p} $ — по {n} {u}.", { p: fmt(c.mkt![0]), n: c.mkt![1], u: plural(c.mkt![1], "объявлению", "объявлениям", "объявлениям") })}</span></div>}
        </section>
        <div className="c-body">
          <section><div className="sec-h"><div className="sec-t"><h2 className="h2">{t("Как сложилась цена")}</h2><span className="sm dim">{t("Курс ЦБ: 1 $ = {n} сум", { n: fmt(rates.usdUzs) })}</span></div>
            <Link className="link" href={`/import/calc/?p=${c.k.car}&f=${c.f}&cc=${c.k.cc}&a=${c.k.age}`}>{t("Открыть в калькуляторе")}</Link></div>
            <Breakdown k={c.k} rates={rates} />
            <p className="sm dim">{c.k.guessed && `${t("Объём двигателя не указан, посчитали как для 2,0 л.")} `}{t("Отдельно оплачиваются брокер, сертификация, постановка на учёт и номера. Стоимость таможня определяет сама, точная сумма может отличаться.")}</p></section>
          <section aria-label={t("Характеристики")}><div className="sec-h"><h2 className="h2">{t("Характеристики")}</h2></div>
            <div className="specs">{tiles.map(([g, k, v, pix, sub], i) => <div key={k} className="spec-t" style={{ ["--i" as string]: i }}><Glyph name={g} s="md" /><span className="k">{t(k)}</span><span className={`v ${pix ? "pix" : ""}`}>{v}</span>{sub && <span className="sub">{sub}</span>}</div>)}</div></section>
          <section className="panel safe"><Glyph name="engine" s="sm" /><div style={{ display: "grid", gap: 6 }}><b style={{ fontWeight: 500 }}>{t("Что за двигатель: {f}", { f: FUEL_L[c.f] })}</b><span className="sm dim">{FUEL_WHY[c.f]}</span></div></section>
          <section className="panel safe"><Glyph name="lock" s="sm" /><div style={{ display: "grid", gap: 6 }}><b style={{ fontWeight: 500 }}>{t("Перед оплатой запросите отчёт")}</b><span className="sm dim">{t("По запросу поставщик присылает полную информацию о машине: осмотр, кузов, историю. Для электромобиля спросите состояние батареи.")}</span></div></section>
        </div>
      </div>
      {similar.length > 0 && <section><div className="sec-h"><h2 className="h2">{t("Похожие машины")}</h2></div><div className="hscroll">{similar.map((x, i) => <ImportCard key={x.id} c={x} base={photos} rate={rates.usdUzs} i={i} />)}</div></section>}
    </main>);
}

export default function P() { return <Suspense fallback={<CarSkeleton />}><Page /></Suspense>; }
