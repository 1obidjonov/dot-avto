"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Car, LOW, OTHER_MODEL, ago, fmt, plural } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { EMPTY, type F, type FKey, SORTS, activeCount, activeLabels, describe, fromQuery, matcher, sorter, toQuery } from "@/lib/filters";
import { dropTokens, norm, parseQuery, restScore } from "@/lib/search";
import { store, useStore } from "@/lib/store";
import { DotLoader, Glyph, HeroCar } from "./dots";
import { FilterPanel } from "./filters";
import { CarCard, CardSkeleton, toast } from "./ui";

const PAGE = 24;
const EXAMPLES = ["кобальт 2020 автомат до 12к", "gentra 4 позиция без окраса", "малибу 2 ташкент", "нексия 3 газ до 8000$",
  "tracker 2023 кредит", "spark arzon", "byd song plus электро"];

/** Число, которое «набегает» при первом показе. */
function CountUp({ to }: { to: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(to); return; }
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{fmt(v)}</>;
}

function Sheet({ title, onClose, children, foot }: { title: string; onClose: () => void; children: React.ReactNode; foot: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" />
        <div className="sh"><span className="h2">{title}</span><button className="ibtn" onClick={onClose} aria-label="Закрыть"><Glyph name="x" size={2.6} gap={1.4} /></button></div>
        <div className="sc">{children}</div>
        <div className="sf">{foot}</div>
      </div>
    </>
  );
}

