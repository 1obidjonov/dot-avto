"use client";
import { siteName } from "@/lib/ext";
import { getLang, t } from "@/lib/i18n";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Car, fmt, fmtUzs, isImp } from "@/lib/data";
import { store, useStore } from "@/lib/store";
import { type Contact, telFmt } from "@/lib/contact";
import { DotLoader, Glyph } from "../dots";
import { FavButton, NoPhoto, Photo, toast, Sheet } from "../ui";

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

/** Поделиться: Telegram и ссылка — сразу, остальные приложения телефона — отдельной строкой. */
/** Короткий адрес машины: мессенджеры показывают по нему фото и цену (vercel.json), человек попадает на обычную страницу. */
const linkOf = (c: Car) => `${location.origin}/car/${c.id}${getLang() === "uz" ? "?l=uz" : ""}`;
function Share({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
  const touch = matchMedia("(pointer: coarse)").matches && !!navigator.share;
  return <Sheet title={t("Поделиться")} onClose={onClose}><div className="pop flat share">
    <a href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`} target="_blank" rel="noopener" onClick={onClose}><Glyph name="chat" s="sm" />Telegram</a>
    <button onClick={() => { void navigator.clipboard.writeText(url).then(() => toast("Ссылка скопирована"), () => toast("Не получилось скопировать")); onClose(); }}><Glyph name="copy" s="sm" />{t("Скопировать ссылку")}</button>
    {touch && <button onClick={() => { onClose(); void navigator.share({ title, url }).catch(() => { /* отменили */ }); }}><Glyph name="share" s="sm" />{t("Другие приложения")}</button>}
  </div></Sheet>;
}

/** Главная кнопка: позвонить продавцу. Номера нет или узнать не вышло — открыть исходное объявление. */
export function Call({ k, url, short, tab, site }: { site?: string; k: Contact | null | undefined; url?: string; short?: boolean; tab?: number }) {
  if (site) return <a className="btn" href={url} target="_blank" rel="noopener" tabIndex={tab}><span>{t("Смотреть на {s}", { s: siteName(site) })}</span><Glyph name="ext" s="sm" /></a>;
  if (k === undefined) return <span className="btn wait" role="status" aria-label={t("Узнаём номер")}>{t("Позвонить")}<DotLoader /></span>;
  if (k?.phones.length) return <a className="btn" href={`tel:${k.phones[0].n}`} tabIndex={tab}>{t("Позвонить")}<Glyph name="phone" s="sm" /></a>;
  if (k?.tg) return <a className="btn" href={`https://t.me/${k.tg}`} target="_blank" rel="noopener" tabIndex={tab}>{t("Написать")}<Glyph name="ext" s="sm" /></a>;
  // объявление подано у нас, исходного поста нет: не ответил сервер — спросим ещё раз
  if (!url) return k?.state === "sold" || k?.state === "gone" ? <button className="btn" disabled>{t("Объявление снято")}</button> : <button className="btn" onClick={() => location.reload()} tabIndex={tab}>{t("Показать номер")}<Glyph name="sync" s="sm" /></button>;
  return <a className="btn" href={url} target="_blank" rel="noopener" tabIndex={tab}><span>{k?.state === "sold" || k?.state === "gone" ? t("Объявление") : <>{t("Связаться")}{!short && <span className="long"> {t("с продавцом")}</span>}</>}</span><Glyph name="ext" s="sm" /></a>;
}
/** Все номера продавца строками или честно: продано, объявление сняли. */
export function Phones({ k, site }: { k: Contact | null | undefined; site?: string }) {
  if (k !== undefined && (!k || k.state === "none") && site) return <p className="sm dim" style={{ margin: 0 }}>{t("Номер продавца — на {s}.", { s: siteName(site) })}</p>;
  if (!k || k.state === "none") return null;
  if (k.state !== "ok") return <p className="tel-off"><b>{t("Похоже, машина продана")}</b><span className="sm dim">{k.state === "sold" ? t("Продавец отметил это в своём объявлении.") : t("Продавец снял объявление.")}</span></p>;
  return (
    <div className="tels">
      {k.phones.map((p) => <a key={p.n} href={`tel:${p.n}`}><span className="tnum">{telFmt(p.n)}</span>{p.note && <span className="sm dim">{p.note}</span>}</a>)}
      {k.tg && <a href={`https://t.me/${k.tg}`} target="_blank" rel="noopener"><span>@{k.tg}</span><span className="sm dim">Telegram</span></a>}
    </div>
  );
}

/** Главные действия: позвонить или оставить заявку, в избранное, поделиться. */
export function Actions({ c, title, main }: { c: Car; title: string; main: React.ReactNode }) {
  const [send, setSend] = useState(false);
  return (
    <div className="actions">
      {main}
      <FavButton c={c} className="ibtn" />
      <button className="ibtn" onClick={() => setSend(true)} aria-label={t("Поделиться")} data-tip={t("Поделиться")}><Glyph name="share" s="sm" /></button>
      {send && <Share url={isImp(c.id) ? location.href : linkOf(c)} title={title} onClose={() => setSend(false)} />}
    </div>
  );
}

/** Нижняя панель телефона: появляется, когда карточка цены ушла с экрана. */
export function BuyBar({ c, call, rate, onAsk, note }: { c: Car; call?: React.ReactNode; rate: number; onAsk?: () => void; note?: string }) {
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
        : show && call}
    </div>
  );
}
