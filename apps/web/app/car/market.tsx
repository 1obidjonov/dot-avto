"use client";
import { t, tv } from "@/lib/i18n";
// Рынок модели.
// MarketSimple — короткий вывод на странице машины: сколько обычно стоят такие, где эта машина среди них, ссылка на весь рынок.
// Market — большой блок /market/?id= вокруг одной машины; ModelMarket — /market/?mk=&md= по всей модели, вход из каталога.
// Оба: график «цена — пробег», фильтры, весь список с сортировкой. Фильтры пересчитывают всё в блоке: вывод, числа, график, список.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Car, LOW, TRANS, ago, fmt, fmtKm, fuelLabel, isRs, place, plural } from "@/lib/data";
import { DotHisto } from "../dots";

type F = "y" | "tr" | "f" | "rg";
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const nice = (span: number, n = 4) => {
  const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), k = raw / p;
  return (k < 1.5 ? 1 : k < 3 ? 2 : k < 7 ? 5 : 10) * p;
};
const ticks = (lo: number, hi: number, n = 4) => {
  const st = nice(hi - lo || 1, n), out: number[] = [];
  for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) out.push(v);
  return out;
};
type Span = 1 | 2 | 99;
type Sort = "p" | "km" | "y";

/** Похожие: та же модель, год ± span, без рассрочек. Цены в 2,5 раза ниже или выше обычной — почти всегда ошибка в объявлении. */
export function peersOf(c: Car, items: Car[], span: Span = 1) {
  const raw = items.filter((y) => y.id !== c.id && y.mk === c.mk && y.md === c.md && y.p && !isRs(y) && (span === 99 || (y.y && c.y && Math.abs(y.y - c.y) <= span)));
  if (!raw.length) return raw;
  const med = median(raw.map((y) => y.p!));
  return raw.filter((y) => y.p! > med / 2.5 && y.p! < med * 2.5);
}

/** Вся модель в продаже. Ошибки в цене отсекаем по своему году: старая машина вдвое дешевле новой — это не ошибка. */
export function modelOf(mk: string, md: string, items: Car[]) {
  const raw = items.filter((y) => y.mk === mk && y.md === md && y.p && !isRs(y));
  if (!raw.length) return raw;
  const all = median(raw.map((y) => y.p!)), by = new Map<number, number[]>();
  for (const y of raw) if (y.y) (by.get(y.y) ?? by.set(y.y, []).get(y.y)!).push(y.p!);
  const meds = new Map([...by].filter(([, a]) => a.length >= 3).map(([k, a]) => [k, median(a)]));
  return raw.filter((y) => { const m = (y.y && meds.get(y.y)) || all; return y.p! > m / 2.5 && y.p! < m * 2.5; });
}

