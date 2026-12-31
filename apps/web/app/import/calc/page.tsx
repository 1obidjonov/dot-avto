"use client";
// Калькулятор растаможки: те же ставки, что и в ценах каталога (lib/import/customs.ts).
import Link from "next/link";
import { useEffect, useState } from "react";
import { fmt } from "@/lib/data";
import { t } from "@/lib/i18n";
import { type AgeGroup, type Engine, calcCustoms } from "@/lib/import/customs";
import { useImport } from "@/lib/import/feed";
import { AGE_L, FUELS, FUEL_L } from "@/lib/import/labels";
import { DotLoader, Glyph } from "../../dots";
import { Breakdown, Soon } from "../parts";

export default function Calc() {
  const feed = useImport();
  const [p, setP] = useState("15000"), [cc, setCc] = useState("1500"), [dl, setDl] = useState("");
  const [f, setF] = useState<Engine>("ev"), [a, setA] = useState<AgeGroup>("1to3");
  useEffect(() => {
    const q = new URLSearchParams(location.search), n = (k: string) => q.get(k)?.replace(/\D/g, "").slice(0, 7);
    if (n("p")) setP(n("p")!);
    if (Number(n("cc"))) setCc(n("cc")!);
    if (FUELS.includes(q.get("f") as Engine)) setF(q.get("f") as Engine);
    if (["new", "1to3", "3to7"].includes(q.get("a") ?? "")) setA(q.get("a") as AgeGroup);
  }, []);
  if (feed === null) return <Soon />;
  const rates = feed?.data.rates;
  const k = rates && (() => {
    const car = Number(p) || 0, delivery = dl === "" ? rates.delivery : Number(dl), x = calcCustoms({ priceUsd: car, deliveryUsd: delivery, engine: f, engineCc: Number(cc) || 0, age: a }, rates);
    const [duty, vat, util, clearanceFee] = [x.duty, x.vat, x.util, x.clearanceFee].map(Math.round), payments = duty + vat + util + clearanceFee;
    return { ...x, duty, vat, util, clearanceFee, payments, total: car + delivery + payments, car, delivery, age: a, cc: Number(cc) || 0, guessed: false };
  })();
  const inp = (l: string, v: string, on: (s: string) => void, ph = "") => <label className="fg"><span className="lbl">{l}</span><input className="inp tnum" inputMode="numeric" value={v} placeholder={ph} onChange={(e) => on(e.target.value.replace(/\D/g, "").slice(0, 7))} /></label>;
  return (
    <main className="wrap">
      <div className="crumbs"><Link href="/import/" className="link"><Glyph name="left" s="sm" /> {t("Машины из Китая")}</Link></div>
      <section className="cat-head" style={{ paddingTop: 0 }}><div className="sec-t"><h1 className="display">{t("Калькулятор растаможки")}</h1><p className="dim imp-lead">{t("Сколько стоит ввезти машину из Китая в Узбекистан: пошлина, НДС и сборы.")}</p></div></section>
      <div className="icalc">
        <section className="panel fl">
          {inp(t("цена машины, $"), p, setP)}
          {inp(t("доставка до Ташкента, $"), dl, setDl, rates ? String(rates.delivery) : "")}
          <div className="fg"><span className="lbl">{t("двигатель")}</span><div className="chips">{FUELS.map((x) => <button key={x} aria-pressed={f === x} className={`chip ${f === x ? "on" : ""}`} onClick={() => setF(x)}>{FUEL_L[x]}</button>)}</div></div>
          {f !== "ev" && inp(t("объём двигателя, см³"), cc, setCc)}
          <div className="fg"><span className="lbl">{t("возраст на день прибытия")}</span><div className="chips">{(["new", "1to3", "3to7"] as const).map((x) => <button key={x} aria-pressed={a === x} className={`chip ${a === x ? "on" : ""}`} onClick={() => setA(x)}>{AGE_L[x]}</button>)}</div></div>
        </section>
        <section>{k && rates ? <><div className="panel"><Breakdown k={k} rates={rates} /></div><p className="sm dim">{t("Курс ЦБ: 1 $ = {n} сум", { n: fmt(rates.usdUzs) })} · {t("БРВ {n} сум", { n: fmt(rates.brvUzs) })}</p></> : <DotLoader />}</section>
      </div>
      <section className="panel safe" style={{ marginTop: 24 }}><Glyph name="doc" s="sm" /><div className="sm dim" style={{ display: "grid", gap: 8 }}>
        <b style={{ fontWeight: 500, color: "var(--fg)" }}>{t("Откуда ставки")}</b>
        <span>{t("Пошлина. Электромобиль: 0%. Гибрид: 15% до года, 30% старше. Бензин и дизель: процент от стоимости и доплата за объём, больше с возрастом.")} <a className="link" href="https://lex.uz/ru/docs/3802366" target="_blank" rel="noopener">{t("Постановление ПП-3818")}</a></span>
        <span>{t("Утилизационный сбор. Зависит от объёма двигателя и от того, прошло ли три года с выпуска.")} <a className="link" href="https://lex.uz/ru/docs/4848953" target="_blank" rel="noopener">{t("Размеры сбора")}</a></span>
        <span>{t("НДС 12% берётся со стоимости машины вместе с доставкой и пошлиной.")} <a className="link" href="https://lex.uz/ru/docs/4674893" target="_blank" rel="noopener">{t("Налоговый кодекс, статья 254")}</a></span>
        <span>{t("Расчёт верен, если происхождение машины подтверждено. Без этого таможня добавит от 5 до 20% стоимости.")} <a className="link" href="https://lex.uz/ru/docs/2876352" target="_blank" rel="noopener">{t("Таможенный кодекс, статья 300¹")}</a></span>
        <span>{t("В декабре 2026 объявили об отмене утилизационного сбора на электромобили и гибриды до 20 000 $. Когда она заработает, обновим расчёт.")}</span>
        <span>{t("Ставки на декабрь 2026. Точную сумму определит таможня.")}</span></div></section>
    </main>);
}
