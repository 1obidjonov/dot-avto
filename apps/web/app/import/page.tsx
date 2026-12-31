"use client";
// Каталог машин из Китая. Все цены — под ключ в Ташкенте.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmt, plural } from "@/lib/data";
import { t } from "@/lib/i18n";
import { type IRow, useImport } from "@/lib/import/feed";
import { BODY_L, FUELS, FUEL_L, iName } from "@/lib/import/labels";
import { DotLoader, Glyph } from "../dots";
import { CardSkeleton, Sheet } from "../ui";
import { ImportCard, Soon } from "./parts";

const PAGE = 24;
const E = { q: "", mk: "", f: "", b: "", from: "", to: "", y: "", low: "", s: "best" };
type F = typeof E;
const SORTS: [string, string][] = [["best", "Сначала выгодные"], ["cheap", "Дешевле"], ["dear", "Дороже"], ["year", "Новее по году"], ["km", "Меньше пробег"], ["new", "Недавно добавленные"]];
/** Выгода против рынка; без сравнения вперёд идут электромобили до 3 лет — самые выгодные для ввоза. */
const score = (c: IRow) => (c.diff != null ? -c.diff : c.f === "ev" && c.k.age !== "3to7" ? 0.04 : -0.2);
const SORT: Record<string, (a: IRow, b: IRow) => number> = {
  best: (a, b) => Number(!!b.top) - Number(!!a.top) || score(b) - score(a) || a.k.total - b.k.total,
  cheap: (a, b) => a.k.total - b.k.total, dear: (a, b) => b.k.total - a.k.total,
  year: (a, b) => b.y - a.y || a.km - b.km, km: (a, b) => a.km - b.km, new: (a, b) => b.d - a.d,
};
const list = (s: string) => (s ? s.split(",") : []);
const flip = (s: string, v: string) => (list(s).includes(v) ? list(s).filter((x) => x !== v) : [...list(s), v]).join(",");
const flat = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/[^a-z0-9а-я ]/g, "");

function match(f: F, skip?: keyof F) {
  const on = (k: keyof F) => k !== skip && f[k];
  const fs = list(f.f), bs = list(f.b), w = flat(f.q).split(" ").filter(Boolean);
  return (c: IRow) =>
    (!on("mk") || c.mk === f.mk) && (!on("f") || fs.includes(c.f)) && (!on("b") || (!!c.b && bs.includes(c.b))) &&
    (!on("from") || c.k.total >= +f.from) && (!on("to") || c.k.total <= +f.to) && (!on("y") || c.y >= +f.y) &&
    (!on("low") || (c.diff ?? 0) <= -0.05) && (!w.length || w.every((x) => flat(`${iName(c)} ${c.tr ?? ""} ${c.y}`).includes(x)));
}

