"use client";
// Рынок модели. Market — большой блок для страницы /market/: график «цена — пробег», фильтры, весь список с сортировкой.
// MarketSimple — короткий вывод на странице машины: сколько обычно стоят такие, где эта машина среди них, ссылка на весь рынок.
// Фильтры сужают сравнение (годы, коробка, топливо, регион) и пересчитывают всё в блоке: вывод, числа, график, список.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Car, LOW, TRANS, ago, fmt, fuelLabel, isRs, plural } from "@/lib/data";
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
        {near ? <>Цена как у большинства похожих</> : cheaper >= 50 ? <>Дешевле, чем <span className={diff <= LOW ? "acc" : ""}>{cheaper}%</span> похожих</> : <>Дороже, чем {100 - cheaper}% похожих</>}
      </p>
      <div className="mk-scale">
        <span className="mk-me" style={{ left: at(c.p) }}>эта машина</span>
        <DotHisto bins={bins} rows={6} mark={bin(c.p)} />
        <div className="mk-ax">
          <span>{fmt(lo)} $</span>
          <i className="mk-tick" style={{ left: at(med) }} />
          <span className="mk-md" style={{ left: at(med) }}>обычно {fmt(med)} $</span>
          <span>{fmt(hi)} $</span>
        </div>
      </div>
      <div className="mk-facts">
        <div><span className="sm dim">Обычно такие стоят</span><b className="tnum">{fmt(med)} $</b></div>
        <div><span className="sm dim">Эта машина</span><b className={`tnum ${diff <= LOW ? "acc" : ""}`}>{near ? "в рынке" : `на ${fmt(gap)} $ ${diff < 0 ? "дешевле" : "дороже"}`}</b></div>
        <div><span className="sm dim">Похожих в продаже</span><b className="tnum">{peers.length}</b></div>
      </div>
      <Link href={`/market/?id=${c.id}`} className="btn ghost mk-go">Смотреть весь рынок {c.md}<span aria-hidden>→</span></Link>
    </div>
  );
}

const short = (v: number) => (v >= 1000 ? `${fmt(Math.round(v / 1000))} тыс.` : fmt(v));

