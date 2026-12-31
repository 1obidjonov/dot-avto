"use client";
// Точечная сцена: машина собирается из шума точек, включает фары и уезжает. Вход в админку, отправленная заявка.
import { useEffect, useRef } from "react";
import { CAR } from "./dots";

export type SceneMode = "idle" | "lit" | "go";
const W = 32, H = 11, WHEELS = [[7, 8], [24, 8]] as const;
const SPOKE = [[1, 0], [1, 1], [0, 1], [-1, 1]] as const;
type Dot = { x: number; y: number; fx: number; fy: number; d: number; acc: boolean };

export function CarScene({ mode = "idle", onGone, className = "", y = 0.5, max = 17 }: { mode?: SceneMode; onGone?: () => void; className?: string; y?: number; max?: number }) {
  const cv = useRef<HTMLCanvasElement>(null), m = useRef(mode), gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => { m.current = mode; if (mode === "go" && matchMedia("(prefers-reduced-motion: reduce)").matches) gone.current?.(); cv.current?.dispatchEvent(new Event("mode")); }, [mode]);
  useEffect(() => {
    const c = cv.current!, ctx = c.getContext("2d")!, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, g = 10, ox = 0, oy = 0, raf = 0, seen = true, ink = "10,10,10", red = "215,25,33", px = -1e4, py = -1e4;
    let light = 0, shift = 0, speed = 0, roll = 0, last = 0, fired = false;
    const born = performance.now(), dots: Dot[] = [];
    // псевдослучайность от номера точки: сборка одинакова при каждом открытии
    const rnd = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
    CAR.forEach((row, yy) => [...row].forEach((ch, xx) => {
      if (ch === "." || (yy === 8 && WHEELS.some(([a]) => Math.abs(xx - a) <= 1))) return;
      const i = yy * W + xx;
      dots.push({ x: xx, y: yy, fx: xx + (rnd(i) - 0.5) * 46, fy: yy + (rnd(i + 999) - 0.5) * 26, d: rnd(i + 77) * 500, acc: ch === "o" });
    }));
    const tint = () => {
      const s = getComputedStyle(c), rgb = (v: string) => { const x = v.trim().replace("#", ""); return [0, 2, 4].map((k) => parseInt(x.slice(k, k + 2), 16)).join(","); };
      ink = rgb(s.getPropertyValue("--fg")); red = rgb(s.getPropertyValue("--acc"));
    };
    const size = () => {
      const r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      w = r.width; h = r.height; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      g = Math.min(max, (w * 0.86) / W, (h * 0.86) / (H + 2));
      ox = Math.round((w / g - W) / 2); oy = Math.round((h * y) / g - H / 2);
      tint();
    };
    const dot = (x: number, yy: number, r: number, a: number, col = ink) => { if (a <= 0.01) return; ctx.beginPath(); ctx.arc((x + 0.5) * g, (yy + 0.5) * g, r * g, 0, 7); ctx.fillStyle = `rgba(${col},${Math.min(1, a)})`; ctx.fill(); };
    const draw = (t: number) => {
      const dt = Math.min(50, t - (last || t)); last = t;
      const on = m.current !== "idle", go = m.current === "go" && t - born > 1300;
      light += ((on ? 1 : 0) - light) * (still ? 1 : 1 - Math.exp(-dt / 140));
      speed = go ? speed + dt * 0.00009 : speed * Math.exp(-dt / 300);
      // уехала, но сцена осталась: возвращаемся с другой стороны и встаём на место
      if (!go && shift < -ox) shift = w / g - ox + 2;
      if (!go && shift > 0) { const s = shift * Math.min(1, dt / 420); shift = shift < 0.03 ? 0 : shift - s; roll += s; }
      shift -= speed * dt; roll += speed * dt * 0.9;
      ctx.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / g), rows = Math.ceil(h / g), lx = ox + 1 + shift, ly = oy + 6;
      for (let yy = 0; yy < rows; yy++) for (let xx = 0; xx < cols; xx++) {
        const wave = still ? 0.4 : (Math.sin(t / 1900 + xx * 0.28 + yy * 0.2) + 1) / 2;
        let r = 0.09 + wave * 0.03, a = 0.1 + wave * 0.07;
        // свет фар: точки в конусе растут
        const dx = lx - xx, dy = Math.abs(yy - ly - dx * 0.05);
        if (light > 0.01 && dx > 0) { const edge = dx * 0.24 + 0.9, k = Math.max(0, 1 - dy / edge) * Math.max(0, 1 - dx / 24) * light; r += k * 0.24; a += k * 0.6; }
        const near = Math.hypot((xx + 0.5) * g - px, (yy + 0.5) * g - py);
        if (near < 90) { const k = 1 - near / 90; r += k * 0.1; a += k * 0.25; }
        dot(xx, yy, r, a);
      }
      for (const d of dots) {
        const k0 = still ? 1 : Math.min(1, Math.max(0, (t - born - d.d) / 900)), k = 1 - Math.pow(1 - k0, 4);
        const xx = ox + d.fx + (d.x - d.fx) * k + shift, yy = oy + d.fy + (d.y - d.fy) * k;
        ctx.clearRect((xx + 0.02) * g, (yy + 0.02) * g, g * 0.96 * k, g * 0.96 * k);
        dot(xx, yy, 0.34, 0.15 + 0.85 * k, d.acc ? red : ink);
        if (d.acc && light > 0.05) dot(xx, yy, 0.34 + light * 0.3, light * 0.25, red);
      }
      if (still || t - born > 900) {
        const [sx, sy] = SPOKE[((Math.floor(roll * 1.4) % 4) + 4) % 4];
        for (const [a, b] of WHEELS) for (const s of [-1, 0, 1]) dot(ox + a + shift + sx * s, oy + b - sy * s, 0.34, 1);
      }
      if (go && !fired && ox + W + shift < -2) { fired = true; speed = 0; gone.current?.(); }
      if (seen && !still) raf = requestAnimationFrame(draw);
    };
    const wake = () => { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(draw); };
    const re = () => { size(); wake(); };
    const move = (e: PointerEvent) => { if (e.pointerType === "touch") return; const r = c.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); }), ro = new ResizeObserver(re), mq = matchMedia("(prefers-color-scheme: dark)");
    size(); io.observe(c); ro.observe(c); mq.addEventListener("change", re); c.addEventListener("mode", wake); addEventListener("pointermove", move);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); mq.removeEventListener("change", re); c.removeEventListener("mode", wake); removeEventListener("pointermove", move); };
  }, [y, max]);
  return <canvas ref={cv} className={`scene ${className}`} aria-hidden />;
}
