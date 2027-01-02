"use client";
// Ещё о цене: что даёт чистый окрас и где такие дешевле. Одно и то же — на странице машины и в калькуляторе.
import Link from "next/link";
import { useMemo } from "react";
import { type Car, fmt } from "@/lib/data";
import { t, tv } from "@/lib/i18n";
import { byRegion, cheaperIn, model, paintGap } from "@/lib/insight";
import { neat } from "@/lib/worth";
import { Glyph } from "../dots";

const pct = (x: number) => Math.round(Math.abs(x) * 100);

export function MorePrice({ c, items, cls }: { cls?: string; c: { mk: string; md: string; y: number | null; p: number; rg?: string | null; paint?: "clean" | "dyed" }; items: Car[] }) {
  const m = useMemo(() => model(items, c.mk, c.md), [items, c.mk, c.md]);
  if (m.n < 30 || !c.y) return null;
  const paint = paintGap(m), far = cheaperIn(m, c.rg ?? null);
  if (!paint && !far) return null;
  const sum = (part: number) => ({ n: pct(part), p: fmt(neat(c.p * part)) });
  return (
    <section className={cls}>
      <div className="sec-h"><h2 className="h2">{t("Ещё о цене")}</h2></div>
      <div className="panel mp">
      {paint && <p className="mp-r"><Glyph name="drop" s="sm" /><span>{t(c.paint === "clean" ? "Краска чистая: крашеные такие же дешевле примерно на {n}%, это около {p} $." : c.paint === "dyed" ? "Машина крашеная, а такие дешевле чистых примерно на {n}%. Это около {p} $, повод для торга."
        : "Спросите про окрас: крашеные дешевле чистых примерно на {n}%, это около {p} $.", sum(paint.part))}</span></p>}
      {far && <p className="mp-r"><Glyph name="pin" s="sm" /><span>{t("{rg}: такие дешевле примерно на {n}%, это около {p} $.", { rg: tv(far.rg), ...sum(far.part) })} <Link className="link" href={`/cars/?${new URLSearchParams({ mk: c.mk, md: c.md, rg: far.rg })}`}>{t("Посмотреть")}</Link></span></p>}
      </div>
    </section>);
}

/** Рынок модели: где дороже, где дешевле при одинаковых годе и пробеге. */
export function Regions({ mk, md, items }: { mk: string; md: string; items: Car[] }) {
  const rs = useMemo(() => byRegion(model(items, mk, md)), [items, mk, md]);
  if (rs.length < 3) return null;
  return (
    <section className="rgs">
      <div className="sec-h"><div className="sec-t"><h2 className="h2">{t("Цены по областям")}</h2><span className="sm dim">{t("При одинаковых годе и пробеге, по сравнению со всей страной")}</span></div></div>
      <div className="panel">{rs.map((r) => { const n = r.sure ? pct(r.part) : 0; return (
        <Link key={r.rg} href={`/cars/?${new URLSearchParams({ mk, md, rg: r.rg })}`}><span>{tv(r.rg)}</span><span className="xs dim">{t("{n} в продаже", { n: fmt(r.n) })}</span>
          <b className={n && r.part < 0 ? "acc" : ""}>{!n ? t("как везде") : t(r.part < 0 ? "дешевле на {n}%" : "дороже на {n}%", { n })}</b></Link>); })}</div>
    </section>);
}