export default function Home() {
  const feed = useFeed();
  const me = useStore();
  const [f, setF] = useState<F>(EMPTY);
  const [limit, setLimit] = useState(PAGE);
  const [sheet, setSheet] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [view, setView] = useState<"grid" | "rows">("grid");
  const [focus, setFocus] = useState(false);
  const [hi, setHi] = useState(-1);
  const [ex, setEx] = useState(0);
  const [fade, setFade] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const resultsTop = useRef<HTMLDivElement>(null);
  const qRef = useRef<HTMLInputElement>(null);
  const set = (p: Partial<F>) => { setF((o) => ({ ...o, ...p })); setLimit(PAGE); };

  // фильтры — в адресе: поиском можно поделиться, «назад» из карточки возвращает к нему
  useEffect(() => {
    setF(fromQuery(location.search));
    try { const v = localStorage.getItem("dotavto.view"); if (v === "rows" || v === "grid") setView(v); } catch { /* без памяти */ }
  }, []);
  useEffect(() => {
    const s = toQuery(f);
    history.replaceState(history.state, "", s ? `?${s}` : location.pathname);
  }, [f]);

  // подсказка в пустом поле меняется, пока поле не в фокусе
  useEffect(() => {
    if (focus || f.q) return;
    const t = setInterval(() => { setFade(true); setTimeout(() => { setEx((e) => (e + 1) % EXAMPLES.length); setFade(false); }, 380); }, 3600);
    return () => clearInterval(t);
  }, [focus, f.q]);

  const items = feed?.data.items ?? [];
  const market = feed?.market ?? (() => null);
  const rate = feed?.rate ?? 0;
  const parsed = useMemo(() => parseQuery(f.q, feed?.dict ?? null), [f.q, feed]);
  // строка поиска -> фильтры; заданные вручную главнее
  const eff = useMemo(() => {
    const e = { ...f } as Record<string, string | boolean>;
    for (const [k, v] of Object.entries(parsed.filters)) if (e[k] === EMPTY[k as FKey]) e[k] = v as string | boolean;
    return e as F;
  }, [f, parsed]);

  const list = useMemo(() => {
    const out = items.filter(matcher(eff, market));
    out.sort(sorter(eff.sort, market));
    if (parsed.rest.length) {
      const sc = new Map(out.map((c) => [c.id, restScore(`${c.t} ${c.mk} ${c.md} ${c.ct ?? ""} ${c.rg ?? ""} ${c.cl ?? ""}`, parsed.rest)]));
      out.sort((a, b) => sc.get(b.id)! - sc.get(a.id)!);
    }
    return out;
  }, [items, eff, market, parsed]);

  // популярные модели — быстрый вход
  const popular = useMemo(() => {
    const m = new Map<string, { mk: string; md: string; n: number }>();
    for (const c of items) if (c.md && c.md !== OTHER_MODEL) {
      const k = `${c.mk}|${c.md}`;
      const e = m.get(k) ?? m.set(k, { mk: c.mk, md: c.md, n: 0 }).get(k)!;
      e.n++;
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [items]);
  const lowCount = useMemo(() => items.filter((c) => (market(c)?.diff ?? 0) <= LOW).length, [items, market]);
  const fresh = useMemo(() => items.filter((c) => c.d && Date.now() - new Date(c.d).getTime() < 864e5).length, [items]);

  // подсказки под строкой поиска: модели по последнему слову
  const suggestions = useMemo(() => {
    const words = f.q.trim().split(/\s+/);
    const last = norm(words[words.length - 1] ?? "");
    if (!focus || last.length < 2 || parsed.filters.md) return [];
    return popular.filter((p) => norm(p.md).startsWith(last) || norm(`${p.mk} ${p.md}`).includes(last) || norm(p.mk).startsWith(last)).slice(0, 6);
  }, [f.q, focus, popular, parsed]);
  const applySuggestion = (p: { mk: string; md: string }) => {
    const words = f.q.trim().split(/\s+/);
    words[words.length - 1] = p.md;
    set({ q: words.join(" ") + " " });
    setHi(-1);
    qRef.current?.focus();
  };

  // бесконечная лента
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) setLimit((l) => l + PAGE); }, { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [list.length > limit, feed]);

  // возврат из карточки: та же позиция в ленте
  useEffect(() => {
    if (!feed) return;
    try {
      const s = JSON.parse(sessionStorage.getItem("dotavto.pos") ?? "null");
      if (s && s.q === location.search) {
        setLimit(s.limit);
        requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, s.y)));
      }
      sessionStorage.removeItem("dotavto.pos");
    } catch { /* без памяти */ }
  }, [feed]);
  const remember = () => { try { sessionStorage.setItem("dotavto.pos", JSON.stringify({ q: location.search, y: scrollY, limit })); } catch { /* */ } };

  const seenIds = useMemo(() => new Set(me.recent.map((r) => r.id)), [me.recent]);
  const actives = activeLabels(f);
  const nActive = activeCount(eff);
  const toResults = () => resultsTop.current && window.scrollY > resultsTop.current.offsetTop && resultsTop.current.scrollIntoView({ block: "start" });
  const saveSearch = () => {
    const q = toQuery({ ...f, sort: "new" });
    if (!q) { toast("Сначала задайте поиск или фильтры"); return; }
    toast(store.saveSearch(q, describe(eff)) ? "Поиск сохранён. Новые машины покажем в «Поисках»" : "Этот поиск уже сохранён");
  };
  const setView2 = (v: "grid" | "rows") => { setView(v); try { localStorage.setItem("dotavto.view", v); } catch { /* */ } };
  const sortLabel = SORTS.find(([k]) => k === f.sort)?.[1];

  return (
    <main className="wrap">
      <section className="hero">
        <div style={{ display: "grid", gap: 18 }}>
          <div className="stat rise"><span className="live" /><span className="lbl">{feed ? `обновлено ${ago(feed.data.updated)}` : "собираю объявления"}</span></div>
          <div className="count rise" style={{ ["--i" as string]: 1 }}>
            <span className="num tnum">{feed ? <CountUp to={items.length} /> : "···"}</span>
            <span className="unit">{plural(items.length, "машина", "машины", "машин")} в продаже</span>
          </div>
          <h1 className="display rise" style={{ ["--i" as string]: 2 }}>Все машины Узбекистана. Одна лента.</h1>
          <p className="sm dim rise" style={{ ["--i" as string]: 3, margin: 0, maxWidth: 520 }}>
            Собираем объявления из Telegram-каналов и групп, убираем дубли и сравниваем цену с рынком.
            {feed && <> За сутки — {fmt(fresh)} новых{feed.data.sold7 ? `, продано за неделю — ${fmt(feed.data.sold7)}` : ""}.</>}
          </p>
        </div>
        <div className="hero-art"><HeroCar /></div>

        <div className="qs rise" style={{ ["--i" as string]: 4 }}>
          <form className="qbox" role="search" onSubmit={(e) => { e.preventDefault(); qRef.current?.blur(); setFocus(false); toResults(); }}>
            <Glyph name="search" size={3.2} gap={1.4} />
            <input ref={qRef} value={f.q} className={fade ? "fade" : ""} placeholder={EXAMPLES[ex]} aria-label="Поиск машины: модель, год, цена, город — как пишете продавцу"
              enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
              onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
              onChange={(e) => { set({ q: e.target.value }); setHi(-1); }}
              onKeyDown={(e) => {
                if (!suggestions.length) return;
                if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, suggestions.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, -1)); }
                if (e.key === "Enter" && hi >= 0) { e.preventDefault(); applySuggestion(suggestions[hi]); }
              }} />
            {f.q && <button type="button" className="ibtn" aria-label="Очистить" onClick={() => { set({ q: "" }); qRef.current?.focus(); }}><Glyph name="x" size={2.4} gap={1.3} /></button>}
            <button className="btn" type="submit">Найти{feed ? ` ${fmt(list.length)}` : ""}</button>
          </form>
          {suggestions.length > 0 && (
            <div className="suggest" role="listbox" aria-label="Подсказки">
              {suggestions.map((p, i) => (
                <button key={p.mk + p.md} type="button" role="option" aria-selected={i === hi} className={i === hi ? "on" : ""}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => applySuggestion(p)}>
                  <Glyph name="car" size={2.6} gap={1.2} /><span>{p.mk} <b style={{ fontWeight: 500 }}>{p.md}</b></span><span className="c">{fmt(p.n)}</span>
                </button>))}
            </div>)}
          <div className="understood" aria-live="polite">
            {parsed.chips.length > 0 ? (<>
              <span className="lbl">понял</span>
              {parsed.chips.map((ch) => (
                <button key={ch.label} className="chip on" title="Убрать из поиска" onClick={() => set({ q: dropTokens(f.q, ch.tokens) })}>
                  {ch.label}<Glyph name="x" size={1.8} gap={1} /></button>))}
              {parsed.rest.length > 0 && <span className="xs dim">и ищу в тексте: {parsed.rest.join(", ")}</span>}
            </>) : (
              <div className="chips scroll" style={{ margin: 0, padding: 0 }}>
                <button className={`chip ${f.low ? "on" : ""}`} onClick={() => set({ low: !f.low })}><Glyph name="percent" size={2.2} gap={1.1} />Ниже рынка<span className="c">{fmt(lowCount)}</span></button>
                {popular.slice(0, 9).map((p) => (
                  <button key={p.md} className={`chip ${eff.md === p.md ? "on" : ""}`} onClick={() => set(eff.md === p.md ? { mk: "", md: "" } : { mk: p.mk, md: p.md })}>
                    {p.md}<span className="c">{fmt(p.n)}</span></button>))}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="feed">
        <aside className="side" aria-label="Фильтры">
          {feed ? <FilterPanel f={eff} set={set} items={items} market={market} /> : <div style={{ padding: 20 }}><DotLoader /></div>}
        </aside>

        <section aria-label="Машины" style={{ minWidth: 0 }}>
          <div className="res-top" ref={resultsTop}>
            <div className="found"><b className="tnum">{feed ? fmt(list.length) : "···"}</b><span className="unit">{plural(list.length, "машина", "машины", "машин")}</span></div>
            <button className="btn soft sm only-m" onClick={() => setSheet(true)}><Glyph name="sliders" size={2.4} gap={1.2} />Фильтры{nActive > 0 && <span className="n">{nActive}</span>}</button>
            <div className="menu">
              <button className="btn soft sm" onClick={() => setSortOpen(!sortOpen)} aria-haspopup="menu" aria-expanded={sortOpen} aria-label={`Сортировка: ${sortLabel}`}>
                <Glyph name="sort" size={2.4} gap={1.2} /><span className="sort-l">{sortLabel}</span></button>
              {sortOpen && (<>
                <div style={{ position: "fixed", inset: 0, zIndex: 34 }} onClick={() => setSortOpen(false)} />
                <div className="pop" role="menu">
                  {SORTS.map(([k, l]) => <button key={k} role="menuitemradio" aria-checked={f.sort === k} className={f.sort === k ? "on" : ""} onClick={() => { set({ sort: k }); setSortOpen(false); }}>{l}</button>)}
                </div></>)}
            </div>
            <div className="seg" style={{ padding: 3 }} role="radiogroup" aria-label="Вид">
              <button role="radio" aria-checked={view === "grid"} aria-label="Плиткой" className={view === "grid" ? "on" : ""} onClick={() => setView2("grid")} style={{ width: 40, padding: 0, display: "grid", placeItems: "center" }}><Glyph name="grid5" size={2.4} gap={1.2} /></button>
              <button role="radio" aria-checked={view === "rows"} aria-label="Списком" className={view === "rows" ? "on" : ""} onClick={() => setView2("rows")} style={{ width: 40, padding: 0, display: "grid", placeItems: "center" }}><Glyph name="rows5" size={2.4} gap={1.2} /></button>
            </div>
            <button className="btn soft sm" onClick={saveSearch} aria-label="Сохранить поиск" title="Сохранить поиск"><Glyph name="bell" size={2.4} gap={1.1} /><span className="save-l">Сохранить</span></button>
          </div>

          {actives.length > 0 && (
            <div className="active">
              {actives.map((a) => (
                <button key={a.label} className="chip" onClick={() => set(Object.fromEntries(a.keys.map((k) => [k, EMPTY[k]])) as Partial<F>)}>
                  {a.label}<Glyph name="x" size={1.8} gap={1} /></button>))}
              <button className="chip" onClick={() => set({ ...EMPTY, q: f.q, sort: f.sort })} style={{ boxShadow: "none" }}><span className="dim">Сбросить всё</span></button>
            </div>)}

          {!feed ? <div className="grid"><CardSkeleton n={6} /></div>
            : list.length === 0 ? (
              <div className="empty">
                <Glyph name="search" size={7} gap={4} />
                <p className="title">Таких машин сейчас нет</p>
                <p className="sm dim" style={{ margin: 0, maxWidth: 420 }}>Ослабьте фильтры или сохраните поиск — покажем, когда появится подходящая машина.</p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                  <button className="btn" onClick={saveSearch}><Glyph name="bell" size={2.6} gap={1.2} />Сохранить поиск</button>
                  <button className="btn ghost" onClick={() => set({ ...EMPTY, sort: f.sort })}>Сбросить фильтры</button>
                </div>
              </div>
            ) : (
              <div className={`grid ${view === "rows" ? "rows" : ""}`} onClickCapture={remember}>
                {list.slice(0, limit).map((c: Car, i) => <CarCard key={c.id} c={c} m={market(c)} rate={rate} i={i} seen={seenIds.has(c.id)} />)}
              </div>
            )}
          {list.length > limit && <div className="more" ref={sentinel}><DotLoader label="Загружаю ещё" /></div>}
          {feed && list.length > 0 && list.length <= limit && <p className="lbl" style={{ textAlign: "center", padding: "32px 0 0" }}>это все машины по запросу</p>}
        </section>
      </div>

      {sheet && feed && (
        <Sheet title="Фильтры" onClose={() => setSheet(false)} foot={<>
          <button className="btn ghost" onClick={() => set({ ...EMPTY, q: f.q, sort: f.sort })}>Сбросить</button>
          <button className="btn" onClick={() => { setSheet(false); toResults(); }}>Показать {fmt(list.length)}</button>
        </>}>
          <FilterPanel f={eff} set={set} items={items} market={market} />
        </Sheet>)}
    </main>
  );
}
