"use client";
// Круглое видео из Telegram: играет прямо на странице, со звуком. Файл не храним — свежую ссылку на него даёт сервер (apps/admin/app/pub/round).
// Кольцо из точек вокруг кружка — это ход видео: нажал на кольцо — перемотал.
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { IAPI } from "@/lib/import/feed";
import { DotLoader, Glyph } from "../dots";
import { Photo, secFmt } from "../ui";

const N = 72, R = 48.4;
const DOTS = Array.from({ length: N }, (_, i) => { const a = (i / N) * 2 * Math.PI - Math.PI / 2; return [50 + R * Math.cos(a), 50 + R * Math.sin(a)]; });
const asked = new Map<string, Promise<string | null>>();
const link = (p: string) => {
  if (!asked.has(p)) asked.set(p, fetch(`${IAPI}/pub/round/?p=${p}`, { signal: AbortSignal.timeout(9000) })
    .then((r) => (r.ok ? (r.json() as Promise<{ src: string }>) : null)).then((x) => x?.src ?? null).catch(() => null)
    .then((x) => { if (!x) asked.delete(p); return x; }));
  return asked.get(p)!;
};

export function Round({ posts, cover, alt }: { posts: [string, number][]; cover?: string; alt: string }) {
  const [k, setK] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const [st, setSt] = useState<"idle" | "wait" | "play" | "pause" | "err">("idle");
  const [at, setAt] = useState(0);
  const [len, setLen] = useState(posts[k][1]);
  const v = useRef<HTMLVideoElement>(null), want = useRef(false);
  const post = posts[k][0];

  const start = useCallback(async (again = false) => {
    setSt("wait");
    want.current = true;
    if (again) asked.delete(post);
    const u = await link(post);
    if (!want.current) return;
    if (!u) { setSt("err"); return; }
    setSrc(u);
  }, [post]);
  useEffect(() => { if (src && want.current) v.current?.play().catch((e: Error) => { if (e.name === "NotAllowedError") setSt("pause"); }); }, [src]);
  // кружок ушёл с экрана — видео замолкает
  useEffect(() => {
    if (!src || !v.current) return;
    const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) v.current?.pause(); }, { threshold: 0.1 });
    io.observe(v.current);
    return () => io.disconnect();
  }, [src]);

  const tap = () => {
    const el = v.current;
    if (!src || !el) { if (st !== "wait") void start(st === "err"); return; }
    if (el.paused) void el.play().catch(() => setSt("err")); else el.pause();
  };
  const seek = (s: number) => { const el = v.current; if (el && len) { el.currentTime = Math.max(0, Math.min(len - 0.1, s)); setAt(el.currentTime); } };
  const angle = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const a = Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2));
    seek((((a + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI)) * len);
  };
  const pick = (i: number) => { if (i === k) return; v.current?.pause(); setSrc(null); setAt(0); setSt("idle"); setLen(posts[i][1]); setK(i); want.current = false; };
  const on = len ? (at / len) * N : 0, live = st === "play" || st === "pause";
  return (
    <div className="roundv">
      <div className={`rv-c ${st}`}>
        <svg viewBox="0 0 100 100" className="rv-ring" role="slider" tabIndex={live ? 0 : -1} aria-label={t("Перемотка")} aria-valuemin={0} aria-valuemax={Math.round(len)} aria-valuenow={Math.round(at)}
          aria-valuetext={`${secFmt(at)} / ${secFmt(len)}`}
          onPointerDown={(e) => { if (live) { e.currentTarget.setPointerCapture(e.pointerId); angle(e); } }} onPointerMove={(e) => { if (e.buttons && live) angle(e); }}
          onKeyDown={(e) => { const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (d && live) { e.preventDefault(); seek(at + d); } }}>
          <circle cx="50" cy="50" r={R} className="hit" />
          {DOTS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={0.75} className={live && i < on ? "on" : ""} />)}
        </svg>
        <button type="button" className="rv-b" onClick={tap} aria-label={st === "play" ? t("Пауза") : t("Смотреть видео")}>
          {cover && <Photo src={cover} alt={alt} eager />}
          {src && <video ref={v} src={src} playsInline preload="auto" className={at > 0 ? "ok" : ""}
            onPlaying={() => setSt("play")} onPause={() => setSt((s) => (s === "err" ? s : "pause"))} onWaiting={() => setSt("wait")} onEnded={() => { setSt("pause"); seek(0); }}
            onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setLen(e.currentTarget.duration); }}
            onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onError={() => { setSrc(null); setSt("err"); }} />}
          <span className="rv-i" aria-hidden>{st === "wait" ? <DotLoader /> : <Glyph name={st === "play" ? "pause" : "play"} s="lg" />}</span>
        </button>
      </div>
      <div className="rv-f">
        {st === "err" ? <span className="sm">{t("Видео не открылось.")} <a className="link" href={`https://t.me/${post}`} target="_blank" rel="noopener">{t("Смотреть в Telegram")}</a></span>
          : <span className="sm dim tnum" aria-live="off">{live ? `${secFmt(at)} / ${secFmt(len)}` : len > 1 ? `${t("Видео")} · ${secFmt(len)}` : t("Видео")}</span>}
        {posts.length > 1 && <span className="chips" role="group" aria-label={t("Видео")}>{posts.map((p, i) => <button key={p[0]} type="button" className={`chip ${i === k ? "on" : ""}`} aria-pressed={i === k} onClick={() => pick(i)}>{i + 1}</button>)}</span>}
      </div>
    </div>
  );
}

/** Расшифровка речи: свёрнута, с честной оговоркой. */
export function Said({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 220;
  return (
    <div className="panel">
      <p className={`quote full ${open || !long ? "" : "cut"}`}>{text}</p>
      <div className="said-f">
        {long && <button type="button" className="link" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? t("Свернуть") : t("Показать полностью")}</button>}
        <span className="sm dim">{t("Речь расшифрована автоматически, возможны ошибки.")}</span>
      </div>
    </div>
  );
}