/** На странице машины: понятный вывод одной фразой, точки цен на одной шкале и ссылка на большой рынок. */
export function MarketSimple({ c, items }: { c: Car; items: Car[] }) {
  const peers = useMemo(() => peersOf(c, items), [c, items]);
  if (peers.length < 5 || !c.p) return null;
  const ps = peers.map((y) => y.p!), med = median(ps);
  const lo = Math.min(c.p, ...ps), hi = Math.max(c.p, ...ps), N = 18;
  const bin = (p: number) => Math.min(N - 1, Math.floor(((p - lo) / (hi - lo || 1)) * N));
  const bins = Array(N).fill(0) as number[];
  for (const p of [...ps, c.p]) bins[bin(p)]++;
  const at = (p: number) => `${Math.min(88, Math.max(12, ((bin(p) + 0.5) / N) * 100))}%`;
  const diff = (c.p - med) / med, gap = Math.abs(c.p - med);
  const cheaper = Math.round((ps.filter((p) => p > c.p!).length / ps.length) * 100);
  const near = Math.abs(diff) < 0.05;
  return (
    <div className="mk-card panel mk-simple">
      <p className="mk-h">
        {near ? <>{t("Цена как у большинства похожих")}</> : cheaper >= 50 ? <>{t("Дешевле, чем")} <span className={diff <= LOW ? "acc" : ""}>{cheaper}%</span> {t("похожих")}</> : <>{t("Дороже, чем {n}% похожих", { n: 100 - cheaper })}</>}
      </p>
      <div className="mk-scale">
        <span className="mk-me" style={{ left: at(c.p) }}>{t("эта машина")}</span>
        <DotHisto bins={bins} rows={6} mark={bin(c.p)} />
        <div className="mk-ax">
          <span>{fmt(lo)} $</span>
          <i className="mk-tick" style={{ left: at(med) }} />
          <span className="mk-md" style={{ left: at(med) }}>{t("обычно {p} $", { p: fmt(med) })}</span>
          <span>{fmt(hi)} $</span>
        </div>
      </div>
      <div className="mk-facts">
        <div><span className="sm dim">{t("Обычно такие стоят")}</span><b className="tnum">{fmt(med)} $</b></div>
        <div><span className="sm dim">{t("Эта машина")}</span><b className={`tnum ${diff <= LOW ? "acc" : ""}`}>{near ? t("в рынке") : t(diff < 0 ? "на {p} $ дешевле" : "на {p} $ дороже", { p: fmt(gap) })}</b></div>
        <div><span className="sm dim">{t("Похожих в продаже")}</span><b className="tnum">{peers.length}</b></div>
      </div>
      <Link href={`/market/?id=${c.id}`} className="btn ghost mk-go">{t("Смотреть весь рынок {md}", { md: c.md })}<span aria-hidden>→</span></Link>
    </div>
  );
}

const short = (v: number) => (v >= 1000 ? `${fmt(Math.round(v / 1000))} ${t("тыс.")}` : fmt(v));
const kmText = (km?: number | null) => (km == null ? "—" : fmtKm(km)!);
type Hov = { hov: number | null; setHov: (id: number | null) => void };

