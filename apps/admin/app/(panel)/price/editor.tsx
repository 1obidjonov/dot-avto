"use client";
// Наценка с пересчётом на живых машинах до сохранения.
import { useMemo, useState } from "react";
import { type ICar, type Rates, turnkey } from "@/lib/import/types.ts";
import { FUEL, n, usd } from "../../../lib/labels";
import { type Markup, type Rule, carPrice } from "../../../lib/markup";
import { saveMarkup } from "../../actions";
import type { Res } from "../../ui";

type Item = Pick<ICar, "mk" | "md" | "y" | "my" | "reg" | "f" | "cc"> & { cost: number; own: number | null; mkt: number | null };
type Draft = { brand: string; fuel: string; min: string; max: string; pct: string; fixed: string };
const blank: Draft = { brand: "", fuel: "", min: "", max: "", pct: "", fixed: "" };
const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));
const med = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);

function stats(items: Item[], m: Markup, r: Rates) {
  const rows = items.map((c) => { const p = c.own ?? carPrice(c.cost, { brand: c.mk, fuel: c.f }, m); return { earn: p - c.cost, total: turnkey({ ...c, p }, r).total, mkt: c.mkt }; });
  const cmp = rows.filter((x) => x.mkt && x.total / x.mkt > 0.55);
  return { total: med(rows.map((x) => x.total)), earn: med(rows.map((x) => x.earn)), low: cmp.filter((x) => x.total <= x.mkt! * 0.95).length, cmp: cmp.length };
}
export function Editor({ items, rates, now }: { items: Item[]; rates: Rates; now: Markup | null }) {
  const [def, setDef] = useState(now ? String(now.default) : "");
  const [rules, setRules] = useState<Draft[]>(() => (now?.rules ?? []).map((r) => ({ brand: r.brand ?? "", fuel: r.fuel ?? "", min: String(r.min ?? ""), max: String(r.max ?? ""), pct: String(r.pct), fixed: String(r.fixed ?? "") })));
  const [res, setRes] = useState<Res>({}), [busy, setBusy] = useState(false);
  const brands = useMemo(() => [...new Set(items.map((c) => c.mk))].sort(), [items]);
  const m = useMemo<Markup | null>(() => {
    const ok = (s: string) => s.trim() !== "" && num(s) >= 0 && num(s) <= 100, opt = (s: string) => s.trim() === "" || num(s) >= 0;
    if (!ok(def) || rules.some((r) => !ok(r.pct) || !opt(r.min) || !opt(r.max) || !opt(r.fixed))) return null;
    return { default: num(def), rules: rules.map((r): Rule => ({ pct: num(r.pct), ...(r.brand && { brand: r.brand }), ...(r.fuel && { fuel: r.fuel }), ...(r.min.trim() && { min: num(r.min) }), ...(r.max.trim() && { max: num(r.max) }), ...(r.fixed.trim() && { fixed: num(r.fixed) }) })) };
  }, [def, rules]);
  const was = useMemo(() => (now ? stats(items, now, rates) : null), [items, now, rates]), will = useMemo(() => (m ? stats(items, m, rates) : null), [items, m, rates]);
  const set = (i: number, p: Partial<Draft>) => { setRes({}); setRules(rules.map((r, j) => (j === i ? { ...r, ...p } : r))); };
  const inp = (i: number, k: keyof Draft, l: string, ph = "") => <label className="f"><span>{l}</span><input className="inp tnum" inputMode="decimal" value={rules[i][k]} placeholder={ph} onChange={(e) => set(i, { [k]: e.target.value })} /></label>;
  const save = async () => { if (!m) return; setBusy(true); setRes(await saveMarkup(JSON.stringify(m)).catch(() => ({ error: "Нет связи с сервером" }))); setBusy(false); };
  const line = (l: string, k: "total" | "earn", ) => <div><span className="k">{l}</span><span className="v tnum">{was && will && was[k] !== will[k] && <span className="dim">{usd(was[k])} → </span>}{will ? usd(will[k]) : "—"}</span></div>;
  return (
    <div className="a-two"><section className="panel a-f">
      <label className="f" style={{ maxWidth: 220 }}><span>Общая наценка, %</span><input className="inp tnum" inputMode="decimal" value={def} placeholder="15" onChange={(e) => { setRes({}); setDef(e.target.value); }} /></label>
      <div><h2 className="h2">Правила</h2><p className="sm dim" style={{ margin: "6px 0 12px" }}>Если подходит несколько, побеждает самое точное: марка важнее двигателя, двигатель важнее цены.</p>
        {rules.map((r, i) => <div key={i} className="a-rule">
          <label className="f"><span>Марка</span><select className="inp" value={r.brand} onChange={(e) => set(i, { brand: e.target.value })}><option value="">любая</option>{r.brand && !brands.includes(r.brand) && <option>{r.brand}</option>}{brands.map((b) => <option key={b}>{b}</option>)}</select></label>
          <label className="f"><span>Двигатель</span><select className="inp" value={r.fuel} onChange={(e) => set(i, { fuel: e.target.value })}><option value="">любой</option>{Object.entries(FUEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {inp(i, "min", "Закупка от, $")}{inp(i, "max", "до, $")}<span />
          {inp(i, "pct", "Наценка, %", "10")}{inp(i, "fixed", "Плюс, $", "0")}
          <button className="btn ghost sm" style={{ alignSelf: "end" }} onClick={() => { setRes({}); setRules(rules.filter((_, j) => j !== i)); }}>Убрать</button></div>)}
        <button className="btn ghost sm" onClick={() => setRules([...rules, blank])}>Добавить правило</button></div>
      <div className="a-row"><button className="btn" disabled={!m || busy} onClick={save}>{busy ? "Сохраняем" : "Сохранить наценку"}</button>
        {res.error ? <span className="a-msg err" role="alert">{res.error}</span> : res.ok ? <span className="a-msg dim" role="status">{res.ok}</span> : !m && def && <span className="a-msg err">Проценты: числа от 0 до 100</span>}</div></section>
      <section className="panel"><h2 className="h2">Что получится</h2><p className="sm dim" style={{ margin: "6px 0 8px" }}>По машинам в каталоге: {n(items.length)}.</p><div className="a-kv">
        {line("Обычная цена под ключ", "total")}{line("Обычный заработок с машины", "earn")}
        <div><span className="k">Дешевле нашего рынка</span><span className="v tnum">{was && will && was.low !== will.low && <span className="dim">{was.low} → </span>}{will ? `${will.low} из ${will.cmp}` : "—"}</span></div></div>
        <p className="xs dim">«Обычная» значит медиана: половина машин дороже, половина дешевле. С рынком сравниваем только машины, похожих на которые у нас хватает.</p></section></div>);
}