function Filters({ f, set, items }: { f: F; set: (p: Partial<F>) => void; items: IRow[] }) {
  const count = (k: keyof F, get: (c: IRow) => string | undefined) => {
    const m = new Map<string, number>();
    for (const c of items.filter(match(f, k))) { const v = get(c); if (v) m.set(v, (m.get(v) ?? 0) + 1); }
    return m;
  };
  const fuels = count("f", (c) => c.f), bodies = count("b", (c) => c.b), makes = [...count("mk", (c) => c.mk)].sort((a, b) => b[1] - a[1]);
  const num = (k: "from" | "to" | "y", ph: string, pre: string) => (
    <label><span className="pre">{pre}</span><input className="inp" inputMode="numeric" value={f[k]} placeholder={ph} aria-label={`${pre} ${ph}`} onChange={(e) => set({ [k]: e.target.value.replace(/\D/g, "").slice(0, 6) })} /></label>);
  return (
    <div className="fl">
      <div className="fg"><span className="lbl">{t("цена под ключ, $")}</span><div className="pair">{num("from", "5 000", t("от"))}{num("to", "30 000", t("до"))}</div></div>
      <div className="fg"><span className="lbl">{t("двигатель")}</span><div className="chips">
        {FUELS.map((k) => <button key={k} aria-pressed={list(f.f).includes(k)} className={`chip ${list(f.f).includes(k) ? "on" : ""} ${fuels.get(k) ? "" : "zero"}`} onClick={() => set({ f: flip(f.f, k) })}>{FUEL_L[k]}<span className="c">{fmt(fuels.get(k) ?? 0)}</span></button>)}</div></div>
      <div className="fg"><span className="lbl">{t("кузов")}</span><div className="chips">
        {(["suv", "sedan", "minivan"] as const).map((k) => <button key={k} aria-pressed={list(f.b).includes(k)} className={`chip ${list(f.b).includes(k) ? "on" : ""}`} onClick={() => set({ b: flip(f.b, k) })}>{BODY_L[k]}<span className="c">{fmt(bodies.get(k) ?? 0)}</span></button>)}</div></div>
      <div className="fg"><span className="lbl">{t("марка")}</span>
        <select className="inp" value={f.mk} aria-label={t("марка")} onChange={(e) => set({ mk: e.target.value })}>
          <option value="">{t("Все марки")}</option>{f.mk && !makes.some(([m]) => m === f.mk) && <option value={f.mk}>{f.mk} · 0</option>}
          {makes.map(([m, n]) => <option key={m} value={m}>{m} · {n}</option>)}</select></div>
      <div className="fg"><span className="lbl">{t("год")}</span><div className="pair">{num("y", "2023", t("от"))}</div></div>
    </div>);
}