/** График «цена — пробег». me — красная точка; deal — машины дешевле рынка своего года (в рынке модели). */
function Scatter({ cars, me, med, deal, hov, setHov, label }: Hov & { cars: Car[]; me?: Car; med: number; deal?: (y: Car) => boolean; label: string }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // машины без пробега есть в списке, но не на графике
  const H = w < 560 ? 300 : 440, L = 64, R = 16, T = 16, B = 32;
  // Редкие машины с огромным пробегом растягивают шкалу и сжимают всё остальное к левому краю:
  // шкалу ведём до 95-й доли пробегов (эта машина видна всегда), остальные — только в списке.
  const withKm = (me ? [...cars, me] : cars).filter((y) => y.km != null);
  const kms = withKm.map((y) => y.km!).sort((a, b) => a - b);
  const p95 = kms[Math.floor((kms.length - 1) * 0.95)] ?? 0;
  const cut = kms.length >= 20 && kms[kms.length - 1] > p95 * 1.25 ? Math.max(p95 * 1.1, me?.km ?? 0) : Infinity;
  const pts = withKm.filter((y) => y.km! <= cut);
  const hidden = withKm.length - pts.length;
  const kmMax = Math.max(1, ...pts.map((y) => y.km!)), pMin = Math.min(...pts.map((y) => y.p!)), pMax = Math.max(...pts.map((y) => y.p!));
  const pad = (pMax - pMin) * 0.08 || pMax * 0.1;
  const y0 = Math.max(0, pMin - pad), y1 = pMax + pad;
  const X = (km: number) => L + (km / (kmMax * 1.04)) * (w - L - R);
  const Y = (p: number) => T + (1 - (p - y0) / (y1 - y0)) * (H - T - B);
  const lowY = Y(Math.max(y0, med * (1 + LOW)));
  const hovered = hov == null ? null : pts.find((y) => y.id === hov) ?? null;
  const dense = pts.length > 200;

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    let best: Car | null = null, bd = 28;
    for (const y of pts) { const d = Math.hypot(X(y.km!) - px, Y(y.p!) - py); if (d < bd) { bd = d; best = y; } }
    setHov(best?.id ?? null);
  };
  const open = (y: Car | null) => { if (y && y.id !== me?.id) router.push(`/car/?id=${y.id}`); };
  const vs = (y: Car) => {
    if (me) return y.id === me.id ? t("эта машина") : y.p === me.p ? t("столько же") : t(y.p! > me.p! ? "дороже на {p} $" : "дешевле на {p} $", { p: fmt(Math.abs(y.p! - me.p!)) });
    return deal?.(y) ? t("дешевле рынка для своего года") : y.p! === med ? t("обычная цена") : t(y.p! > med ? "дороже обычной на {p} $" : "дешевле обычной на {p} $", { p: fmt(Math.abs(y.p! - med)) });
  };

  return (
    <div className="mk-plot" ref={box}>
      {w > 0 && <svg width={w} height={H} role="img" aria-label={label} className={dense ? "dense" : ""}
        onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHov(null)} onClick={() => open(hovered)}
        style={{ cursor: hovered && hovered.id !== me?.id ? "pointer" : "default" }}>
        {!deal && <>
          <rect className="zone" x={L} y={lowY} width={w - L - R} height={Math.max(0, H - B - lowY)} />
          <text className="zl" x={w - R - 8} y={H - B - 8} textAnchor="end">{t("дешевле рынка")}</text></>}
        {ticks(y0, y1).map((v) => <g key={v}><line className="grid" x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} /><text className="tk" x={L - 10} y={Y(v) + 4} textAnchor="end">{fmt(v)} $</text></g>)}
        {ticks(0, kmMax, w < 560 ? 3 : 5).map((v) => <text key={v} className="tk" x={X(v)} y={H - 10} textAnchor="middle">{v === 0 ? `0 ${t("км")}` : short(v)}</text>)}
        <line className="med" x1={L} x2={w - R} y1={Y(med)} y2={Y(med)} />
        <text className="ml" x={L + 8} y={Y(med) - 8}>{t("обычная цена")} · {fmt(med)} $</text>
        {pts.filter((y) => y.id !== me?.id).map((y) => <circle key={y.id} className={`pt ${deal?.(y) ? "dl" : ""} ${hov === y.id ? "h" : ""}`} cx={X(y.km!)} cy={Y(y.p!)} r={hov === y.id ? 6 : dense ? 3 : 4} />)}
        {me?.km != null && <circle className="me" cx={X(me.km)} cy={Y(me.p!)} r={7} />}
      </svg>}
      <span className="mk-x sm dim">{hidden > 0 && <>{t("{n} {u} с пробегом больше {km} км — только в списке", { n: hidden, u: plural(hidden, "машина", "машины", "машин"), km: short(cut) })} · </>}{t("пробег")} →</span>
      {hovered && (
        <div className="tip" style={{ left: Math.min(w - 210, Math.max(0, X(hovered.km!) - 100)), top: Math.max(0, Y(hovered.p!) - 92) }}>
          <b className="tnum">{fmt(hovered.p!)} $</b>
          <span className="sm dim">{[hovered.y, kmText(hovered.km), hovered.ct ?? hovered.rg].filter(Boolean).join(" · ")}</span>
          <span className="sm">{vs(hovered)}</span>
        </div>)}
    </div>
  );
}

