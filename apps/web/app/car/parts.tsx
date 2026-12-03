"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Car, fmt, fmtUzs } from "@/lib/data";
import { store, useStore } from "@/lib/store";
import { Glyph } from "../dots";
import { FavButton, Photo, toast } from "../ui";

/** «← К поиску»: если пришли из ленты — назад с сохранённым местом, иначе на главную. */
export function Back() {
  const [fromFeed, setFromFeed] = useState(false);
  useEffect(() => { setFromFeed(!!document.referrer && new URL(document.referrer).origin === location.origin || history.length > 1); }, []);
  return (
    <Link href="/cars/" className="link" onClick={(e) => { if (fromFeed && history.length > 1) { e.preventDefault(); history.back(); } }}>
      <Glyph name="left" size={2.4} gap={1.2} /> К поиску
    </Link>
  );
}

/** Отмечает машину как просмотренную (история на устройстве). */
export function Viewed({ c }: { c: Car }) {
  useEffect(() => { store.viewed(c); }, [c]);
  return null;
}

export function Gallery({ photos, alt }: { photos: string[]; alt: string }) {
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
  if (!photos.length) return <div className="gal-empty"><Glyph name="camera" size={6} gap={3.5} /><span className="sm">Продавец не приложил фото</span></div>;
  return (
    <div>
      <div className="gal">
        <div className="track" ref={track} onScroll={onScroll}>
          {photos.map((src, k) => (
            <button key={k} type="button" className="slide" onClick={() => setOpen(k)} aria-label={`Открыть фото ${k + 1} из ${photos.length}`}>
              <Photo src={src} alt={`${alt}, фото ${k + 1}`} eager={k === 0} />
            </button>))}
        </div>
        {photos.length > 1 && <>
          <button className="ibtn nav-b l" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Предыдущее фото" style={{ opacity: i === 0 ? 0 : 1 }}><Glyph name="left" size={2.6} gap={1.3} /></button>
          <button className="ibtn nav-b r" onClick={() => go(i + 1)} disabled={i === photos.length - 1} aria-label="Следующее фото" style={{ opacity: i === photos.length - 1 ? 0 : 1 }}><Glyph name="right" size={2.6} gap={1.3} /></button>
          <div className="dots" aria-hidden>{photos.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
          <span className="count tnum">{i + 1} / {photos.length}</span>
        </>}
      </div>
      {photos.length > 1 && (
        <div className="thumbs">
          {photos.map((src, k) => (
            <button key={k} className={k === i ? "on" : ""} onClick={() => go(k)} aria-label={`Фото ${k + 1}`}>
              <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" />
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
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Фото">
      <div className="lh"><span className="mono tnum">{i + 1} / {photos.length}</span>
        <button className="ibtn" onClick={() => onClose(i)} aria-label="Закрыть"><Glyph name="x" size={3} gap={1.6} /></button></div>
      <div className="stage" onTouchStart={(e) => { x0.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { if (x0.current == null) return; const dx = e.changedTouches[0].clientX - x0.current; if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1); x0.current = null; }}>
        <img key={i} src={photos[i]} alt={`${alt}, фото ${i + 1}`} referrerPolicy="no-referrer" />
        {photos.length > 1 && <>
          <button className="ibtn lnav l" onClick={() => step(-1)} aria-label="Предыдущее"><Glyph name="left" size={3} gap={1.5} /></button>
          <button className="ibtn lnav r" onClick={() => step(1)} aria-label="Следующее"><Glyph name="right" size={3} gap={1.5} /></button>
        </>}
      </div>
      <div className="lf" aria-hidden>{photos.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
    </div>
  );
}

async function share(title: string) {
  const url = location.href;
  try {
    if (navigator.share) { await navigator.share({ title, url }); return; }
    await navigator.clipboard.writeText(url);
    toast("Ссылка скопирована");
  } catch { /* отменили */ }
}

/** Главные действия: открыть объявление (там контакты), в избранное, поделиться. */
export function Actions({ c, url, title }: { c: Car; url: string; title: string }) {
  return (
    <div className="actions">
      <a className="btn" href={url} target="_blank" rel="noopener"><span>Связаться<span className="long"> с продавцом</span></span><Glyph name="ext" size={2.2} gap={1.1} /></a>
      <FavButton c={c} className="ibtn" />
      <button className="ibtn" onClick={() => share(title)} aria-label="Поделиться" title="Поделиться"><Glyph name="share" size={3} gap={1.4} /></button>
    </div>
  );
}

/** Нижняя панель телефона: появляется, когда карточка цены ушла с экрана. */
export function BuyBar({ c, url, rate }: { c: Car; url: string; rate: number }) {
  const [show, setShow] = useState(false);
  const { settings } = useStore();
  useEffect(() => {
    const el = document.getElementById("price-card");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const main = c.p ? (settings.cur === "uzs" && rate ? fmtUzs(c.p, rate) : `${fmt(c.p)} $`) : "Цена не указана";
  return (
    <div className={`buybar ${show ? "show" : ""}`} aria-hidden={!show}>
      <div className="pp"><b className="tnum">{main.replace(/ (млн|млрд) сум| \$/, "")}</b><span className="lbl">{/млрд/.test(main) ? "млрд сум" : /млн/.test(main) ? "млн сум" : "$"}</span></div>
      <FavButton c={c} className="ibtn" />
      <a className="btn" href={url} target="_blank" rel="noopener" tabIndex={show ? 0 : -1}>Связаться<Glyph name="ext" size={2.2} gap={1.1} /></a>
    </div>
  );
}
