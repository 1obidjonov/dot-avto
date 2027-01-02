"use client";
// Витрина в точках: одна точка — одна машина. Слева дешёвые, справа дорогие; подсветка отвечает на вопрос.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { FUEL, n, pct, usd } from "../../../lib/labels";

export type Dot = { id: number; t: string; p: number; e: number; d: number | null; ph: string; f: string; low: boolean; pin: boolean; fresh: boolean };
const LENS: [string, string, (d: Dot) => boolean][] = [
  ["all", "Все", () => true], ["low", "Дешевле рынка", (d) => d.low], ["ev", "Электро", (d) => d.f === "ev"], ["hy", "Гибриды", (d) => ["phev", "erev", "hybrid"].includes(d.f)],
  ["fresh", "Новые за неделю", (d) => d.fresh], ["pin", "Закреплённые", (d) => d.pin], ["loss", "Дешевле закупки", (d) => d.e < 0],
];
const H = 264, TICKS = [5, 7, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300];
export function Stock({ dots, photo }: { dots: Dot[]; photo: string }) {
  const r = useRouter(), cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0), [lens, setLens] = useState("all"), [hit, setHit] = useState<{ d: Dot; x: number; y: number } | null>(null), touch = useRef(false);
  const fn = LENS.find(([k]) => k === lens)![2], lit = useMemo(() => dots.filter(fn), [dots, fn]);
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(e.contentRect.width)); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  const map = useMemo(() => {
    if (!w) return null;
    const ps = dots.map((d) => d.p).sort((a, b) => a - b), lo = Math.log(ps[Math.floor(ps.length * 0.004)] * 0.97), hi = Math.log(ps[Math.ceil(ps.length * 0.99) - 1] * 1.03);
    const at = (p: number) => Math.min(0.9999, Math.max(0, (Math.log(p) - lo) / (hi - lo)));
    for (let g = 15; ; g -= 0.5) {
      const cols = Math.floor(w / g), bins: Dot[][] = Array.from({ length: cols }, () => []);
      for (const d of dots) bins[Math.floor(at(d.p) * cols)].push(d);
      if (Math.max(...bins.map((b) => b.length)) * g <= H || g <= 3.5) { bins.forEach((b) => b.sort((a, z) => Number(z.low) - Number(a.low) || a.p - z.p)); return { g, cols, bins, at, spots: bins.flatMap((b, x) => b.map((d, y) => ({ d, x, y }))) }; }
    }
  }, [dots, w]);
  const born = useRef(0);
  useEffect(() => {
    const c = cv.current; if (!map || !c) return;
    const ctx = c.getContext("2d")!, dpr = Math.min(2, devicePixelRatio || 1), still = matchMedia("(prefers-reduced-motion: reduce)").matches, set = new Set(lit.map((d) => d.id));
    c.width = w * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let raf = 0; born.current ||= performance.now();
    const draw = (t: number) => {
      const s = getComputedStyle(c), fg = s.getPropertyValue("--fg"), ghost = s.getPropertyValue("--ghost"), acc = s.getPropertyValue("--acc"), age = still ? 1e6 : t - born.current;
      ctx.clearRect(0, 0, w, H);
      for (const { d, x, y } of map.spots) {
        const k = Math.min(1, Math.max(0, (age - x * 7 - y * 14) / 420)); if (!k) continue;
        const e = 1 - Math.pow(1 - k, 3), on = set.has(d.id), me = hit?.d.id === d.id;
        ctx.beginPath(); ctx.arc((x + 0.5) * map.g, H - (y + 0.5) * map.g - (1 - e) * (H - y * map.g), map.g * (me ? 0.62 : 0.38), 0, 7);
        ctx.fillStyle = me || (on && (lens === "low" || lens === "loss")) ? acc : on ? fg : ghost; ctx.fill();
      }
      if (age < 1900) raf = requestAnimationFrame(draw);
    };
    const go = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }, mq = matchMedia("(prefers-color-scheme: dark)");
    go(); mq.addEventListener("change", go);
    return () => { cancelAnimationFrame(raf); mq.removeEventListener("change", go); };
  }, [map, lit, hit, w, lens]);
  const pick = (e: React.PointerEvent) => {
    if (!map) return null;
    const b = cv.current!.getBoundingClientRect(), mx = e.clientX - b.left, my = H - (e.clientY - b.top), set = new Set(lit.map((d) => d.id));
    let best: { d: Dot; x: number; y: number } | null = null, dist = 22;
    for (const s of map.spots) { if (!set.has(s.d.id)) continue; const q = Math.hypot((s.x + 0.5) * map.g - mx, (s.y + 0.5) * map.g - my); if (q < dist) { dist = q; best = { d: s.d, x: (s.x + 0.5) * map.g, y: H - (s.y + 0.5) * map.g }; } }
    return best;
  };
  const mid = [...lit].map((d) => d.p).sort((a, b) => a - b)[lit.length >> 1], earn = [...lit].map((d) => d.e).sort((a, b) => a - b)[lit.length >> 1];
  const ticks: number[] = [];
  if (map) { let last = -99; for (const t of TICKS) { const x = map.at(t * 1000) * w; if (x > 30 && x < w - 100 && x - last > 74) { ticks.push(t); last = x; } } }
  return <section className="a-stock">
    <div className="st-h"><div><span className="num">{n(lit.length)}</span><p>{lens === "all" ? "машин на витрине" : `из ${n(dots.length)}`}{lit.length > 0 && <span className="dim">Обычно {usd(mid)} под ключ, заработок {usd(earn)}</span>}</p></div>
      <div className="chips">{LENS.map(([k, l, f]) => { const c = dots.filter(f).length; return (c > 0 || k === "all") && <button key={k} className={`chip ${lens === k ? "on" : ""}`} aria-pressed={lens === k} onClick={() => { setLens(k); setHit(null); }}>{l}{k !== "all" && <span className="c">{n(c)}</span>}</button>; })}</div></div>
    <div className="st-b" ref={box} onPointerLeave={() => !touch.current && setHit(null)}>
      <canvas ref={cv} style={{ height: H, cursor: hit ? "pointer" : "default" }} role="img" aria-label={`${n(lit.length)} машин по цене под ключ. Список — в разделе «Машины».`}
        onPointerMove={(e) => { if (e.pointerType !== "touch") { touch.current = false; const x = pick(e); if (x?.d.id !== hit?.d.id) setHit(x); } }}
        onPointerUp={(e) => { const x = pick(e); touch.current = e.pointerType === "touch"; if (!x) return setHit(null); if (touch.current && x.d.id !== hit?.d.id) return setHit(x); r.push(`/import/cars/${x.d.id}/`); }} />
      {map && <div className="st-x" aria-hidden>{ticks.map((t) => <span key={t} style={{ left: `${map.at(t * 1000) * 100}%` }}>{t} тыс. $</span>)}<span className="end">и дороже</span></div>}
      {hit && <div className="st-t" style={{ left: Math.min(Math.max(hit.x, 120), w - 120), top: hit.y, ["--up" as string]: hit.y > 190 ? "-100%" : "0%", marginTop: hit.y > 190 ? -14 : 14 }}><img src={photo + hit.d.ph} alt="" referrerPolicy="no-referrer" /><b>{hit.d.t}</b><span className="num-s">{usd(hit.d.p)}</span><small>{FUEL[hit.d.f]}, заработок {usd(hit.d.e)}{hit.d.d != null && `, ${pct(hit.d.d)} к рынку`}</small></div>}
    </div></section>;
}
