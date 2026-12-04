"use client";
// Живые детали из лендингов семьи dot (dot/app/ld.tsx): точечное поле первого экрана, бегущая строка,
// появление блоков при прокрутке, счётчики и картина ночи для подвала.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Блок проявляется, когда доезжает до экрана. */
export function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (still()) { setOn(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`rv ${on ? "on" : ""} ${className}`}>{children}</div>;
}

/** Число добегает от нуля до значения, когда появляется. */
export function Count({ v, pre = "" }: { v: number | null; pre?: string }) {
  const [x, setX] = useState(0);
  useEffect(() => {
    if (v == null) return;
    if (still()) { setX(v); return; }
    const t0 = performance.now();
    let raf = 0;
    const f = (t: number) => { const k = Math.min(1, (t - t0) / 1100); setX(Math.round(v * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [v]);
  return <>{v == null ? "—" : pre + String(x).replace(/\B(?=(\d{3})+(?!\d))/g, " ")}</>;
}

/** Бегущая строка: слова-ссылки пиксельным шрифтом, точка между ними, каждая четвёртая — красная. */
export function Strip({ items }: { items: { label: string; n?: string; href: string }[] }) {
  if (!items.length) return <div className="strip" aria-hidden><div /></div>;
  return (
    <div className="strip">
      <div>{[0, 1].map((k) => items.map((w, i) => (
        <Link key={`${k}-${i}`} href={w.href} tabIndex={k ? -1 : 0} aria-hidden={k ? true : undefined}>{w.label}{w.n && <small>{w.n}</small>}<i /></Link>)))}</div>
    </div>
  );
}

/** Точечное поле: точки дышат волной и тянутся к курсору; четыре случайные — красные. Цвет — из темы. */
export function DotField() {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current!;
    const ctx = c.getContext("2d")!;
    const reduce = still();
    let w = 0, h = 0, raf = 0, visible = true, ink = "17,17,17";
    const gap = 26;
    const mouse = { x: -999, y: -999, tx: -999, ty: -999 };
    const accents = new Set<number>();
    const tint = () => {
      const d = document.createElement("i");
      d.style.color = "var(--fg)"; c.parentElement!.appendChild(d);
      const m = getComputedStyle(d).color.match(/\d+/g);
      d.remove();
      if (m) ink = m.slice(0, 3).join(",");
    };
    const size = () => {
      const r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      w = r.width; h = r.height; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      accents.clear(); const n = Math.ceil(w / gap) * Math.ceil(h / gap);
      for (let k = 0; k < 4; k++) accents.add(Math.floor(Math.random() * n));
      tint();
    };
    const draw = (t: number) => {
      mouse.x += (mouse.tx - mouse.x) * 0.12; mouse.y += (mouse.ty - mouse.y) * 0.12;
      ctx.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / gap), rows = Math.ceil(h / gap);
      let k = 0;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++, k++) {
        const px = x * gap + gap / 2, py = y * gap + gap / 2;
        const near = Math.max(0, 1 - Math.hypot(px - mouse.x, py - mouse.y) / 170);
        const wave = reduce ? 0 : (Math.sin(t / 1400 + x * 0.35 + y * 0.22) + 1) / 2;
        const r = 1.1 + wave * 0.5 + near * near * 4.2;
        const acc = accents.has(k);
        ctx.beginPath(); ctx.arc(px, py, acc ? r + 1.6 : r, 0, Math.PI * 2);
        ctx.fillStyle = acc ? "#d71921" : `rgba(${ink},${0.12 + near * 0.75 + wave * 0.06})`;
        ctx.fill();
      }
      if (visible && !reduce) raf = requestAnimationFrame(draw);
    };
    const move = (e: PointerEvent) => { const r = c.getBoundingClientRect(); mouse.tx = e.clientX - r.left; mouse.ty = e.clientY - r.top; };
    const leave = () => { mouse.tx = -999; mouse.ty = -999; };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduce) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } });
    const theme = new MutationObserver(() => { tint(); if (reduce) draw(0); });
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const re = () => { size(); if (reduce) draw(0); };
    size(); draw(0); io.observe(c);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    mq.addEventListener("change", re);
    const parent = c.parentElement!;
    addEventListener("resize", re); parent.addEventListener("pointermove", move); parent.addEventListener("pointerleave", leave);
    return () => { cancelAnimationFrame(raf); io.disconnect(); theme.disconnect(); mq.removeEventListener("change", re); removeEventListener("resize", re); parent.removeEventListener("pointermove", move); parent.removeEventListener("pointerleave", leave); };
  }, []);
  return <canvas ref={cv} className="field" aria-hidden />;
}