export default function Import() {
  const feed = useImport();
  const [f, setF] = useState<F>(E);
  const [ready, setReady] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [sheet, setSheet] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const set = (p: Partial<F>) => { setF((o) => ({ ...o, ...p })); setLimit(PAGE); };

  useEffect(() => { const q = new URLSearchParams(location.search); setF(Object.fromEntries(Object.entries(E).map(([k, v]) => [k, q.get(k) ?? v])) as F); setReady(true); }, []);
  useEffect(() => {
    if (!ready) return;
    const q = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && v !== E[k as keyof F])).toString();
    history.replaceState(history.state, "", q ? `?${q}` : location.pathname);
  }, [f, ready]);

  const items = feed?.items ?? [];
  const found = useMemo(() => items.filter(match(f)).sort(SORT[f.s] ?? SORT.best), [items, f]);
  const more = found.length > limit;
  useEffect(() => {
    if (!end.current) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setLimit((l) => l + PAGE); }, { rootMargin: "1200px" });
    io.observe(end.current);
    return () => io.disconnect();
  }, [more, limit]);

  // возврат со страницы машины — на то же место
  useEffect(() => {
    if (!feed || !ready) return;
    try {
      const s = JSON.parse(sessionStorage.getItem("dotavto.imp") ?? "null");
      sessionStorage.removeItem("dotavto.imp");
      if (s?.q === location.search) { setLimit(s.limit); requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, s.y))); }
    } catch { /* без памяти */ }
  }, [feed, ready]);
  const remember = () => { try { sessionStorage.setItem("dotavto.imp", JSON.stringify({ q: location.search, y: scrollY, limit })); } catch { /* */ } };

  if (feed === null) return <Soon />;
  const n = (Object.keys(E) as (keyof F)[]).filter((k) => k !== "s" && k !== "q" && f[k]).length;
  const evNew = f.f === "ev" && f.y === String(new Date().getFullYear() - 3);
  const sort = t(SORTS.find(([k]) => k === f.s)?.[1] ?? SORTS[0][1]);
  const rates = feed?.data.rates;

  return (
    <main className="wrap">
      <section className="cat-head">
        <div className="sec-t"><h1 className="display">{t("Машины из Китая")}</h1>
          <p className="dim imp-lead">{t("Подержанные машины под заказ. Цена сразу под ключ: машина, доставка до Ташкента и растаможка.")}</p></div>
        <div className="qs">
          <div className="qbox"><Glyph name="search" s="md" />
            <input value={f.q} placeholder={t("марка, модель или год")} aria-label={t("марка, модель или год")} autoComplete="off" spellCheck={false} onChange={(e) => set({ q: e.target.value })} />
            {f.q && <button className="ibtn" aria-label={t("Очистить")} onClick={() => set({ q: "" })}><Glyph name="x" s="sm" /></button>}</div>
          <div className="understood"><div className="chips scroll" style={{ margin: 0, padding: 0 }}>
            <button className={`chip ${evNew ? "on" : ""}`} onClick={() => set(evNew ? { f: "", y: "" } : { f: "ev", y: String(new Date().getFullYear() - 3) })}>{t("Свежие электромобили")}</button>
            <button className={`chip ${f.low ? "on" : ""}`} onClick={() => set({ low: f.low ? "" : "1" })}><Glyph name="percent" s="sm" />{t("Дешевле, чем у нас")}</button>
            {[15000, 20000, 30000].map((p) => <button key={p} className={`chip ${f.to === String(p) && !f.from ? "on" : ""}`} onClick={() => set(f.to === String(p) ? { to: "" } : { from: "", to: String(p) })}>{t("до {p} $", { p: fmt(p) })}</button>)}
            <Link href="/import/calc/" className="chip">{t("Калькулятор растаможки")}</Link>
          </div></div>
        </div>
      </section>

      <div className="feed">
        <aside className="side" aria-label={t("Фильтры")}>{feed ? <Filters f={f} set={set} items={items} /> : <div style={{ padding: 20 }}><DotLoader /></div>}</aside>
        <section aria-label={t("Машины")} style={{ minWidth: 0 }}>
          <div className="res-top">
            <div className="found"><b className="tnum">{feed ? fmt(found.length) : "···"}</b><span className="unit">{plural(found.length, "машина", "машины", "машин")}</span></div>
            <button className="btn soft sm only-m" onClick={() => setSheet(true)}><Glyph name="sliders" s="sm" />{t("Фильтры")}{n > 0 && <span className="n">{n}</span>}</button>
            <div className="menu">
              <button className="btn soft sm" onClick={() => setSortOpen(!sortOpen)} aria-haspopup="menu" aria-expanded={sortOpen} aria-label={`${t("Сортировка")}: ${sort}`}><Glyph name="sort" s="sm" /><span className="sort-l">{sort}</span></button>
              {sortOpen && <><div style={{ position: "fixed", inset: 0, zIndex: 34 }} onClick={() => setSortOpen(false)} />
                <div className="pop" role="menu">{SORTS.map(([k, l]) => <button key={k} role="menuitemradio" aria-checked={f.s === k} className={f.s === k ? "on" : ""} onClick={() => { set({ s: k }); setSortOpen(false); }}>{t(l)}</button>)}</div></>}
            </div>
            {n > 0 && <button className="btn soft sm" onClick={() => set({ ...E, q: f.q, s: f.s })} aria-label={t("Сбросить фильтры")}><Glyph name="x" s="sm" /></button>}
          </div>
          {!feed ? <div className="grid"><CardSkeleton n={6} /></div>
            : !found.length ? <div className="empty"><Glyph name="search" s="xl" /><p className="title">{t("Таких машин сейчас нет")}</p><button className="btn ghost" onClick={() => set({ ...E })}>{t("Сбросить фильтры")}</button></div>
            : <div className="grid" onClickCapture={remember}>{found.slice(0, limit).map((c, i) => <ImportCard key={c.id} c={c} base={feed.data.photos} rate={rates!.usdUzs} i={i} />)}</div>}
          {more && <div className="more" ref={end}><DotLoader label={t("Загружаю ещё")} /></div>}
        </section>
      </div>

      {sheet && feed && <Sheet title={t("Фильтры")} onClose={() => setSheet(false)} foot={<>
        <button className="btn ghost" onClick={() => set({ ...E, q: f.q, s: f.s })}>{t("Сбросить")}</button>
        <button className="btn" onClick={() => setSheet(false)}>{t("Показать {n}", { n: fmt(found.length) })}</button></>}><Filters f={f} set={set} items={items} /></Sheet>}
    </main>);
}