/** Весь список с сортировкой. С машиной — она на своём месте и по 20 соседей вокруг; без неё — первые 40. */
function Rows({ cars, me, deal, hov, setHov }: Hov & { cars: Car[]; me?: Car; deal?: (y: Car) => boolean }) {
  const [sort, setSort] = useState<Sort>("p");
  const [all, setAll] = useState(false);
  useEffect(() => setAll(false), [cars]);
  const key = (y: Car) => (sort === "p" ? y.p! : sort === "km" ? y.km ?? Infinity : -(y.y ?? 0));
  const rows = (me ? [...cars, me] : cars).slice().sort((a, b) => key(a) - key(b) || a.p! - b.p!);
  const at = me ? rows.findIndex((y) => y.id === me.id) : 0;
  const shown = all ? rows : me ? rows.slice(Math.max(0, at - 20), at + 21) : rows.slice(0, 40);
  return <>
    <div className="mk-f" role="group" aria-label={t("Порядок списка")}>
      <span className="sm dim">{t("Список")}</span>
      {([["p", "по цене"], ["km", "по пробегу"], ["y", "сначала новее"]] as [Sort, string][]).map(([k, l]) =>
        <button key={k} className={`chip ${sort === k ? "on" : ""}`} aria-pressed={sort === k} onClick={() => { setSort(k); setAll(false); }}>{t(l)}</button>)}
    </div>
    <div className="mk-list">
      {shown.map((y) => {
        const isMe = y.id === me?.id;
        const inner = <>
          <i />
          <b className="tnum">{fmt(y.p!)} $</b>
          <span className="tnum">{y.y ?? "—"}</span>
          <span className="tnum">{kmText(y.km)}</span>
          <span className="c">{isMe ? t("эта машина") : place(y, "Узбекистан")}</span>
          <span className="a">{ago(y.d)}</span>
        </>;
        return isMe ? <div key={y.id} className="r me">{inner}</div>
          : <Link key={y.id} href={`/car/?id=${y.id}`} className={`r ${deal?.(y) ? "dl" : ""} ${hov === y.id ? "h" : ""}`} onPointerEnter={() => setHov(y.id)} onPointerLeave={() => setHov(null)}>{inner}</Link>;
      })}
      {!all && rows.length > shown.length && <button className="link" onClick={() => setAll(true)}>{t("Показать все {n}", { n: rows.length })}</button>}
    </div>
  </>;
}