export function Market({ c, items }: { c: Car; items: Car[] }) {
  const router = useRouter();
  const [on, setOn] = useState<Set<F>>(new Set());
  const [hov, setHov] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const [span, setSpan] = useState<Span>(1);
  const [sort, setSort] = useState<Sort>("p");
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const base = useMemo(() => peersOf(c, items, span), [c, items, span]);

  const filters: { k: F; label: string; test: (y: Car) => boolean }[] = [
    c.y ? { k: "y" as F, label: `${c.y} год`, test: (y: Car) => y.y === c.y } : null,
    c.tr ? { k: "tr" as F, label: TRANS[c.tr], test: (y: Car) => y.tr === c.tr } : null,
    c.f ? { k: "f" as F, label: fuelLabel(c.f), test: (y: Car) => y.f === c.f } : null,
    c.rg ? { k: "rg" as F, label: c.rg, test: (y: Car) => y.rg === c.rg } : null,
  ].filter((x): x is { k: F; label: string; test: (y: Car) => boolean } => !!x);
  const peers = base.filter((y) => filters.every((f) => !on.has(f.k) || f.test(y)));
  const toggle = (k: F) => { const s = new Set(on); if (s.has(k)) s.delete(k); else s.add(k); setOn(s); setAll(false); };

  if (!c.p) return null;
  const enough = peers.length >= 3;
  const med = enough ? median(peers.map((y) => y.p!)) : 0;
  const diff = enough ? (c.p - med) / med : 0;
  const cheaper = enough ? Math.round((peers.filter((y) => y.p! > c.p!).length / peers.length) * 100) : 0;

  // график: x — пробег, y — цена. Машины без пробега есть в списке, но не на графике.
  const H = w < 560 ? 300 : 440, L = 64, R = 16, T = 16, B = 32;
  const pts = [...peers, c].filter((y) => y.km != null);
  const kmMax = Math.max(1, ...pts.map((y) => y.km!)), pMin = Math.min(...pts.map((y) => y.p!)), pMax = Math.max(...pts.map((y) => y.p!));
  const pad = (pMax - pMin) * 0.08 || pMax * 0.1;
  const y0 = Math.max(0, pMin - pad), y1 = pMax + pad;
  const X = (km: number) => L + (km / (kmMax * 1.04)) * (w - L - R);
  const Y = (p: number) => T + (1 - (p - y0) / (y1 - y0)) * (H - T - B);
  const lowY = Y(Math.max(y0, med * (1 + LOW)));
  const hovered = hov == null ? null : hov === c.id ? c : peers.find((y) => y.id === hov) ?? null;

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    let best: Car | null = null, bd = 28;
    for (const y of pts) { const d = Math.hypot(X(y.km!) - px, Y(y.p!) - py); if (d < bd) { bd = d; best = y; } }
    setHov(best?.id ?? null);
  };
  const open = (y: Car | null) => { if (y && y.id !== c.id) router.push(`/car/?id=${y.id}`); };

  // весь список: эта машина на своём месте; сначала — по 20 соседей с каждой стороны
  const key = (y: Car) => (sort === "p" ? y.p! : sort === "km" ? y.km ?? Infinity : -(y.y ?? 0));
  const rows = [...peers, c].sort((a, b) => key(a) - key(b) || a.p! - b.p!);
  const at = rows.findIndex((y) => y.id === c.id);
  const shown = all ? rows : rows.slice(Math.max(0, at - 20), at + 21);

  return (
    <div className="mk-card panel">
      <div className="mk-f" role="group" aria-label="С чем сравнивать">
        <span className="sm dim">Годы</span>
        {c.y ? ([[1, `${c.y - 1}–${c.y + 1}`], [2, `${c.y - 2}–${c.y + 2}`], [99, "Все годы"]] as [Span, string][]).map(([k, l]) =>
          <button key={k} className={`chip ${span === k ? "on" : ""}`} aria-pressed={span === k} onClick={() => { setSpan(k); setAll(false); }}>{l}</button>) : null}
        <span className="sm dim mk-sep">Только</span>
        {filters.map((f) => <button key={f.k} className={`chip ${on.has(f.k) ? "on" : ""}`} aria-pressed={on.has(f.k)} onClick={() => toggle(f.k)}>{f.label}</button>)}
      </div>

      {!enough ? <p className="sm dim" style={{ margin: 0 }}>Таких машин в продаже меньше трёх — сравнивать не с чем. Снимите один из фильтров.</p> : <>
        <p className="mk-h">
          {cheaper >= 50 ? <>Дешевле, чем <span className={diff <= LOW ? "acc" : ""}>{cheaper}%</span> похожих</> : <>Дороже, чем {100 - cheaper}% похожих</>}
        </p>
        <div className="mk-nums">
          <div><b className={`num-m ${diff <= LOW ? "acc" : ""}`}>{fmt(c.p)} $</b><span className="sm dim">эта машина</span></div>
          <div><b className="num-m">{fmt(med)} $</b><span className="sm dim">обычная цена</span></div>
          <div><b className="num-m">{diff > 0 ? "+" : diff < 0 ? "−" : ""}{Math.abs(Math.round(diff * 100))}%</b><span className="sm dim">к рынку · {peers.length} {plural(peers.length, "машина", "машины", "машин")}</span></div>
        </div>

        <div className="mk-plot" ref={box}>
          {w > 0 && <svg width={w} height={H} role="img" aria-label={`Цена и пробег: ${peers.length} похожих машин и эта`}
            onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHov(null)} onClick={() => open(hovered)}
            style={{ cursor: hovered && hovered.id !== c.id ? "pointer" : "default" }}>
            <rect className="zone" x={L} y={lowY} width={w - L - R} height={Math.max(0, H - B - lowY)} />
            <text className="zl" x={w - R - 8} y={H - B - 8} textAnchor="end">дешевле рынка</text>
            {ticks(y0, y1).map((v) => <g key={v}><line className="grid" x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} /><text className="tk" x={L - 10} y={Y(v) + 4} textAnchor="end">{fmt(v)} $</text></g>)}
            {ticks(0, kmMax, w < 560 ? 3 : 5).map((v) => <text key={v} className="tk" x={X(v)} y={H - 10} textAnchor="middle">{v === 0 ? "0 км" : short(v)}</text>)}
            <line className="med" x1={L} x2={w - R} y1={Y(med)} y2={Y(med)} />
            <text className="ml" x={L + 8} y={Y(med) - 8}>обычная цена · {fmt(med)} $</text>
            {pts.filter((y) => y.id !== c.id).map((y) => <circle key={y.id} className={`pt ${hov === y.id ? "h" : ""}`} cx={X(y.km!)} cy={Y(y.p!)} r={hov === y.id ? 6 : 4} />)}
            {c.km != null && <circle className="me" cx={X(c.km)} cy={Y(c.p)} r={7} />}
          </svg>}
          <span className="mk-x sm dim">пробег →</span>
          {hovered && hovered.km != null && (
            <div className="tip" style={{ left: Math.min(w - 210, Math.max(0, X(hovered.km) - 100)), top: Math.max(0, Y(hovered.p!) - 92) }}>
              <b className="tnum">{fmt(hovered.p!)} $</b>
              <span className="sm dim">{[hovered.y, hovered.km === 0 ? "без пробега" : `${fmt(hovered.km)} км`, hovered.ct ?? hovered.rg].filter(Boolean).join(" · ")}</span>
              <span className="sm">{hovered.id === c.id ? "эта машина" : hovered.p! === c.p ? "столько же" : `${hovered.p! > c.p ? "дороже" : "дешевле"} на ${fmt(Math.abs(hovered.p! - c.p))} $`}</span>
            </div>)}
        </div>

        <div className="mk-f" role="group" aria-label="Порядок списка">
          <span className="sm dim">Список</span>
          {([["p", "по цене"], ["km", "по пробегу"], ["y", "сначала новее"]] as [Sort, string][]).map(([k, l]) =>
            <button key={k} className={`chip ${sort === k ? "on" : ""}`} aria-pressed={sort === k} onClick={() => { setSort(k); setAll(false); }}>{l}</button>)}
        </div>
        <div className="mk-list">
          {shown.map((y) => {
            const me = y.id === c.id;
            const inner = <>
              <i />
              <b className="tnum">{fmt(y.p!)} $</b>
              <span className="tnum">{y.y ?? "—"}</span>
              <span className="tnum">{y.km == null ? "—" : y.km === 0 ? "без пробега" : `${fmt(y.km)} км`}</span>
              <span className="c">{me ? "эта машина" : y.ct ?? y.rg ?? "Узбекистан"}</span>
              <span className="a">{ago(y.d)}</span>
            </>;
            return me ? <div key={y.id} className="r me">{inner}</div>
              : <Link key={y.id} href={`/car/?id=${y.id}`} className={`r ${hov === y.id ? "h" : ""}`} onPointerEnter={() => setHov(y.id)} onPointerLeave={() => setHov(null)}>{inner}</Link>;
          })}
          {!all && rows.length > shown.length && <button className="link" onClick={() => setAll(true)}>Показать все {rows.length}</button>}
        </div>
        <p className="sm dim" style={{ margin: 0 }}>
          {diff <= LOW ? "Заметно ниже обычной цены — проверьте документы и историю: так бывает и при срочной продаже, и при скрытых проблемах."
            : diff >= 0.1 ? "Выше обычной цены — возможно, лучше комплектация или состояние. Сравните с соседями по списку."
              : "Цена в рынке. Наведите на точку или строку, чтобы сравнить с конкретной машиной; клик откроет её."}
        </p>
      </>}
    </div>
  );
}
