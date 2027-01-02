"use client";
// Наценка: ползунок и правила, рядом сразу видно, что будет с ценами. До «Сохранить» на сайте ничего не меняется.
import { useDeferredValue, useMemo, useState } from "react";
import { DotShare, Glyph } from "@/app/dots";
import { type ICar, type Rates, turnkey } from "@/lib/import/types.ts";
import { FUEL, LOW, n, pl, usd } from "../../../../lib/labels";
import { type Markup, type Rule, carPrice, ruleFor } from "../../../../lib/markup";
import { saveMarkup } from "../../../actions";
import { Pick, Range, SaveBar, toNum, useSend } from "../../../ui";

type Item = { id: number; t: string; ph: string; mk: string; cost: number; own: number | null; mkt: number | null } & globalThis.Pick<ICar, "y" | "my" | "reg" | "f" | "cc">;
type Draft = { k: number; brand: string; fuel: string; min: string; max: string; pct: string; fixed: string };
/** База возвращает ключи в своём порядке: сравниваем по значениям. */
const same = (m: Markup | null) => m && JSON.stringify([m.default, m.rules.map((r) => [r.brand, r.fuel, r.min, r.max, r.pct, r.fixed])]);
const str = (v?: number) => (v == null ? "" : String(v).replace(".", ","));
const med = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);
const priceOf = (c: Item, m: Markup) => c.own ?? carPrice(c.cost, { brand: c.mk, fuel: c.f }, m);
function stats(items: Item[], m: Markup, r: Rates) {
  const rows = items.map((c) => { const p = priceOf(c, m); return { earn: p - c.cost, total: turnkey({ ...c, p }, r).total, mkt: c.mkt }; }), cmp = rows.filter((x) => x.mkt && x.total / x.mkt > 0.55);
  return { total: med(rows.map((x) => x.total)), earn: med(rows.map((x) => x.earn)), low: cmp.filter((x) => x.total / x.mkt! - 1 <= LOW).length, cmp: cmp.length };
}
export function Editor({ items, rates, now, ready }: { items: Item[]; rates: Rates; now: Markup | null; ready: boolean }) {
  const first = () => ({ def: str(now?.default ?? 15), rules: (now?.rules ?? []).map((r, k): Draft => ({ k, brand: r.brand ?? "", fuel: r.fuel ?? "", min: str(r.min), max: str(r.max), pct: str(r.pct), fixed: str(r.fixed) })) });
  const [d, setD] = useState(first), [send, busy] = useSend(), brands = useMemo(() => [...new Set(items.map((c) => c.mk))].sort(), [items]);
  const ok = (s: string) => toNum(s) >= 0 && toNum(s) <= 100, opt = (s: string) => !s.trim() || toNum(s) >= 0;
  const good = (r: Draft) => ok(r.pct) && opt(r.min) && opt(r.max) && opt(r.fixed) && !(toNum(r.max) <= toNum(r.min));
  const rule = (r: Draft): Rule => ({ ...(r.brand && { brand: r.brand }), ...(r.fuel && { fuel: r.fuel }), ...(toNum(r.min) > 0 && { min: toNum(r.min) }), ...(toNum(r.max) > 0 && { max: toNum(r.max) }), pct: toNum(r.pct), ...(toNum(r.fixed) > 0 && { fixed: toNum(r.fixed) }) });
  // недописанное правило в расчёте справа не участвует, но сохранить с ним нельзя
  const draft = useMemo(() => (ok(d.def) ? { default: toNum(d.def), rules: d.rules.filter(good).map(rule) } : null), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = draft && d.rules.every(good) ? draft : null;
  const slow = useDeferredValue(draft), was = useMemo(() => (now ? stats(items, now, rates) : null), [items, now, rates]), will = useMemo(() => (slow ? stats(items, slow, rates) : null), [items, slow, rates]);
  const hits = useMemo(() => { const h = new Map<Rule, number>(); if (slow) for (const c of items) { if (c.own != null) continue; const r = ruleFor(c.cost, { brand: c.mk, fuel: c.f }, slow); if (r) h.set(r, (h.get(r) ?? 0) + 1); } let i = 0; return d.rules.map((r) => (good(r) && slow ? h.get(slow.rules[i++]) ?? 0 : null)); }, [items, slow]); // eslint-disable-line react-hooks/exhaustive-deps
  // по одной машине из дешёвых, средних и дорогих: на них видно разницу
  const eg = useMemo(() => { const a = items.filter((c) => c.own == null).sort((x, y) => x.cost - y.cost); return a.length > 8 ? [0.12, 0.4, 0.68, 0.92].map((q) => a[Math.floor(a.length * q)]) : a.slice(0, 4); }, [items]);
  const dirty = same(m) !== same(now), set = (i: number, p: Partial<Draft>) => setD({ ...d, rules: d.rules.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const field = (i: number, k: "min" | "max" | "pct" | "fixed", l: string, good: boolean) => <label className={`fld ${good ? "" : "err"}`}><span>{l}</span><input className="tnum" inputMode="decimal" value={d.rules[i][k]} placeholder={k === "pct" ? "" : k === "fixed" ? "0" : "любая"} autoFocus={k === "pct" && !d.rules[i].pct} onChange={(e) => set(i, { [k]: e.target.value })} /></label>;
  const line = (l: string, k: "total" | "earn") => <div><dt>{l}</dt><dd>{was && will && was[k] !== will[k] && <s>{usd(was[k])}</s>}{will ? usd(will[k]) : "—"}</dd></div>;
  return <>
    <header className="a-hero"><h1 className="display">Наценка</h1></header>
    <div className="a-split"><div className="a-col">
      <section className="pm"><label className={`pm-n ${ok(d.def) ? "" : "err"}`}><input inputMode="decimal" aria-label="Общая наценка, %" value={d.def} style={{ width: `${Math.max(1, d.def.length)}ch` }} maxLength={5} onChange={(e) => setD({ ...d, def: e.target.value })} /><span>%</span></label>
        <Range label="Общая наценка" v={Math.min(40, toNum(d.def) || 0)} set={(v) => setD({ ...d, def: str(v) })} min={0} max={40} step={0.5} mark={now?.default} />
        <p className="dim">{ok(d.def) ? "К закупочной цене каждой машины, если для неё нет правила ниже." : "Процент: число от 0 до 100."}</p></section>
      <section className="pm-r"><h2 className="h2">Правила</h2><p className="dim sm">Для машины работает одно, самое точное: марка важнее двигателя, двигатель важнее цены.</p>
        {d.rules.map((r, i) => <article key={r.k}><div className="a-row"><Pick label="Марка" value={r.brand} set={(brand) => set(i, { brand })} opts={[["", "Любая марка"], ...(r.brand && !brands.includes(r.brand) ? [[r.brand, r.brand] as [string, string]] : []), ...brands.map((b) => [b, b] as [string, string])]} /><Pick label="Двигатель" value={r.fuel} set={(fuel) => set(i, { fuel })} opts={[["", "Любой двигатель"], ...Object.entries(FUEL)]} />
          <button className="ibtn" aria-label="Убрать правило" data-tip="Убрать правило" onClick={() => setD({ ...d, rules: d.rules.filter((_, j) => j !== i) })}><Glyph name="x" s="sm" /></button></div>
          <div className="pm-g">{field(i, "pct", "Наценка, %", ok(r.pct))}{field(i, "fixed", "И ещё, $", opt(r.fixed))}{field(i, "min", "Закупка от, $", opt(r.min))}{field(i, "max", "до, $", opt(r.max) && !(toNum(r.max) <= toNum(r.min)))}</div>
          <p className={`sm ${hits[i] === 0 ? "acc" : "dim"}`}>{!ok(r.pct) ? "Впишите процент, и правило заработает." : hits[i] == null ? "" : hits[i] ? `Работает для ${n(hits[i]!)} ${pl(hits[i]!, "машины", "машин", "машин")}.` : "Сейчас ни одна машина не подходит, или её забирает более точное правило."}</p></article>)}
        <button className="btn sm ghost" onClick={() => setD({ ...d, rules: [...d.rules, { k: Date.now(), brand: "", fuel: "", min: "", max: "", pct: "", fixed: "" }] })}>Добавить правило</button></section></div>
      <aside className="a-aside"><section className="pm-e"><h2 className="h2">Что будет с ценами</h2>
        {!ready || !items.length ? <p className="dim">Посчитаем, когда загрузятся машины.</p> : <>
          <dl className="a-kv">{line("Обычная цена под ключ", "total")}{line("Обычный заработок", "earn")}<div><dt>Дешевле рынка здесь</dt><dd>{was && will && was.low !== will.low && <s>{n(was.low)}</s>}{will ? `${n(will.low)} из ${n(will.cmp)}` : "—"}</dd></div></dl>
          {will && will.cmp > 0 && <DotShare n={72} parts={[{ v: will.low, tone: "r" }, { v: will.cmp - will.low, tone: "d" }]} />}
          <div className="pm-x">{eg.map((c) => { const a = now && turnkey({ ...c, p: priceOf(c, now) }, rates).total, b = slow && turnkey({ ...c, p: priceOf(c, slow) }, rates).total; return <div key={c.id}><img src={c.ph} alt="" loading="lazy" referrerPolicy="no-referrer" /><span>{c.t}<small>{b ? `заработок ${usd(priceOf(c, slow!) - c.cost)}` : ""}</small></span><b>{a && b && a !== b ? <s>{usd(a)}</s> : null}{b ? usd(b) : "—"}</b></div>; })}</div></>}
      </section></aside></div>
    <SaveBar show={dirty} text={m ? (now ? "Цены на сайте пока прежние" : "Наценка ещё не сохранена") : "Проверьте числа, отмеченные красным"} bad={!m} busy={busy} onReset={() => setD(first())} onSave={() => m && send(() => saveMarkup(JSON.stringify(m)))} /></>;
}
