"use client";
// Каталог: один и тот же для машин Узбекистана и для машин из Китая (imp). Разница только в данных и подписях.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { accountsOn } from "@/lib/account";
import { searchExamples, t } from "@/lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Car, isLow, OTHER_MODEL, fmt, plural, isPrivate, isRs } from "@/lib/data";
import { type Feed } from "@/lib/feed";
import { EMPTY, type F, type FKey, IMP_Q, SORTS, activeCount, activeLabels, describe, fromQuery, matcher, sorter, toQuery } from "@/lib/filters";
import { dropTokens, parseQuery, restScore, suggest } from "@/lib/search";
import { store, useStore } from "@/lib/store";
import { DotLoader, Glyph } from "./dots";
import { FilterPanel } from "./filters";
import { CarCard, CardSkeleton, Sheet, toast } from "./ui";
import { ModelEntry } from "./car/market";
import { COLS, colFilter, colOf } from "@/lib/collections";

const PAGE = 24;

const EX_IMP = ["byd song plus", "электро 2024", "li auto", "гибрид до 25к", "zeekr 001", "белый электро"];

export function Catalog({ feed, imp = false }: { feed: Feed | null | undefined; imp?: boolean }) {
  const examples = () => (imp ? EX_IMP.map((x) => t(x)) : searchExamples());
  const me = useStore();
  const [f, setF] = useState<F>(EMPTY);
  const [limit, setLimit] = useState(PAGE);
  const [sheet, setSheet] = useState(false);
  const [sortOpen, setSortOpen] = useState<false | "pop" | "sheet">(false);  // на телефоне выпадающий список попадал под нижнюю панель
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (sortOpen !== "pop") return;
    const off = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !menu.current?.contains(e.target as Node)) setSortOpen(false); };
    document.addEventListener("mousedown", off); document.addEventListener("keydown", off);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", off); };
  }, [sortOpen]);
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
    const t = setInterval(() => { setFade(true); setTimeout(() => { setEx((e) => (e + 1) % examples().length); setFade(false); }, 380); }, 3600);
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
    if (eff.sort === "new" && imp) out.sort((a, b) => Number(!!b.top) - Number(!!a.top));  // закреплённые в админке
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
  const manCount = useMemo(() => items.some((c) => c.sl) ? items.filter((c) => isPrivate(c) && !isRs(c)).length : 0, [items]);
  const tgCount = useMemo(() => items.filter((c) => c.tg && !isRs(c)).length, [items]);
  const downCount = useMemo(() => items.filter((c) => c.dn && !isRs(c)).length, [items]);
  const lowCount = useMemo(() => items.filter((c) => isLow(market(c)?.diff)).length, [items, market]);

  // подсказки под строкой поиска: модели по последнему слову
  const suggestions = useMemo(() => {
    const last = f.q.split(/\s+/).pop() ?? "";
    return !focus || parsed.filters.md ? [] : suggest(last, popular, feed?.dict ?? null);
  }, [f.q, focus, popular, parsed, feed]);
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
      if (s && s.q === location.pathname + location.search) {
        setLimit(s.limit);
        requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, s.y)));
      }
      sessionStorage.removeItem("dotavto.pos");
    } catch { /* без памяти */ }
  }, [feed]);
  const remember = () => { try { sessionStorage.setItem("dotavto.pos", JSON.stringify({ q: location.pathname + location.search, y: scrollY, limit })); } catch { /* */ } };

  const seenIds = useMemo(() => new Set(me.recent.map((r) => r.id)), [me.recent]);
  const col = colOf(f.mk, f.xmk, items)?.title;
  const actives = activeLabels(f, col);
  const nActive = activeCount(eff);
  const toResults = () => resultsTop.current && window.scrollY > resultsTop.current.offsetTop && resultsTop.current.scrollIntoView({ block: "start" });
  const router = useRouter();
  const saveSearch = () => {
    const q = toQuery({ ...f, sort: "new" });
    if (!q) { toast(t("Сначала задайте поиск или фильтры")); return; }
    const saved = store.saveSearch(imp ? `${IMP_Q}&${q}` : q, imp ? `${t("Из Китая")} · ${describe(eff, col)}` : describe(eff, col));
    if (!saved) toast("Этот поиск уже сохранён");
    else if (imp || !accountsOn) toast("Поиск сохранён. Новые машины покажем в «Поисках»");
    else toast("Поиск сохранён", { label: "Присылать в Telegram", run: () => router.push("/searches/#tg") });
  };
  const setView2 = (v: "grid" | "rows") => { setView(v); try { localStorage.setItem("dotavto.view", v); } catch { /* */ } };
  const sortLabel = t(SORTS.find(([k]) => k === f.sort)?.[1] ?? "");

  const sorts = SORTS.map(([k, l]) => <button key={k} role="menuitemradio" aria-checked={f.sort === k} className={f.sort === k ? "on" : ""} onClick={() => { set({ sort: k }); setSortOpen(false); }}>{t(l)}</button>);

  return (
    <main className="wrap">
      <section className="cat-head">
        <h1 className="display">{imp ? t("Машины из Китая") : t("Каталог")}</h1>
        {imp && <p className="dim imp-lead">{t("Подержанные машины под заказ. Цена сразу под ключ: машина, доставка до Ташкента и растаможка.")} <Link className="link" href="/import/calc/">{t("Калькулятор растаможки")}</Link></p>}

        <div className="qs rise" style={{ ["--i" as string]: 4 }}>
          <form className="qbox" role="search" onSubmit={(e) => { e.preventDefault(); qRef.current?.blur(); setFocus(false); toResults(); }}>
            <Glyph name="search" s="md" />
            <input ref={qRef} value={f.q} className={fade ? "fade" : ""} placeholder={examples()[ex % examples().length]} aria-label={t("Поиск машины: модель, год, цена, город — как пишете продавцу")}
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
                <button key={ch.label} className="chip on" data-tip={t("Убрать из поиска")} onClick={() => set({ q: dropTokens(f.q, ch.tokens) })}>
                  {t(ch.label)}<Glyph name="x" s="xs" /></button>))}
            </>) : (
              <div className="chips scroll" style={{ margin: 0, padding: 0 }}>
                <button className={`chip ${f.low ? "on" : ""}`} onClick={() => set({ low: !f.low })}><Glyph name="percent" s="sm" />{t("Ниже рынка")}<span className="c">{fmt(lowCount)}</span></button>
                {downCount > 0 && <button className={`chip ${f.dn ? "on" : ""}`} onClick={() => set({ dn: !f.dn })}>{t("Подешевели")}<span className="c">{fmt(downCount)}</span></button>}
                {manCount > 0 && <button className={`chip ${f.pv ? "on" : ""}`} onClick={() => set({ pv: !f.pv })}>{t("Частники")}<span className="c">{fmt(manCount)}</span></button>}
                {tgCount > 0 && <button className={`chip ${f.tg ? "on" : ""}`} onClick={() => set({ tg: !f.tg })}>{t("Торг уместен")}<span className="c">{fmt(tgCount)}</span></button>}
                {COLS.filter((c) => !imp || (c.key !== "ino" && colFilter(c, items).mk)).map((c) => { const on = col === c.title; return (
                  <button key={c.key} className={`chip ${on ? "on" : ""}`} data-tip={t(c.sub)} onClick={() => set(on ? { mk: "", xmk: "", md: "" } : colFilter(c, items))}>{t(c.title)}</button>); })}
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
          {feed ? <FilterPanel f={eff} set={set} items={items} market={market} imp={imp} /> : <div style={{ padding: 20 }}><DotLoader /></div>}
        </aside>

        <section aria-label={t("Машины")} style={{ minWidth: 0 }}>
          <div className="res-top" ref={resultsTop}>
            <div className="found"><b className="tnum">{feed ? fmt(list.length) : "···"}</b><span className="unit">{plural(list.length, "машина", "машины", "машин")}</span></div>
            <button className="btn soft sm only-m" onClick={() => setSheet(true)}><Glyph name="sliders" s="sm" />{t("Фильтры")}{nActive > 0 && <span className="n">{nActive}</span>}</button>
            <div className="menu" ref={menu}>
              <button className="btn soft sm" onClick={() => setSortOpen(sortOpen ? false : matchMedia("(min-width: 900px)").matches ? "pop" : "sheet")} aria-haspopup="menu" aria-expanded={!!sortOpen} aria-label={`${t("Сортировка")}: ${sortLabel}`}>
                <Glyph name="sort" s="sm" /><span className="sort-l">{sortLabel}</span></button>
              {sortOpen === "pop" && <div className="pop" role="menu">{sorts}</div>}
            </div>
            <div className="seg" style={{ padding: 3 }} role="radiogroup" aria-label={t("Вид")}>
              <button role="radio" aria-checked={view === "grid"} aria-label={t("Плиткой")} className={view === "grid" ? "on" : ""} onClick={() => setView2("grid")} style={{ width: 40, padding: 0, display: "grid", placeItems: "center" }}><Glyph name="grid5" s="sm" /></button>
              <button role="radio" aria-checked={view === "rows"} aria-label={t("Списком")} className={view === "rows" ? "on" : ""} onClick={() => setView2("rows")} style={{ width: 40, padding: 0, display: "grid", placeItems: "center" }}><Glyph name="rows5" s="sm" /></button>
            </div>
            <button className="btn soft sm" onClick={saveSearch} aria-label={t("Сохранить поиск")} data-tip={t("Сохранить поиск")}><Glyph name="bell" s="sm" /><span className="save-l">{t("Сохранить")}</span></button>
          </div>

          {actives.length > 0 && (
            <div className="active">
              {actives.map((a) => (
                <button key={a.label} className="chip" onClick={() => set(Object.fromEntries(a.keys.map((k) => [k, EMPTY[k]])) as Partial<F>)}>
                  {a.label}<Glyph name="x" s="xs" /></button>))}
              <button className="chip" onClick={() => set({ ...EMPTY, q: f.q, sort: f.sort })} style={{ boxShadow: "none" }}><span className="dim">{t("Сбросить всё")}</span></button>
            </div>)}

          {feed && !imp && eff.md && eff.md !== OTHER_MODEL && (
            <ModelEntry mk={eff.mk} md={eff.md} items={items} deal={(y) => isLow(market(y)?.diff)} yFrom={eff.yFrom} yTo={eff.yTo} />)}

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

      {sortOpen === "sheet" && <Sheet title={t("Сортировка")} onClose={() => setSortOpen(false)}><div className="pop flat" role="menu">{sorts}</div></Sheet>}
      {sheet && feed && (
        <Sheet title={t("Фильтры")} onClose={() => setSheet(false)} foot={<>
          <button className="btn ghost" onClick={() => set({ ...EMPTY, q: f.q, sort: f.sort })}>{t("Сбросить")}</button>
          <button className="btn" onClick={() => { setSheet(false); toResults(); }}>{t("Показать {n}", { n: fmt(list.length) })}</button>
        </>}>
          <FilterPanel f={eff} set={set} items={items} market={market} imp={imp} />
        </Sheet>)}
    </main>
  );
}
