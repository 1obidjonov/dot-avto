"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Car, fmt, fmtUzs } from "@/lib/data";
import { store, useStore } from "@/lib/store";
import { Glyph } from "../dots";
import { FavButton, NoPhoto, Photo, toast } from "../ui";

/** «← К поиску»: если пришли из ленты — назад с сохранённым местом, иначе на главную. */
export function Back({ href = "/cars/" }: { href?: string }) {
  const [fromFeed, setFromFeed] = useState(false);
  useEffect(() => { setFromFeed(!!document.referrer && new URL(document.referrer).origin === location.origin || history.length > 1); }, []);
  return (
    <Link href={href} className="link" onClick={(e) => { if (fromFeed && history.length > 1) { e.preventDefault(); history.back(); } }}>
      <Glyph name="left" s="sm" /> {t("К поиску")}
    </Link>
  );
}

/** Отмечает машину как просмотренную (история на устройстве). */
export function Viewed({ c }: { c: Car }) {
  useEffect(() => { store.viewed(c); }, [c]);
  return null;
}

/** ratio — пропорции кадра: у Telegram 4:3, у фото из Китая всегда 3:2. */
export function Gallery({ photos, alt, ratio }: { photos: string[]; alt: string; ratio?: string }) {
  const [i, setI] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const go = (k: number) => {
    const el = track.current;
    if (!el) return;
    const n = Math.max(0, Math.min(photos.length - 1, k));
    el.scrollTo({ left: (el.children[n] as HTMLElement).offsetLeft - el.offsetLeft, behavior: "smooth" });
  };
  const onScroll = () => {
    const el = track.current;
    if (el) setI(Math.round(el.scrollLeft / (el.children[0] as HTMLElement).offsetWidth));
  };
  if (!photos.length) return <div className="gal-empty"><NoPhoto big /></div>;
  return (
    <div>
      <div className="gal" style={ratio ? { ["--ar" as string]: ratio } : undefined}>
        <div className="track" ref={track} onScroll={onScroll}>
          {photos.map((src, k) => (
            <button key={k} type="button" className="slide" onClick={() => setOpen(k)} aria-label={t("Открыть фото {a} из {b}", { a: k + 1, b: photos.length })}>
              <Photo src={src} alt={`${alt}, ${t("фото")} ${k + 1}`} eager={k === 0} fit="contain" />
            </button>))}
        </div>
        {photos.length > 1 && <>
          <button className="ibtn nav-b l" onClick={() => go(i - 1)} disabled={i === 0} aria-label={t("Предыдущее фото")} style={{ opacity: i === 0 ? 0 : 1 }}><Glyph name="left" s="sm" /></button>
          <button className="ibtn nav-b r" onClick={() => go(i + 1)} disabled={i === photos.length - 1} aria-label={t("Следующее фото")} style={{ opacity: i === photos.length - 1 ? 0 : 1 }}><Glyph name="right" s="sm" /></button>
          {photos.length <= 8 && <div className="dots" aria-hidden>{photos.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>}
          <span className="count tnum">{i + 1} / {photos.length}</span>
        </>}
      </div>
      {photos.length > 1 && (
        <div className="thumbs">
          {photos.map((src, k) => (
            <button key={k} className={k === i ? "on" : ""} onClick={() => go(k)} aria-label={`${t("Фото")} ${k + 1}`}>
              <Photo src={src} alt="" />
            </button>))}
        </div>)}
      {open != null && <Lightbox photos={photos} start={open} alt={alt} onClose={(k) => { setOpen(null); go(k); }} />}
    </div>
  );
}

function Lightbox({ photos, start, alt, onClose }: { photos: string[]; start: number; alt: string; onClose: (i: number) => void }) {
  const [i, setI] = useState(start);
  const x0 = useRef<number | null>(null);
  const step = useCallback((d: number) => setI((k) => (k + d + photos.length) % photos.length), [photos.length]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(i); if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); };
    document.addEventListener("keydown", k);
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [i, onClose, step]);
  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={t("Фото")}>
      <div className="lh"><span className="mono tnum">{i + 1} / {photos.length}</span>
        <button className="ibtn" onClick={() => onClose(i)} aria-label={t("Закрыть")}><Glyph name="x" s="sm" /></button></div>
      <div className="stage" onTouchStart={(e) => { x0.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { if (x0.current == null) return; const dx = e.changedTouches[0].clientX - x0.current; if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1); x0.current = null; }}>
        <Photo key={i} src={photos[i]} alt={`${alt}, ${t("фото")} ${i + 1}`} eager fit="contain" />
      </div>
      {photos.length > 1 && <>
        <button className="ibtn lnav l" onClick={() => step(-1)} aria-label={t("Предыдущее")}><Glyph name="left" s="sm" /></button>
        <button className="ibtn lnav r" onClick={() => step(1)} aria-label={t("Следующее")}><Glyph name="right" s="sm" /></button>
      </>}
      <div className="lf" aria-hidden>{photos.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
    </div>, document.body);
}

async function share(title: string) {
  const url = location.href;
  try {
    if (navigator.share) { await navigator.share({ title, url }); return; }
    await navigator.clipboard.writeText(url);
    toast(t("Ссылка скопирована"));
  } catch { /* отменили */ }
}

/** Главные действия: открыть объявление (там контакты), в избранное, поделиться. */
export function Actions({ c, url, title, main }: { c: Car; url?: string; title: string; main?: React.ReactNode }) {
  return (
    <div className="actions">
      {main ?? <a className="btn" href={url} target="_blank" rel="noopener"><span>{t("Связаться")}<span className="long"> {t("с продавцом")}</span></span><Glyph name="ext" s="sm" /></a>}
      <FavButton c={c} className="ibtn" />
      <button className="ibtn" onClick={() => share(title)} aria-label={t("Поделиться")} title={t("Поделиться")}><Glyph name="share" s="sm" /></button>
    </div>
  );
}

/** Нижняя панель телефона: появляется, когда карточка цены ушла с экрана. */
export function BuyBar({ c, url, rate, onAsk, note }: { c: Car; url?: string; rate: number; onAsk?: () => void; note?: string }) {
  const [show, setShow] = useState(false);
  const { settings } = useStore();
  useEffect(() => {
    const el = document.getElementById("price-card");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const main = c.p ? (settings.cur === "uzs" && rate ? fmtUzs(c.p, rate) : `${fmt(c.p)} $`) : t("Цена не указана");
  return (
    <div className={`buybar ${show ? "show" : ""}`} aria-hidden={!show}>
      <div className="pp"><b className="tnum">{c.p ? main.split(" ")[0] : main}</b><span className="lbl">{c.p ? [main.split(" ").slice(1).join(" "), note].filter(Boolean).join(" ") : ""}</span></div>
      <FavButton c={c} className="ibtn" />
      {onAsk ? <button className="btn" onClick={onAsk} tabIndex={show ? 0 : -1}>{t("Оставить заявку")}</button>
        : <a className="btn" href={url} target="_blank" rel="noopener" tabIndex={show ? 0 : -1}>{t("Связаться")}<Glyph name="ext" s="sm" /></a>}
    </div>
  );
}
