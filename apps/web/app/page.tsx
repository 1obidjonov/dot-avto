"use client";
import { useEffect, useMemo, useState } from "react";
import { type Car, type Data, FUEL, TRANS, ageDays, ago, fmt, marketIndex } from "@/lib/data";
import { type Dict, dropTokens, parseQuery, restScore } from "@/lib/search";
import { CarCard } from "./ui";

type F = { q: string; mk: string; md: string; yFrom: string; yTo: string; pFrom: string; pTo: string; kmTo: string;
  rg: string; f: string; tr: string; age: string; low: boolean; sort: string };
const EMPTY: F = { q: "", mk: "", md: "", yFrom: "", yTo: "", pFrom: "", pTo: "", kmTo: "", rg: "", f: "", tr: "", age: "", low: false, sort: "new" };
const AGES: [string, string][] = [["1", "за сутки"], ["3", "за 3 дня"], ["7", "за неделю"], ["30", "за месяц"]];
const PAGE = 48;

const uniq = (xs: (string | null)[]) => [...new Set(xs.filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "ru"));
const num = (s: string) => (s ? Number(s.replace(/\s/g, "")) : null);

export default function Feed() {
  const [data, setData] = useState<Data | null>(null);
  const [dict, setDict] = useState<Dict | null>(null);
  const [f, setF] = useState<F>(EMPTY);
  const [limit, setLimit] = useState(PAGE);
  const set = (p: Partial<F>) => { setF((o) => ({ ...o, ...p })); setLimit(PAGE); };

  useEffect(() => {
    fetch("/data/listings.json").then((r) => r.json()).then(setData);
    fetch("/data/search.json").then((r) => (r.ok ? r.json() : null)).then(setDict).catch(() => setDict(null));
  }, []);

  // фильтры живут в адресе: ссылкой на поиск можно поделиться, «назад» из карточки возвращает к нему
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const init = { ...EMPTY } as Record<string, string | boolean>;
    for (const k of Object.keys(EMPTY)) if (q.has(k)) init[k] = k === "low" ? q.get(k) === "1" : q.get(k)!;
    setF(init as F);
  }, []);
  useEffect(() => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v !== EMPTY[k as keyof F]) q.set(k, v === true ? "1" : String(v));
    const s = q.toString();
    history.replaceState(null, "", s ? `?${s}` : location.pathname);
  }, [f]);

  const items = data?.items ?? [];
  const market = useMemo(() => marketIndex(items), [items]);
  const makes = useMemo(() => uniq(items.map((c) => c.mk)), [items]);
  const regions = useMemo(() => uniq(items.map((c) => c.rg)), [items]);

  // строка поиска -> фильтры; поля, заданные вручную, главнее
  const parsed = useMemo(() => parseQuery(f.q, dict), [f.q, dict]);
  const eff = useMemo(() => {
    const e = { ...f } as Record<string, string | boolean>;
    for (const [k, v] of Object.entries(parsed.filters)) if (e[k] === EMPTY[k as keyof F]) e[k] = v as string | boolean;
    return e as F;
  }, [f, parsed]);

  const models = useMemo(() => uniq(items.filter((c) => !eff.mk || c.mk === eff.mk).map((c) => c.md)), [items, eff.mk]);

  const list = useMemo(() => {
    const f = eff;
    const [y1, y2, p1, p2, km2] = [num(f.yFrom), num(f.yTo), num(f.pFrom), num(f.pTo), num(f.kmTo)];
    const out = items.filter((c) =>
      (!f.mk || c.mk === f.mk) && (!f.md || c.md === f.md) &&
      (!y1 || (c.y ?? 0) >= y1) && (!y2 || (c.y ?? 9999) <= y2) &&
      (!p1 || (c.p ?? 0) >= p1) && (!p2 || (c.p != null && c.p <= p2)) &&
      (!km2 || (c.km != null && c.km <= km2)) &&
      (!f.rg || c.rg === f.rg) && (!f.f || c.f === f.f) && (!f.tr || c.tr === f.tr) &&
      (!f.age || ageDays(c.d) <= Number(f.age)) &&
      (!f.low || (market(c)?.diff ?? 0) <= -0.1));
    const by: Record<string, (a: Car, b: Car) => number> = {
      new: (a, b) => (b.d ?? "").localeCompare(a.d ?? ""),
      cheap: (a, b) => (a.p ?? 1e9) - (b.p ?? 1e9),
      dear: (a, b) => (b.p ?? 0) - (a.p ?? 0),
      year: (a, b) => (b.y ?? 0) - (a.y ?? 0),
      km: (a, b) => (a.km ?? 1e9) - (b.km ?? 1e9),
      // выгодность с поправкой на свежесть: месячное объявление «дороже» на 10 п.п. — его, скорее всего, уже продали
      deal: (a, b) => (market(a)?.diff ?? 1) + Math.min(ageDays(a.d), 90) / 300 - (market(b)?.diff ?? 1) - Math.min(ageDays(b.d), 90) / 300,
    };
    out.sort(by[f.sort]);
    // нераспознанные слова не отсекают, а поднимают совпавшие машины
    if (parsed.rest.length) {
      const sc = new Map(out.map((c) => [c.id, restScore(`${c.t} ${c.ct ?? ""} ${c.rg ?? ""}`, parsed.rest)]));
      out.sort((a, b) => sc.get(b.id)! - sc.get(a.id)!);
    }
    return out;
  }, [items, eff, market, parsed]);

  const lowCount = useMemo(() => items.filter((c) => (market(c)?.diff ?? 0) <= -0.1).length, [items, market]);

  return (
    <main>
      <section className="hero">
        <span className="lbl">машин в продаже сейчас</span>
        <div className="num">{data ? fmt(items.length) : "···"}<span className="unit">из {new Set(items.map((c) => c.src)).size || "…"} источников</span></div>
        <h1 className="h">Все объявления Узбекистана в одной ленте. Без дублей, с ценой относительно рынка.</h1>
        {data && <span className="lbl">обновлено {ago(data.updated)}{data.sold7 ? ` · продано за неделю: ${fmt(data.sold7)}` : ""}</span>}
      </section>

      <section className="panel">
        <div className="filters">
          <label className="fld wide"><span className="lbl">поиск</span>
            <input className="inp" placeholder="кобальт 2020 автомат до 12к ташкент" value={f.q} onChange={(e) => set({ q: e.target.value })}
              enterKeyHint="search" autoComplete="off" spellCheck={false} /></label>
          {parsed.chips.length > 0 && (
            <div className="chips wide" aria-label="Распознано в поиске">
              {parsed.chips.map((ch) => (
                <button key={ch.label} className="chip on" title="Убрать из поиска" onClick={() => set({ q: dropTokens(f.q, ch.tokens) })}>
                  {ch.label} ×</button>))}
            </div>)}
          <label className="fld"><span className="lbl">марка</span>
            <select className="inp" value={f.mk} onChange={(e) => set({ mk: e.target.value, md: "" })}>
              <option value="">Все</option>{makes.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="fld"><span className="lbl">модель</span>
            <select className="inp" value={f.md} onChange={(e) => set({ md: e.target.value })}>
              <option value="">Все</option>{models.map((x) => <option key={x}>{x}</option>)}</select></label>
          <div className="fld"><span className="lbl">год</span><div className="pair">
            <input className="inp" inputMode="numeric" placeholder="от" value={f.yFrom} onChange={(e) => set({ yFrom: e.target.value })} />
            <input className="inp" inputMode="numeric" placeholder="до" value={f.yTo} onChange={(e) => set({ yTo: e.target.value })} /></div></div>
          <div className="fld"><span className="lbl">цена, $</span><div className="pair">
            <input className="inp" inputMode="numeric" placeholder="от" value={f.pFrom} onChange={(e) => set({ pFrom: e.target.value })} />
            <input className="inp" inputMode="numeric" placeholder="до" value={f.pTo} onChange={(e) => set({ pTo: e.target.value })} /></div></div>
          <label className="fld"><span className="lbl">пробег до, км</span>
            <input className="inp" inputMode="numeric" placeholder="100 000" value={f.kmTo} onChange={(e) => set({ kmTo: e.target.value })} /></label>
          <label className="fld"><span className="lbl">регион</span>
            <select className="inp" value={f.rg} onChange={(e) => set({ rg: e.target.value })}>
              <option value="">Весь Узбекистан</option>{regions.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label className="fld"><span className="lbl">топливо</span>
            <select className="inp" value={f.f} onChange={(e) => set({ f: e.target.value })}>
              <option value="">Любое</option>{Object.entries(FUEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="fld"><span className="lbl">опубликовано</span>
            <select className="inp" value={f.age} onChange={(e) => set({ age: e.target.value })}>
              <option value="">За 90 дней</option>{AGES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="fld"><span className="lbl">коробка</span>
            <select className="inp" value={f.tr} onChange={(e) => set({ tr: e.target.value })}>
              <option value="">Любая</option>{Object.entries(TRANS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <div className="chips wide">
            <button className={`chip ${f.low ? "on" : ""}`} onClick={() => set({ low: !f.low })}>Ниже рынка · {fmt(lowCount)}</button>
            {JSON.stringify(f) !== JSON.stringify(EMPTY) && <button className="chip" onClick={() => set(EMPTY)}>Сбросить</button>}
          </div>
        </div>
      </section>

      <div className="bar">
        <span className="lbl">найдено {fmt(list.length)}</span>
        <select className="inp" style={{ width: "auto" }} value={f.sort} onChange={(e) => set({ sort: e.target.value })} aria-label="Сортировка">
          <option value="new">Сначала новые</option><option value="deal">Выгоднее рынка</option>
          <option value="cheap">Дешевле</option><option value="dear">Дороже</option>
          <option value="year">Год: новее</option><option value="km">Пробег: меньше</option>
        </select>
      </div>

      {!data ? <p className="empty dim">Загружаю машины…</p>
        : list.length === 0 ? <p className="empty dim">Ничего не нашлось. Ослабьте фильтры.</p>
        : <div className="grid">{list.slice(0, limit).map((c) => <CarCard key={c.id} c={c} m={market(c)} />)}</div>}
      {list.length > limit && <div className="more"><button className="btn ghost" onClick={() => setLimit(limit + PAGE)}>Показать ещё</button></div>}
    </main>
  );
}