/** Ночь из точек для подвала: горизонт, горы, море и одно красное солнце. Курсор чуть сдвигает картину. */
export function Night() {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => paintNight(cv.current!), []);
  return <figure className="night"><canvas ref={cv} role="img" aria-label="Ночь из точек: горы, море и красное солнце, к которому по воде идёт светлая дорожка" /></figure>;
}

// Картина ночи из футера семьи dot (dot/app/ld.tsx, paintNight): горы, море и одно красное солнце.
// Перенесена как есть, только ниже по высоте. Возвращает уборку для useEffect.
export function paintNight(cv: HTMLCanvasElement) {
  const ctx = cv.getContext('2d')!
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const sky = document.createElement('canvas'), sctx = sky.getContext('2d')!
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const vals = Array.from({ length: 512 }, () => rnd())
  const noise = (x: number) => { const i = Math.floor(x), fr = x - i, a = vals[i & 511], b = vals[(i + 1) & 511]; const s = fr * fr * (3 - 2 * fr); return a + (b - a) * s }
  const fbm = (x: number) => noise(x) * .55 + noise(x * 2.1 + 31) * .28 + noise(x * 4.7 + 77) * .17
  type Star = { x: number; y: number; r: number; ph: number; sp: number; big: boolean }
  type Row = { t: number; y: number; sp: number; r: number; xs: { x: number; j: number }[]; ph: number }
  let W = 0, H = 0, dpr = 1, hz = 0, stars: Star[] = [], rows: Row[] = [], visible = true, raf = 0
  const sun = { x: 0, y: 0, r: 0 }
  const t0 = performance.now()
  const mouse = { x: .5, y: .5, tx: .5, ty: .5 }
  const smooth = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
  function build() {
    seed = 7
    W = cv.parentElement!.clientWidth
    H = Math.round(Math.max(380, Math.min(860, W * .44)))
    dpr = Math.min(2, devicePixelRatio || 1)
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px'
    sky.width = cv.width; sky.height = cv.height
    hz = H * .52
    const u = Math.min(W, H * 1.6) / 1000
    sun.x = W * .64; sun.r = Math.max(26, 92 * u); sun.y = hz - sun.r * .42
    const far = (x: number) => hz - (Math.pow(fbm(x / W * 5 + 3), 2.2) * .9 + .04) * H * .34 * smooth(x / W, .5, 1.0)
    const near = (x: number) => hz - (Math.pow(fbm(x / W * 3.4 + 11), 1.8) * .95 + .02) * H * .46 * (1 - smooth(x / W, .0, .42))
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    sctx.clearRect(0, 0, W, H)
    const N = Math.round(W * hz / 13)
    for (let i = 0; i < N; i++) {
      const x = rnd() * W, y = rnd() * hz
      const v = y / hz
      const dx = x - sun.x, dy = y - sun.y, d2 = (dx * dx + dy * dy * 2.2) / (sun.r * sun.r)
      const p = .025 + .5 * Math.pow(v, 6) + .9 * Math.exp(-d2 / 9)
      if (rnd() > p) continue
      if (y > Math.min(far(x), near(x))) continue
      const bright = Math.min(1, .12 + p * .8)
      const r = (.45 + rnd() * .55 + Math.exp(-d2 / 30) * .5) * Math.max(.8, u * 1.2)
      sctx.fillStyle = `rgba(242,242,242,${bright.toFixed(3)})`
      sctx.beginPath(); sctx.arc(x, y, r, 0, 7); sctx.fill()
    }
    for (const [ridge, a, step] of [[far, .55, 3.2], [near, .8, 3.6]] as [(x: number) => number, number, number][]) {
      for (let x = 0; x < W; x += step * Math.max(1, u)) {
        const y = ridge(x)
        if (y >= hz - .5) continue
        sctx.fillStyle = `rgba(242,242,242,${a})`
        sctx.beginPath(); sctx.arc(x, y, .9 * Math.max(.9, u * 1.3), 0, 7); sctx.fill()
        if (rnd() < .5) { const yy = y + rnd() * (hz - y) * .5; sctx.fillStyle = `rgba(242,242,242,${(a * .25).toFixed(2)})`; sctx.beginPath(); sctx.arc(x + rnd() * 3, yy, .7 * Math.max(.8, u), 0, 7); sctx.fill() }
      }
    }
    for (let x = 0; x < W; x += 2.4) { sctx.fillStyle = 'rgba(242,242,242,.5)'; sctx.fillRect(x, hz - .5, 1.1, 1.1) }
    stars = []
    for (let i = 0; i < Math.round(W / 9); i++) {
      const x = rnd() * W, y = Math.pow(rnd(), 1.6) * hz * .62
      if (y > Math.min(far(x), near(x)) - 8) continue
      stars.push({ x, y, r: (.8 + rnd() * 1.5) * Math.max(.9, u), ph: rnd() * 6.28, sp: .6 + rnd() * 1.6, big: rnd() < .06 })
    }
    rows = []
    const K = Math.round(56 + H / 18)
    for (let i = 0; i < K; i++) {
      const t = (i + 1) / K
      const y = hz + (H - hz) * Math.pow(t, 1.9)
      const sp = (2.6 + t * t * 26) * Math.max(.85, u)
      const r = (.45 + t * t * 3.1) * Math.max(.85, u)
      const xs: { x: number; j: number }[] = []; const off = rnd() * sp
      for (let x = -sp * 2 + off; x < W + sp * 2; x += sp) xs.push({ x, j: rnd() })
      rows.push({ t, y, sp, r, xs, ph: rnd() * 6.28 })
    }
    frame(performance.now())
  }
  function frame(now: number) {
    const time = reduce ? 0 : (now - t0) / 1000
    mouse.x += (mouse.tx - mouse.x) * .05; mouse.y += (mouse.ty - mouse.y) * .05
    const par = mouse.x - .5, parY = mouse.y - .5
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height)
    ctx.drawImage(sky, -par * 10 * dpr, -parY * 4 * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (const s of stars) {
      const a = .35 + .65 * Math.pow(.5 + .5 * Math.sin(time * s.sp + s.ph), 3)
      ctx.fillStyle = `rgba(242,242,242,${a.toFixed(3)})`
      const x = s.x - par * 5, y = s.y - parY * 2
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, 7); ctx.fill()
      if (s.big) { ctx.globalAlpha = a * .5; ctx.fillRect(x - s.r * 4, y - .4, s.r * 8, .8); ctx.fillRect(x - .4, y - s.r * 4, .8, s.r * 8); ctx.globalAlpha = 1 }
    }
    const sx = sun.x - par * 10, sy = sun.y - parY * 4 + (reduce ? 0 : Math.sin(time * .25) * sun.r * .04)
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, hz); ctx.clip()
    ctx.fillStyle = '#d71921'; ctx.beginPath(); ctx.arc(sx, sy, sun.r, 0, 7); ctx.fill()
    ctx.restore()
    ctx.fillStyle = '#f2f2f2'
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i], t = row.t
      const shift = -par * 34 * t
      const amp = 1 + t * 9
      const pathW = sun.r * (.35 + t * 3.2)
      const pathX = sx + (sx - W / 2) * t * .35 + shift
      for (const d of row.xs) {
        const x = d.x + shift
        if (x < -10 || x > W + 10) continue
        const wv = Math.sin(x * .012 / (1 + t * 2) + time * .9 + row.ph) * .6 + Math.sin(x * .031 + time * 1.7 + i * .7) * .4
        const y = row.y + wv * amp - parY * 8 * t
        const dx = Math.abs(x - pathX) / pathW
        let a = .06 + t * .26 + wv * .05
        let r = row.r
        if (dx < 1) {
          const core = Math.pow(1 - dx, 1.6)
          const glint = .5 + .5 * Math.sin(time * (2.2 + d.j * 3) + d.j * 40 + i)
          a = Math.max(a, core * (.5 + .5 * glint))
          r *= 1 + core * .7 * glint
        }
        ctx.globalAlpha = Math.min(1, Math.max(.04, a))
        if (r < 1.1) ctx.fillRect(x - r, y - r, r * 2, r * 2)
        else { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill() }
      }
    }
    ctx.globalAlpha = 1
    // Сверху звёзды проявляются из чёрного блока над футером — без шва.
    const top = ctx.createLinearGradient(0, 0, 0, H * .14)
    top.addColorStop(0, 'rgba(0,0,0,1)'); top.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, H * .14)
    const g = ctx.createLinearGradient(0, H * .82, 0, H)
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)')
    ctx.fillStyle = g; ctx.fillRect(0, H * .82, W, H * .18)
  }
  const loop = (now: number) => { frame(now); raf = visible ? requestAnimationFrame(loop) : 0 }
  const start = () => { if (!raf && !reduce) raf = requestAnimationFrame(loop) }
  const move = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); mouse.tx = (e.clientX - r.left) / r.width; mouse.ty = (e.clientY - r.top) / r.height }
  const leave = () => { mouse.tx = .5; mouse.ty = .5 }
  cv.addEventListener('pointermove', move); cv.addEventListener('pointerleave', leave)
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start() })
  io.observe(cv)
  let rt: ReturnType<typeof setTimeout> | undefined
  const resize = () => { clearTimeout(rt); rt = setTimeout(build, 150) }
  addEventListener('resize', resize)
  build(); start()
  return () => { cancelAnimationFrame(raf); raf = 0; io.disconnect(); removeEventListener('resize', resize); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerleave', leave); clearTimeout(rt) }
}
