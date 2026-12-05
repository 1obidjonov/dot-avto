"use client";
import { searchExamples, t } from "@/lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Car, LOW, OTHER_MODEL, fmt, plural } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { EMPTY, type F, type FKey, SORTS, activeCount, activeLabels, describe, fromQuery, matcher, sorter, toQuery } from "@/lib/filters";
import { dropTokens, norm, parseQuery, restScore } from "@/lib/search";
import { store, useStore } from "@/lib/store";
import { DotLoader, Glyph } from "../dots";
import { FilterPanel } from "../filters";
import { CarCard, CardSkeleton, toast } from "../ui";
import { ModelEntry } from "../car/market";
import { COLS, colFilter, colOf } from "@/lib/collections";

const PAGE = 24;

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
        <div className="sh"><span className="h2">{title}</span><button className="ibtn" onClick={onClose} aria-label={t("Закрыть")}><Glyph name="x" s="sm" /></button></div>
        <div className="sc">{children}</div>
        <div className="sf">{foot}</div>
      </div>
    </>
  );
}

export default function Catalog() {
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
    const t = setInterval(() => { setFade(true); setTimeout(() => { setEx((e) => (e + 1) % searchExamples().length); setFade(false); }, 380); }, 3600);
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
  const col = colOf(f.mk, f.xmk, items)?.title;
  const actives = activeLabels(f, col);
  const nActive = activeCount(eff);
  const toResults = () => resultsTop.current && window.scrollY > resultsTop.current.offsetTop && resultsTop.current.scrollIntoView({ block: "start" });
  const saveSearch = () => {
    const q = toQuery({ ...f, sort: "new" });
    if (!q) { toast(t("Сначала задайте поиск или фильтры")); return; }
    toast(store.saveSearch(q, describe(eff, col)) ? t("Поиск сохранён. Новые машины покажем в «Поисках»") : t("Этот поиск уже сохранён"));
  };
  const setView2 = (v: "grid" | "rows") => { setView(v); try { localStorage.setItem("dotavto.view", v); } catch { /* */ } };
  const sortLabel = t(SORTS.find(([k]) => k === f.sort)?.[1] ?? "");

  return (
    <main className="wrap">
      <section className="cat-head">
        <h1 className="display">{t("Каталог")}</h1>

        <div className="qs rise" style={{ ["--i" as string]: 4 }}>
          <form className="qbox" role="search" onSubmit={(e) => { e.preventDefault(); qRef.current?.blur(); setFocus(false); toResults(); }}>
            <Glyph name="search" s="md" />
            <input ref={qRef} value={f.q} className={fade ? "fade" : ""} placeholder={searchExamples()[ex % searchExamples().length]} aria-label={t("Поиск машины: модель, год, цена, город — как пишете продавцу")}
              enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
              onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
              onChange={(e) => { set({ q: e.target.value }); setHi(-1); }}
              onKeyDown={(e) => {
                if (!suggestions.length) return;
                if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, suggestions.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, -1)); }
                if (e.key === "Enter" && hi >= 0) { e.preventDefault(); applySuggestion(suggestions[hi]); }
              }} />
            {f.q && <button type="button" className="ibtn" aria-label={t("Очистить")} onClick={() => { set({ q: "" }); qRef.current?.focus(); }}><Glyph name="x" s="sm" /></button>}
            <button className="btn" type="submit">{t("Найти")}{feed ? ` ${fmt(list.length)}` : ""}</button>
          </form>
          {suggestions.length > 0 && (
            <div className="suggest" role="listbox" aria-label={t("Подсказки")}>
              {suggestions.map((p, i) => (
                <button key={p.mk + p.md} type="button" role="option" aria-selected={i === hi} className={i === hi ? "on" : ""}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => applySuggestion(p)}>
                  <Glyph name="car" s="sm" /><span>{p.mk} <b style={{ fontWeight: 500 }}>{p.md}</b></span><span className="c">{fmt(p.n)}</span>
                </button>))}
            </div>)}
          <div className="understood" aria-live="polite">
            {parsed.chips.length > 0 ? (<>
              {parsed.chips.map((ch) => (
                <button key={ch.label} className="chip on" title={t("Убрать из поиска")} onClick={() => set({ q: dropTokens(f.q, ch.tokens) })}>
                  {t(ch.label)}<Glyph name="x" s="xs" /></button>))}
            </>) : (
              <div className="chips scroll" style={{ margin: 0, padding: 0 }}>
                <button className={`chip ${f.low ? "on" : ""}`} onClick={() => set({ low: !f.low })}><Glyph name="percent" s="sm" />{t("Ниже рынка")}<span className="c">{fmt(lowCount)}</span></button>
                {COLS.map((c) => { const on = col === c.title; return (
                  <button key={c.key} className={`chip ${on ? "on" : ""}`} title={t(c.sub)} onClick={() => set(on ? { mk: "", xmk: "", md: "" } : colFilter(c, items))}>{t(c.title)}</button>); })}
                {popular.slice(0, 9).map((p) => (
                  <button key={p.md} className={`chip ${eff.md === p.md ? "on" : ""}`} onClick={() => set(eff.md === p.md ? { mk: "", md: "" } : { mk: p.mk, xmk: "", md: p.md })}>
                    {p.md}<span className="c">{fmt(p.n)}</span></button>))}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="feed">
        <aside className="side" aria-label={t("Фильтры")}>
          {feed ? <FilterPanel f={eff} set={set} items={items} market={market} /> : <div style={{ padding: 20 }}><DotLoader /></div>}
        </aside>

        <section aria-label={t("Машины")} style={{ minWidth: 0 }}>
          <div className="res-top" ref={resultsTop}>
            <div className="found"><b className="tnum">{feed ? fmt(list.length) : "···"}</b><span className="unit">{plural(list.length, "машина", "машины", "машин")}</span></div>
            <button className="btn soft sm only-m" onClick={() => setSheet(true)}><Glyph name="sliders" s="sm" />{t("Фильтры")}{nActive > 0 && <span className="n">{nActive}</span>}</button>
            <div className="menu">
              <button className="btn soft sm" onClick={() => setSortOpen(!sortOpen)} aria-haspopup="menu" aria-expanded={sortOpen} aria-label={`${t("Сортировка")}: ${sortLabel}`}>
                <Glyph name="sort" s="sm" /><span className="sort-l">{sortLabel}</span></button>
              {sortOpen && (<>
                <div style={{ position: "fixed", inset: 0, zIndex: 34 }} onClick={() => setSortOpen(false)} />
                <div className="pop" role="menu">
                  {SORTS.map(([k, l]) => <button key={k} role="menuitemradio" aria-checked={f.sort === k} className={f.sort === k ? "on" : ""} onClick={() => { set({ sort: k }); setSortOpen(false); }}>{t(l)}</button>)}
                </div></>)}
            </div>
            <div className="seg" style={{ padding: 3 }} role="radiogroup" aria-label={t("Вид")}>
              <button role="radio" aria-checked={view === "grid"} aria-label={t("Плиткой")} className={view === "grid" ? "on" : ""} onClick={() => setView2("grid")} style={{ width: 40, padding: 0, display: "grid", placeItems: "center" }}><Glyph name="grid5" s="sm" /></button>
              <button role="radio" aria-checked={view === "rows"} aria-label={t("Списком")} className={view === "rows" ? "on" : ""} onClick={() => setView2("rows")} style={{ width: 40, padding: 0, display: "grid", placeItems: "center" }}><Glyph name="rows5" s="sm" /></button>
            </div>
            <button className="btn soft sm" onClick={saveSearch} aria-label={t("Сохранить поиск")} title={t("Сохранить поиск")}><Glyph name="bell" s="sm" /><span className="save-l">{t("Сохранить")}</span></button>
          </div>

          {actives.length > 0 && (
            <div className="active">
              {actives.map((a) => (
                <button key={a.label} className="chip" onClick={() => set(Object.fromEntries(a.keys.map((k) => [k, EMPTY[k]])) as Partial<F>)}>
                  {a.label}<Glyph name="x" s="xs" /></button>))}
              <button className="chip" onClick={() => set({ ...EMPTY, q: f.q, sort: f.sort })} style={{ boxShadow: "none" }}><span className="dim">{t("Сбросить всё")}</span></button>
            </div>)}

          {feed && eff.md && eff.md !== OTHER_MODEL && (
            <ModelEntry mk={eff.mk} md={eff.md} items={items} deal={(y) => (market(y)?.diff ?? 0) <= LOW} yFrom={eff.yFrom} yTo={eff.yTo} />)}

          {!feed ? <div className="grid"><CardSkeleton n={6} /></div>
            : list.length === 0 ? (
              <div className="empty">
                <Glyph name="search" s="xl" />
                <p className="title">{t("Таких машин сейчас нет")}</p>
                <p className="sm dim" style={{ margin: 0, maxWidth: 420 }}>{t("Ослабьте фильтры или сохраните поиск — покажем, когда появится подходящая машина.")}</p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                  <button className="btn" onClick={saveSearch}><Glyph name="bell" s="sm" />{t("Сохранить поиск")}</button>
                  <button className="btn ghost" onClick={() => set({ ...EMPTY, sort: f.sort })}>{t("Сбросить фильтры")}</button>
                </div>
              </div>
            ) : (
              <div className={`grid ${view === "rows" ? "rows" : ""}`} onClickCapture={remember}>
                {list.slice(0, limit).map((c: Car, i) => <CarCard key={c.id} c={c} m={market(c)} rate={rate} i={i} seen={seenIds.has(c.id)} />)}
              </div>
            )}
          {list.length > limit && <div className="more" ref={sentinel}><DotLoader label={t("Загружаю ещё")} /></div>}
        </section>
      </div>

      {sheet && feed && (
        <Sheet title={t("Фильтры")} onClose={() => setSheet(false)} foot={<>
          <button className="btn ghost" onClick={() => set({ ...EMPTY, q: f.q, sort: f.sort })}>{t("Сбросить")}</button>
          <button className="btn" onClick={() => { setSheet(false); toResults(); }}>{t("Показать {n}", { n: fmt(list.length) })}</button>
        </>}>
          <FilterPanel f={eff} set={set} items={items} market={market} />
        </Sheet>)}
    </main>
  );
}
