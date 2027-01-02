"use client";
import { t } from "@/lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Car, isLow, OTHER_MODEL, fmt, marketIndex, isPrivate, isRs } from "@/lib/data";
import { COLS, colFilter, colOf } from "@/lib/collections";
import { AGES, EMPTY, type F, type FKey, FUEL_GROUPS, brands, matcher } from "@/lib/filters";
import { norm } from "@/lib/search";
import { DotHisto, Glyph } from "./dots";

type Set = (p: Partial<F>) => void;
type Mk = ReturnType<typeof marketIndex>;

const countBy = <T,>(xs: Car[], key: (c: Car) => T | null | undefined) => {
  const m = new Map<T, number>();
  for (const c of xs) { const k = key(c); if (k != null && k !== "") m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
};

/** Выпадающий список с поиском внутри и счётчиками. */
function Combo({ value, placeholder, options, onPick, label }: {
  value: string; placeholder: string; options: [string, number][]; onPick: (v: string) => void; label: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector(".list")?.scrollIntoView({ block: "nearest" });  // внизу окна список уходил за край
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  const list = useMemo(() => {
    const n = norm(q);
    return n ? options.filter(([o]) => [o, t(o)].some((v) => norm(v).includes(n) || norm(v).split(" ").some((w) => w.startsWith(n)))) : options;
  }, [q, options]);
  const pick = (v: string) => { onPick(v); setOpen(false); setQ(""); };
  return (
    <div className="combo" ref={box}>
      {open ? (
        <input className="inp" autoFocus placeholder={t("Найти: {x}", { x: label.toLowerCase() })} value={q} aria-label={label}
          onChange={(e) => { setQ(e.target.value); setHi(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
            if (e.key === "Enter") { e.preventDefault(); pick(hi === 0 ? "" : list[hi - 1]?.[0] ?? ""); }
            if (e.key === "Escape") setOpen(false);
          }} />
      ) : (
        <button type="button" className="val" onClick={() => setOpen(true)} aria-haspopup="listbox" aria-label={`${label}: ${value ? t(value) : placeholder}`}>
          <span className={value ? "" : "ph-t"}>{value ? t(value) : placeholder}</span><Glyph name="down" s="sm" />
        </button>
      )}
      {open && (
        <div className="list" role="listbox">
          <button type="button" className={hi === 0 ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => pick("")}>{placeholder}</button>
          {list.slice(0, 120).map(([o, n], i) => (
            <button type="button" key={o} role="option" aria-selected={o === value} className={hi === i + 1 || o === value ? "on" : ""}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}>
              <span>{t(o)}</span><span className="c">{fmt(n)}</span>
            </button>))}
          {list.length === 0 && <p className="sm dim" style={{ padding: "8px 12px", margin: 0 }}>{t("Ничего не нашлось")}</p>}
        </div>
      )}
    </div>
  );
}

function Switch({ on, label, count, onToggle, glyph }: { on: boolean; label: string; count?: number; onToggle: () => void; glyph?: Parameters<typeof Glyph>[0]["name"] }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="sw" onClick={onToggle} disabled={!on && count === 0}
      style={!on && count === 0 ? { opacity: 0.4 } : undefined}>
      <span className="t">{glyph && <Glyph name={glyph} s="sm" />}{label}</span>
      {count != null && <span className="c">{fmt(count)}</span>}
      <span className="tg" aria-hidden />
    </button>
  );
}

/** Марки: подборки одним нажатием, затем любую марку можно включить (показывать только её и другие отмеченные) или скрыть. */
function Brands({ f, set, makes, items, imp }: { f: F; set: Set; makes: [string, number][]; items: Car[]; imp: boolean }) {
  const [all, setAll] = useState(false);
  const [q, setQ] = useState("");
  const inc = brands(f.mk), exc = brands(f.xmk);
  const col = colOf(f.mk, f.xmk, items);
  const put = (mk: string[], xmk: string[]) => set({ mk: mk.join(","), xmk: xmk.join(","), md: "" });
  const toggle = (m: string) => inc.includes(m) ? put(inc.filter((x) => x !== m), exc) : put([...inc, m], exc.filter((x) => x !== m));
  const hide = (m: string) => exc.includes(m) ? put(inc, exc.filter((x) => x !== m)) : put(inc.filter((x) => x !== m), [...exc, m]);
  // отмеченные и скрытые — всегда наверху, даже если их нет в выдаче
  const known = new Map(makes);
  const rows: [string, number][] = [...inc, ...exc].filter((m) => !known.has(m)).map((m) => [m, 0] as [string, number]).concat(makes);
  const n = norm(q);
  // отмеченные — наверху, скрытые — внизу, остальные — по числу машин
  const rank = (m: string) => (inc.includes(m) ? 0 : exc.includes(m) ? 2 : 1);
  const list = n ? rows.filter(([m]) => norm(m).includes(n)) : rows.slice().sort((a, b) => rank(a[0]) - rank(b[0]));
  const shown = all || n ? list : list.slice(0, 8);
  return (
    <div className="brands">
      <div className="chips">
        <button className={`chip ${!inc.length && !exc.length ? "on" : ""}`} onClick={() => put([], [])}>{t("Все марки")}</button>
        {COLS.filter((c) => !imp || (c.key !== "ino" && colFilter(c, items).mk)).map((c) => <button key={c.key} className={`chip ${col?.key === c.key ? "on" : ""}`} data-tip={t(c.sub)}
          onClick={() => { const v = colFilter(c, items); set(col?.key === c.key ? { mk: "", xmk: "", md: "" } : v); }}>{t(c.title)}</button>)}
      </div>
      {exc.length > 0 && <p className="sm dim br-hid">{t("Скрыто:")} {exc.length <= 3 ? exc.join(", ") : t("{a} и ещё {n}", { a: exc.slice(0, 3).join(", "), n: exc.length - 3 })}
        <button className="link" onClick={() => put(inc, [])}>{t("вернуть")}</button></p>}
      {(all || rows.length > 8) && <input className="inp br-q" placeholder={t("Найти марку")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Найти марку")} />}
      <div className="br-list" role="group" aria-label={t("Марки")}>
        {shown.map(([m, c]) => {
          const on = inc.includes(m), off = exc.includes(m), dim = inc.length > 0 && !on;
          return (
            <div key={m} className={`br ${on ? "on" : ""} ${off ? "off" : ""} ${dim ? "dim" : ""}`}>
              <button type="button" className="br-m" role="checkbox" aria-checked={on} onClick={() => toggle(m)}>
                <span className="box" aria-hidden />{m}<span className="c">{off ? t("скрыта") : fmt(c)}</span></button>
              <button type="button" className="br-x" onClick={() => hide(m)} aria-label={`${off ? t("Вернуть") : t("Скрыть")} ${m}`} data-tip={off ? t("Вернуть") : t("Скрыть")}>
                <Glyph name={off ? "plus" : "x"} s="xs" /></button>
            </div>);
        })}
        {!n && rows.length > 8 && <button className="link" onClick={() => setAll(!all)}>{all ? t("Свернуть") : `${t("Все марки")} · ${rows.length}`}</button>}
      </div>
    </div>
  );
}

const BINS = 28;

export function FilterPanel({ f, set, items, market, imp = false }: { f: F; set: Set; items: Car[]; market: Mk; imp?: boolean }) {
  // счётчики вариантов: для каждого фильтра — по выборке без него самого
  // фильтр не тронут — выборка без него та же самая: общая на всех, а не отдельный проход по ленте
  const same = useMemo(() => items.filter(matcher(f, market)), [items, f, market]);
  const facet = (skip: FKey | FKey[]) => [skip].flat().every((k) => k !== "rs" && f[k] === EMPTY[k]) ? same : items.filter(matcher(f, market, skip));
  const makes = useMemo(() => [...countBy(facet(["mk", "xmk", "md"]), (c) => c.mk)].sort((a, b) => b[1] - a[1]), [items, f, market]);
  const one = brands(f.mk).length === 1 ? f.mk : "";
  const models = useMemo(() => !one ? [] : [...countBy(facet("md").filter((c) => c.mk === one), (c) => (c.md === OTHER_MODEL ? null : c.md))].sort((a, b) => b[1] - a[1]), [items, f, market]);
  const regions = useMemo(() => [...countBy(facet("rg"), (c) => c.rg)].sort((a, b) => b[1] - a[1]), [items, f, market]);
  const fuels = useMemo(() => countBy(facet("f"), (c) => (c.f === "gas_petrol" || c.f === "methane_petrol" ? "gas" : c.f)), [items, f, market]);
  const poss = useMemo(() => countBy(facet("ps"), (c) => (c.ps ? String(c.ps) : null)), [items, f, market]);
  const colors = useMemo(() => [...countBy(facet("cl"), (c) => c.cl)].sort((a, b) => b[1] - a[1]).slice(0, 10), [items, f, market]);
  const bodies = useMemo(() => [...countBy(facet("b"), (c) => c.b)].sort((a, b) => b[1] - a[1]), [items, f, market]);
  const priced = useMemo(() => facet(["pFrom", "pTo"]).filter((c) => c.p), [items, f, market]);
  const flags = useMemo(() => {
    const out: Record<string, number> = {};
    for (const k of ["low", "rs", "pz", "tg", "ob", "kr", "dr", "photo", "vid", "pl", "dn", "pv"] as FKey[]) {
      const xs = facet(k);
      out[k] = xs.filter((c) => k === "low" ? isLow(market(c)?.diff) : k === "photo" ? c.ph.length > 0 : k === "vid" ? !!c.rv : k === "rs" ? isRs(c) : k === "pv" ? isPrivate(c) : !!c[k as "pz"]).length;
    }
    return out;
  }, [items, f, market]);

  // гистограмма цен: шкала до 97-го перцентиля всей ленты (дорогие единичные машины — в последнем столбце)
  const PRICE_MAX = useMemo(() => {
    const ps = items.map((c) => c.p).filter(Boolean).sort((a, b) => a! - b!) as number[];
    return Math.max(10000, Math.ceil((ps[Math.floor(ps.length * 0.97)] ?? 60000) / 5000) * 5000);
  }, [items]);
  const bins = useMemo(() => {
    const b = Array<number>(BINS).fill(0);
    for (const c of priced) b[Math.min(BINS - 1, Math.floor((c.p! / PRICE_MAX) * BINS))]++;
    return b.map((v) => Math.sqrt(v));  // корень: видны и редкие цены, и пик
  }, [priced, PRICE_MAX]);
  const bw = PRICE_MAX / BINS;
  const sel: [number, number] | undefined = f.pFrom || f.pTo
    ? [Math.floor((+f.pFrom || 0) / bw), Math.min(BINS - 1, Math.floor(((+f.pTo || PRICE_MAX) - 1) / bw))] : undefined;
  const pick = (i: number) => {
    // нажатие на столбец: первый — «до», рядом с текущим краем — сдвигает край
    const lo = i * bw, hi = (i + 1) * bw;
    if (!f.pFrom && !f.pTo) set({ pFrom: String(lo), pTo: String(hi) });
    else if (lo < (+f.pFrom || 0)) set({ pFrom: String(lo) });
    else set({ pTo: String(hi) });
  };

  const tog = (k: FKey) => set({ [k]: !f[k] } as Partial<F>);
  const yearNow = new Date().getFullYear();

  return (
    <div className="fl">
      <div className="fg">
        <span className="lbl">{t("Марки")}</span>
        <Brands f={f} set={set} makes={makes} items={items} imp={imp} />
        {one && models.length > 0 && <div style={{ marginTop: 10 }}><Combo label={`${t("Модель")} ${one}`} value={f.md} placeholder={t("Любая модель")} options={models} onPick={(v) => set({ md: v })} /></div>}
      </div>

      <div className="fg">
        <div className="hd"><span className="lbl">{imp ? t("Цена под ключ, $") : t("Цена, $")}</span>{(f.pFrom || f.pTo) && <button className="link" onClick={() => set({ pFrom: "", pTo: "" })}>{t("сбросить")}</button>}</div>
        <DotHisto bins={bins} rows={8} sel={sel} onPick={pick} />
        <div className="mono dim" style={{ display: "flex", justifyContent: "space-between", margin: "0 0 10px", fontSize: 11 }}><span>0</span><span>{fmt(PRICE_MAX / 2)}</span><span>{fmt(PRICE_MAX)}+</span></div>
        <div className="pair">
          <label><span className="pre">{t("от")}</span><input className="inp" inputMode="numeric" value={f.pFrom ? fmt(+f.pFrom) : ""} placeholder="0" aria-label={t("Цена от")}
            onChange={(e) => set({ pFrom: e.target.value.replace(/\D/g, "") })} /></label>
          <label><span className="pre">{t("до")}</span><input className="inp" inputMode="numeric" value={f.pTo ? fmt(+f.pTo) : ""} placeholder={t("любая")} aria-label={t("Цена до")}
            onChange={(e) => set({ pTo: e.target.value.replace(/\D/g, "") })} /></label>
        </div>
        <div className="chips" style={{ marginTop: 12 }}>
          {(imp ? [15000, 20000, 30000, 50000] : [5000, 8000, 12000, 20000]).map((v) => (
            <button key={v} className={`chip ${f.pTo === String(v) && !f.pFrom ? "on" : ""}`} onClick={() => set({ pFrom: "", pTo: f.pTo === String(v) && !f.pFrom ? "" : String(v) })}>{t("до {v}", { v: fmt(v) })}</button>))}
        </div>
      </div>

      <div className="fg">
        <span className="lbl">{t("Год выпуска")}</span>
        <div className="pair">
          <label><span className="pre">{t("от")}</span><input className="inp" inputMode="numeric" maxLength={4} value={f.yFrom} placeholder="1990" aria-label={t("Год от")}
            onChange={(e) => set({ yFrom: e.target.value.replace(/\D/g, "") })} /></label>
          <label><span className="pre">{t("до")}</span><input className="inp" inputMode="numeric" maxLength={4} value={f.yTo} placeholder={String(yearNow)} aria-label={t("Год до")}
            onChange={(e) => set({ yTo: e.target.value.replace(/\D/g, "") })} /></label>
        </div>
        <div className="chips" style={{ marginTop: 12 }}>
          {(imp ? [yearNow - 1, yearNow - 2, yearNow - 3, yearNow - 5] : [yearNow - 1, 2020, 2015, 2010]).map((y) => (
            <button key={y} className={`chip ${f.yFrom === String(y) && !f.yTo ? "on" : ""}`} onClick={() => set({ yTo: "", yFrom: f.yFrom === String(y) && !f.yTo ? "" : String(y) })}>{t("от {v}", { v: y })}</button>))}
        </div>
      </div>

      <div className="fg">
        <span className="lbl">{t("Пробег")}</span>
        <div className="chips">
          {[30000, 60000, 100000, 150000].map((v) => (
            <button key={v} className={`chip ${f.kmTo === String(v) ? "on" : ""}`} onClick={() => set({ kmTo: f.kmTo === String(v) ? "" : String(v) })}>{t("до {v} тыс.", { v: fmt(v / 1000) })}</button>))}
        </div>
      </div>

      <div className="fg">
        <span className="lbl">{t("Коробка")}</span>
        <div className="seg" role="radiogroup" aria-label={t("Коробка")}>
          {[["", "Любая"], ["automatic", "Автомат"], ["manual", "Механика"]].map(([k, l]) => (
            <button key={k} role="radio" aria-checked={f.tr === k} className={f.tr === k ? "on" : ""} onClick={() => set({ tr: k })}>{t(l)}</button>))}
        </div>
      </div>

      <div className="fg">
        <span className="lbl">{t("Топливо")}</span>
        <div className="chips">
          {FUEL_GROUPS.filter(([k]) => !imp || k !== "gas").map(([k, l]) => {
            const n = fuels.get(k) ?? 0;
            return <button key={k} className={`chip ${f.f === k ? "on" : ""} ${!n && f.f !== k ? "zero" : ""}`} onClick={() => set({ f: f.f === k ? "" : k })}>{t(l)}<span className="c">{fmt(n)}</span></button>;
          })}
        </div>
      </div>

      {bodies.length > 0 && (
        <div className="fg">
          <span className="lbl">{t("Кузов")}</span>
          <div className="chips">
            {bodies.map(([k, n]) => <button key={k} className={`chip ${f.b === k ? "on" : ""}`} onClick={() => set({ b: f.b === k ? "" : k })}>{t(k)}<span className="c">{fmt(n)}</span></button>)}
          </div>
        </div>)}

      {!imp && <div className="fg">
        <span className="lbl">{t("Регион")}</span>
        <Combo label={t("Регион")} value={f.rg} placeholder={t("Весь Узбекистан")} options={regions} onPick={(v) => set({ rg: v })} />
      </div>}

      {poss.size > 0 && (
        <div className="fg">
          <span className="lbl">{t("Позиция комплектации")}</span>
          <div className="chips">
            {["1", "2", "3", "4"].map((k) => {
              const n = poss.get(k) ?? 0;
              return <button key={k} className={`chip ${f.ps === k ? "on" : ""} ${!n && f.ps !== k ? "zero" : ""}`} onClick={() => set({ ps: f.ps === k ? "" : k })}>{k}<span className="c">{fmt(n)}</span></button>;
            })}
          </div>
        </div>)}

      {colors.length > 0 && (
        <div className="fg">
          <span className="lbl">{t("Цвет")}</span>
          <div className="chips">
            {colors.map(([k, n]) => <button key={k} className={`chip ${f.cl === k ? "on" : ""}`} onClick={() => set({ cl: f.cl === k ? "" : k })}>{t(k)}<span className="c">{fmt(n)}</span></button>)}
          </div>
        </div>)}

      <div className="fg">
        <span className="lbl">{imp ? t("Дополнительно") : t("Состояние и сделка")}</span>
        <Switch on={f.low} label={t("Ниже рынка")} count={flags.low} onToggle={() => tog("low")} glyph="percent" />
        {!imp && <Switch on={f.dn} label={t("Подешевели")} count={flags.dn} onToggle={() => tog("dn")} glyph="down" />}
        {imp ? <Switch on={f.pl} label={t("Зарядка от розетки")} count={flags.pl} onToggle={() => tog("pl")} /> : <>
          <Switch on={f.pz} label={t("Чистая краска")} count={flags.pz} onToggle={() => tog("pz")} glyph="drop" />
          <Switch on={f.pv} label={t("Частники, без перекупов")} count={flags.pv} onToggle={() => tog("pv")} glyph="user" />
          <Switch on={f.tg} label={t("Торг уместен")} count={flags.tg} onToggle={() => tog("tg")} />
          <Switch on={f.kr} label={t("Возможен кредит")} count={flags.kr} onToggle={() => tog("kr")} />
          <Switch on={f.rs} label={t("Первый взнос или кредит")} count={flags.rs} onToggle={() => tog("rs")} />
          <Switch on={f.ob} label={t("Обмен")} count={flags.ob} onToggle={() => tog("ob")} />
          <Switch on={f.dr} label={t("Полный привод")} count={flags.dr} onToggle={() => tog("dr")} />
          <Switch on={f.vid} label={t("С видео")} count={flags.vid} onToggle={() => tog("vid")} glyph="play" />
          <Switch on={f.photo} label={t("Только с фото")} count={flags.photo} onToggle={() => tog("photo")} glyph="camera" />
        </>}
      </div>

      <div className="fg">
        <span className="lbl">{t("Опубликовано")}</span>
        <div className="seg" role="radiogroup" aria-label={t("Опубликовано")}>
          {[["", "Все"], ...AGES].map(([k, l]) => (
            <button key={k} role="radio" aria-checked={f.age === k} className={f.age === k ? "on" : ""} onClick={() => set({ age: k })}>{t(l)}</button>))}
        </div>
      </div>
    </div>
  );
}

export const isEmpty = (f: F) => (Object.keys(EMPTY) as FKey[]).every((k) => k === "sort" || f[k] === EMPTY[k]);