/** Рынок вокруг одной машины: /market/?id=. */
export function Market({ c, items }: { c: Car; items: Car[] }) {
  const [on, setOn] = useState<Set<F>>(new Set());
  const [hov, setHov] = useState<number | null>(null);
  const [span, setSpan] = useState<Span>(1);
  const base = useMemo(() => peersOf(c, items, span), [c, items, span]);

  const filters: { k: F; label: string; test: (y: Car) => boolean }[] = [
    c.y ? { k: "y" as F, label: t("{y} год", { y: c.y }), test: (y: Car) => y.y === c.y } : null,
    c.tr ? { k: "tr" as F, label: TRANS[c.tr], test: (y: Car) => y.tr === c.tr } : null,
    c.f ? { k: "f" as F, label: fuelLabel(c.f), test: (y: Car) => y.f === c.f } : null,
    c.rg ? { k: "rg" as F, label: tv(c.rg), test: (y: Car) => y.rg === c.rg } : null,
  ].filter((x): x is { k: F; label: string; test: (y: Car) => boolean } => !!x);
  const peers = useMemo(() => base.filter((y) => filters.every((f) => !on.has(f.k) || f.test(y))), [base, on]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (k: F) => { const s = new Set(on); if (s.has(k)) s.delete(k); else s.add(k); setOn(s); };

  if (!c.p) return null;
  const enough = peers.length >= 3;
  const med = enough ? median(peers.map((y) => y.p!)) : 0;
  const diff = enough ? (c.p - med) / med : 0;
  const cheaper = enough ? Math.round((peers.filter((y) => y.p! > c.p!).length / peers.length) * 100) : 0;

  return (
    <div className="mk-card panel">
      <div className="mk-f" role="group" aria-label={t("С чем сравнивать")}>
        <span className="sm dim">{t("Годы")}</span>
        {c.y ? ([[1, `${c.y - 1}–${c.y + 1}`], [2, `${c.y - 2}–${c.y + 2}`], [99, t("Все годы")]] as [Span, string][]).map(([k, l]) =>
          <button key={k} className={`chip ${span === k ? "on" : ""}`} aria-pressed={span === k} onClick={() => setSpan(k)}>{l}</button>) : null}
        <span className="sm dim mk-sep">{t("Только")}</span>
        {filters.map((f) => <button key={f.k} className={`chip ${on.has(f.k) ? "on" : ""}`} aria-pressed={on.has(f.k)} onClick={() => toggle(f.k)}>{f.label}</button>)}
      </div>

      {!enough ? <p className="sm dim" style={{ margin: 0 }}>{t("Таких машин в продаже меньше трёх — сравнивать не с чем. Снимите один из фильтров.")}</p> : <>
        <p className="mk-h">
          {cheaper >= 50 ? <>{t("Дешевле, чем")} <span className={diff <= LOW ? "acc" : ""}>{cheaper}%</span> {t("похожих")}</> : <>{t("Дороже, чем {n}% похожих", { n: 100 - cheaper })}</>}
        </p>
        <div className="mk-nums">
          <div><b className={`num-m ${diff <= LOW ? "acc" : ""}`}>{fmt(c.p)} $</b><span className="sm dim">{t("эта машина")}</span></div>
          <div><b className="num-m">{fmt(med)} $</b><span className="sm dim">{t("обычная цена")}</span></div>
          <div><b className="num-m">{diff > 0 ? "+" : diff < 0 ? "−" : ""}{Math.abs(Math.round(diff * 100))}%</b><span className="sm dim">{t("к рынку")} · {peers.length} {plural(peers.length, "машина", "машины", "машин")}</span></div>
        </div>
        <Scatter cars={peers} me={c} med={med} hov={hov} setHov={setHov} label={t("Цена и пробег: {n} похожих машин и эта", { n: peers.length })} />
        <Rows cars={peers} me={c} hov={hov} setHov={setHov} />
        <p className="sm dim" style={{ margin: 0 }}>
          {t(diff <= LOW ? "Заметно ниже обычной цены — проверьте документы и историю: так бывает и при срочной продаже, и при скрытых проблемах."
            : diff >= 0.1 ? "Выше обычной цены — возможно, лучше комплектация или состояние. Сравните с соседями по списку."
              : "Цена в рынке. Наведите на точку или строку, чтобы сравнить с конкретной машиной; клик откроет её.")}
        </p>
      </>}
    </div>
  );
}

/** Рынок всей модели: /market/?mk=&md=&yFrom=&yTo=. Красные точки — дешевле рынка своего года (как метка в ленте). */
export function ModelMarket({ mk, md, items, deal, yFrom, yTo }: { mk: string; md: string; items: Car[]; deal: (y: Car) => boolean; yFrom?: number; yTo?: number }) {
  const base = useMemo(() => modelOf(mk, md, items), [mk, md, items]);
  const years = useMemo(() => [...new Set(base.map((y) => y.y).filter(Boolean) as number[])].sort((a, b) => a - b), [base]);
  const [from, setFrom] = useState(yFrom ?? 0), [to, setTo] = useState(yTo ?? 0);
  const [tr, setTr] = useState(""), [f, setF] = useState("");
  const [hov, setHov] = useState<number | null>(null);
  const has = (k: "tr" | "f") => [...new Set(base.map((y) => y[k]).filter(Boolean) as string[])];
  const cars = useMemo(() => base.filter((y) => (!from || (y.y ?? 0) >= from) && (!to || (y.y ?? 9999) <= to) && (!tr || y.tr === tr) && (!f || y.f === f)), [base, from, to, tr, f]);

  if (!base.length) return null;
  const enough = cars.length >= 3;
  const med = enough ? median(cars.map((y) => y.p!)) : 0;
  const deals = cars.filter(deal).length;
  const ps = cars.map((y) => y.p!).sort((a, b) => a - b);
  const q = (k: number) => ps[Math.min(ps.length - 1, Math.floor(ps.length * k))];
  const span = from || to ? (from && to ? (from === to ? t("{y} года", { y: from }) : `${from}–${to}`) : from ? t("с {y} года", { y: from }) : t("до {y} года", { y: to })) : "";

  return (
    <div className="mk-card panel">
      <div className="mk-f" role="group" aria-label={t("Какие машины показать")}>
        <span className="sm dim">{t("Годы")}</span>
        <select className="mk-sel" aria-label={t("Год от")} value={from} onChange={(e) => setFrom(+e.target.value)}>
          <option value={0}>{t("с любого")}</option>{years.map((y) => <option key={y} value={y}>{t("с {y}", { y })}</option>)}</select>
        <select className="mk-sel" aria-label={t("Год до")} value={to} onChange={(e) => setTo(+e.target.value)}>
          <option value={0}>{t("по любой")}</option>{years.map((y) => <option key={y} value={y}>{t("по {y}", { y })}</option>)}</select>
        {has("tr").length > 1 && <><span className="sm dim mk-sep">{t("Коробка")}</span>
          {has("tr").map((k) => <button key={k} className={`chip ${tr === k ? "on" : ""}`} aria-pressed={tr === k} onClick={() => setTr(tr === k ? "" : k)}>{TRANS[k] ?? k}</button>)}</>}
        {has("f").length > 1 && <><span className="sm dim mk-sep">{t("Топливо")}</span>
          {has("f").map((k) => <button key={k} className={`chip ${f === k ? "on" : ""}`} aria-pressed={f === k} onClick={() => setF(f === k ? "" : k)}>{fuelLabel(k)}</button>)}</>}
      </div>

      {!enough ? <p className="sm dim" style={{ margin: 0 }}>{t("Таких машин в продаже меньше трёх. Расширьте годы или снимите фильтр.")}</p> : <>
        <p className="mk-h">{t("Обычно {md} стоит {p} $", { md: `${md}${span ? ` ${span}` : ""}`, p: fmt(med) })}</p>
        <div className="mk-nums wide">
          <div><b className="num-m">{fmt(q(0.25))}–{fmt(q(0.75))} $</b><span className="sm dim">{t("половина машин в этих ценах")}</span></div>
          <div><b className={`num-m ${deals ? "acc" : ""}`}>{fmt(deals)}</b><span className="sm dim">{t("дешевле рынка своего года")}</span></div>
          <div><b className="num-m">{fmt(cars.length)}</b><span className="sm dim">{plural(cars.length, "машина", "машины", "машин")} {t("в продаже")}</span></div>
        </div>
        <Scatter cars={cars} med={med} deal={deal} hov={hov} setHov={setHov} label={t("Цена и пробег: {n} машин {md}", { n: cars.length, md })} />
        <Rows cars={cars} deal={deal} hov={hov} setHov={setHov} />
        <p className="sm dim" style={{ margin: 0 }}>{t("Красные — дешевле обычной цены для своего года минимум на {n}%. Наведите на точку или строку, клик откроет машину.", { n: Math.round(-LOW * 100) })}</p>
      </>}
    </div>
  );
}

/** Вход в рынок модели из каталога: короткая сводка цен и точки цен на одной шкале. */
export function ModelEntry({ mk, md, items, deal, yFrom, yTo }: { mk: string; md: string; items: Car[]; deal: (y: Car) => boolean; yFrom?: string; yTo?: string }) {
  const make = mk || items.find((y) => y.md === md)?.mk || "";
  const cars = useMemo(() => modelOf(make, md, items).filter((y) => (!yFrom || (y.y ?? 0) >= +yFrom) && (!yTo || (y.y ?? 9999) <= +yTo)), [make, md, items, yFrom, yTo]);
  if (cars.length < 5) return null;
  const ps = cars.map((y) => y.p!), med = median(ps), lo = Math.min(...ps), hi = Math.max(...ps), N = 28;
  const bins = Array(N).fill(0) as number[];
  for (const p of ps) bins[Math.min(N - 1, Math.floor(((p - lo) / (hi - lo || 1)) * N))]++;
  const deals = cars.filter(deal).length;
  const qs = new URLSearchParams({ mk: make, md, ...(yFrom ? { yFrom } : {}), ...(yTo ? { yTo } : {}) });
  return (
    <Link href={`/market/?${qs}`} className="mk-entry panel">
      <span className="mk-e-t">
        <b>{t("Рынок {x}", { x: md })}</b>
        <span className="sm dim">{t("Обычно {p} $ · {n} в продаже", { p: fmt(med), n: fmt(cars.length) })}{deals ? ` · ${t("{n} дешевле рынка", { n: fmt(deals) })}` : ""}</span>
      </span>
      <DotHisto bins={bins} rows={4} mark={Math.min(N - 1, Math.floor(((med - lo) / (hi - lo || 1)) * N))} />
      <span className="mk-e-go">{t("Цены и пробег")} <span aria-hidden>→</span></span>
    </Link>
  );
}
