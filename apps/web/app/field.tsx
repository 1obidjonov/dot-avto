"use client";
// Живые детали из лендингов семьи dot (dot/app/ld.tsx): тихое точечное поле первого экрана, бегущая строка,
// появление блоков при прокрутке, счётчики.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Видно ли элемент на экране (один раз: дальше остаётся true). */
export function useInView<T extends HTMLElement>(threshold = 0.3) {
  const ref = useRef<T>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, on] as const;
}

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

/** Точечное поле первого экрана: еле заметные точки медленно дышат волной. Цвет — из темы. */
export function DotField() {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current!;
    const ctx = c.getContext("2d")!;
    const reduce = still();
    let w = 0, h = 0, raf = 0, visible = true, ink = "17,17,17";
    const gap = 26;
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
      tint();
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / gap), rows = Math.ceil(h / gap);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const wave = reduce ? 0 : (Math.sin(t / 1800 + x * 0.3 + y * 0.2) + 1) / 2;
        ctx.beginPath(); ctx.arc(x * gap + gap / 2, y * gap + gap / 2, 1 + wave * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${ink},${0.07 + wave * 0.06})`;
        ctx.fill();
      }
      if (visible && !reduce) raf = requestAnimationFrame(draw);
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduce) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } });
    const theme = new MutationObserver(() => { tint(); if (reduce) draw(0); });
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const re = () => { size(); if (reduce) draw(0); };
    size(); draw(0); io.observe(c);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    mq.addEventListener("change", re);
    addEventListener("resize", re);
    return () => { cancelAnimationFrame(raf); io.disconnect(); theme.disconnect(); mq.removeEventListener("change", re); removeEventListener("resize", re); };
  }, []);
  return <canvas ref={cv} className="field" aria-hidden />;
}
