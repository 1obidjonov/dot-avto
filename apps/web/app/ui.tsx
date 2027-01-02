"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isExt, type Car, type Market, isLow, verdict, place, TRANS, ago, ageDays, carHref, carName, isImp, isOwn, fmt, fmtKm, fmtUzs, fuelLabel, plural, isRs, rsKind } from "@/lib/data";
import { blurOf, siteName } from "@/lib/ext";
import { heal, known, photoOf } from "@/lib/photo";
import { store, useStore } from "@/lib/store";
import { CarMark, Glyph } from "./dots";

/** Фото: проявляется после загрузки. Кадр коллажа вырезаем при показе. Умершую ссылку один раз меняем на свежую; нет её — силуэт машины. */
export function Photo({ src, alt, eager = false, fit = "cover", onFail }: { src?: string | null; alt: string; eager?: boolean; fit?: "cover" | "contain"; onFail?: () => void }) {
  const [st, setSt] = useState<"load" | "ok" | "err">("load");
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { if (st === "err" || !src) onFail?.(); }, [st, src]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!src || st === "err") return <NoPhoto />;
  const { box, round } = photoOf(src), u = url ?? known(src);
  const fail = () => { if (url) setSt("err"); else heal(src).then((x) => (x ? setUrl(x) : setSt("err"))); };
  const img = (style?: React.CSSProperties) => (
    <img src={u} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" style={style}
      className={st === "ok" ? "ok" : ""} onLoad={() => setSt("ok")} onError={fail}
      ref={(el) => { if (el?.complete && el.naturalWidth && st === "load") setSt("ok"); }} />);
  if (round) return <span className="rnd">{img()}</span>;
  if (!box) return img();
  const [x, y, w, h, ar] = box;
  return (
    <div className={`crop-c ${fit}`}>
      <div className="crop" style={{ ["--a" as string]: (w * ar) / h }}>
        {img({ width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` })}
      </div>
    </div>);
}

/** Машины без фото: силуэт из точек вместо пустого места. */
export function NoPhoto({ big = false }: { big?: boolean }) {
  return <div className={`ph-empty ${big ? "big" : ""}`}><CarMark /><span className="lbl">{t("нет фото")}</span></div>;
}

export { verdict };

/** Цена относительно рынка: красная точка — только у «ниже рынка». */
export function MarketMark({ m }: { m: Market }) {
  if (!m) return null;
  const v = verdict(m.diff);
  return <span className={`mk ${v.kind}`}><i />{t(v.text, { n: v.n })}</span>;
}

/** Цена в выбранной валюте; вторая валюта — мелкой строкой. */
export function Price({ p, rate, big = false, was }: { /** прежняя цена, если подешевела */ was?: number; p: number | null; rate: number; big?: boolean }) {
  const { settings } = useStore();
  if (!p) return <div className={big ? "price-big" : "price"}><span className="unit">{t("цена не указана")}</span>{!big && <span className="alt">{"\u00a0"}</span>}</div>;
  const uzs = settings.cur === "uzs" && rate;
  return (
    <div className={big ? "price-big" : "price"}>
      {uzs ? <>{fmtUzs(p, rate).split(" ")[0]}<span className="unit">{fmtUzs(p, rate).split(" ").slice(1).join(" ")}</span></>
        : <>{fmt(p)}<span className="unit">$</span></>}
      {was && <s className="was">{uzs ? fmtUzs(was, rate) : `${fmt(was)} $`}</s>}
      {rate > 0 && <span className="alt">{uzs ? `${fmt(p)} $` : `≈ ${fmtUzs(p, rate)}`}</span>}
    </div>
  );
}

/** Сердце: в избранное и обратно, с короткой отдачей. */
export function FavButton({ c, className = "fav" }: { c: Car; className?: string }) {
  const { fav } = useStore();
  const on = fav.some((f) => f.id === c.id);
  const [pop, setPop] = useState(false);
  return (
    <button type="button" className={`${className} ${on ? "on" : ""} ${pop ? "pop-in" : ""}`} aria-pressed={on}
      aria-label={on ? t("Убрать из избранного") : t("В избранное")} data-tip={on ? t("Убрать из избранного") : t("В избранное")}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); const now = store.toggleFav(c); setPop(true); setTimeout(() => setPop(false), 420); toast(now ? t("Добавлено в избранное") : t("Убрано из избранного")); }}>
      <Glyph name="heart" s="sm" />
    </button>
  );
}

/** 47 -> «0:47» */
export const secFmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Ярлыки из текста объявления — самое полезное для выбора, не больше трёх. */
export function carTags(c: Car): string[] {
  const out: string[] = [];
  if (c.pz) out.push(t("чистая краска"));
  if (c.ps) out.push(t("{n} позиция", { n: c.ps }));
  if (c.dr) out.push(t("полный привод"));
  if (c.tg) out.push(t("торг"));
  if (c.kr) out.push(t("кредит"));
  if (c.ob) out.push(t("обмен"));
  return out.slice(0, 3);
}

export function specLine(c: Car): string[] {
  // «бензин + метан» в строку карточки не помещался: говорим, как продавцы, — «метан»
  const gas = c.f === "gas_petrol" ? c.gs ?? "газ" : c.f === "methane_petrol" ? c.gs ?? "метан" : null;
  return [fmtKm(c.km), c.tr ? TRANS[c.tr] : null, gas ? t(gas) : fuelLabel(c.f)].filter(Boolean) as string[];
}

// Свет по рамке карточки выгодной машины: пробегает один раз, когда карточка видна на экране почти целиком.
// Один наблюдатель на все карточки; после показа элемент больше не отслеживается.
export const HOT = -0.15;
let lightIO: IntersectionObserver | null = null;
const lightOnce = (el: HTMLElement | null) => {
  if (!el || typeof IntersectionObserver === "undefined") return;
  lightIO ??= new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("lit"); lightIO!.unobserve(e.target); }
  }), { threshold: 0.75 });
  lightIO.observe(el);
};

/** Машина с площадки: чужого фото у нас нет, вместо него размытая картинка и кнопка на исходное объявление. */
export function SiteShot({ c, big }: { c: Car; big?: boolean }) {
  const go = <><span>{t(big ? "Смотреть на {s}" : "Фото на {s}", { s: siteName(c.src) })}</span><Glyph name="ext" s={big ? "sm" : "xs"} /></>;
  return (
    <div className={`site-sh ${big ? "big" : ""}`}>
      <img src={blurOf(c)} alt="" loading="lazy" decoding="async" className="ok" />
      {big ? <a className="btn" href={c.url} target="_blank" rel="noopener">{go}</a>
        : <button type="button" className="tag go" onClick={(e) => { e.preventDefault(); e.stopPropagation(); window.open(c.url, "_blank", "noopener"); }}>{go}</button>}
    </div>);
}

export function CarCard({ c, m, rate, i = 0, seen = false, onNoPhoto }: { c: Car; m: Market; rate: number; i?: number; seen?: boolean; onNoPhoto?: () => void }) {
  const ext = isExt(c.id), fresh = ageDays(ext ? c.fd : c.d) < 1;
  const pc = c.pc ?? c.ph.length;
  const router = useRouter();
  const warm = () => router.prefetch(carHref(c.id));  // подгружаем страницу при наведении или касании — открытие мгновенное
  const hot = !isRs(c) && (m?.diff ?? 0) <= HOT && !c.sm && isLow(m?.diff);
  return (
    <Link ref={hot ? lightOnce : undefined} href={carHref(c.id)} prefetch={false} onPointerEnter={warm} onTouchStart={warm}
      className={`card ${seen ? "seen" : ""} ${hot ? "glow once" : ""}`} style={{ ["--i" as string]: i % 12 }}>
      <div className="ph">
        {ext ? <SiteShot c={c} /> : <Photo src={c.ph[0]} alt={`${carName(c)} ${c.y ?? ""}`} eager={i < 4} onFail={onNoPhoto} />}
        <div className="top-l">{fresh && !(seen && isOwn(c.id)) && <span className="tag new">{t("новое")}</span>}{isOwn(c.id) && <span className="tag">{t("от продавца")}</span>}{seen && <span className="tag">{t("просмотрено")}</span>}</div>
        {(pc > 1 || !!c.rv) && <div className="bot-l">{!!c.rv && <span className="tag vid"><Glyph name="play" s="xs" />{c.rv > 1 ? secFmt(c.rv) : t("видео")}</span>}{pc > 1 && <span className="tag">{t("{n} фото", { n: pc })}</span>}</div>}
      </div>
      <FavButton c={c} />
      <div className="body">
        <div className="name"><h3>{carName(c)}</h3>{c.y && <span className="y">{c.y}</span>}</div>
        <Price p={c.p} rate={rate} was={c.dn && c.p ? c.p + c.dn : undefined} />
        {/* все строки карточки — по одной линии и всегда на месте: карточки в сетке одной высоты */}
        <div className="status">{isRs(c) ? <span className="mk rs"><i />{t(rsKind(c) === 2 ? "плюс остаток кредита" : "это первый взнос")}</span> : <MarketMark m={m} />}</div>
        <div className="spec">{specLine(c).join(" · ") || "\u00a0"}</div>
        <div className="meta"><span>{isImp(c.id) ? t("под ключ в Ташкенте") : place(c, "Узбекистан")}</span><span>{c.sm ? t("может быть продана") : ago(c.d)}</span></div>
      </div>
    </Link>
  );
}

/** Окно поверх страницы. Живёт в body: внутри липких и анимированных блоков его перекрывали бы соседи. */
export function Sheet({ title, onClose, children, foot, cls = "" }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; cls?: string }) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = box.current!, back = document.activeElement as HTMLElement | null;
    if (!el.contains(back)) el.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not([tabindex='-1']), select, textarea")];
      if (!f.length) return;
      const [a, z] = [f[0], f[f.length - 1]], now = document.activeElement;
      if (e.shiftKey ? now === a || now === el : now === z) { e.preventDefault(); (e.shiftKey ? z : a).focus(); }
    };
    document.addEventListener("keydown", k);
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; back?.focus?.({ preventScroll: true }); };
  }, []);
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <div className={`sheet ${cls}`} role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
        <div className="grab" />
        <div className="sh"><span className="h2">{title}</span><button className="ibtn" onClick={onClose} aria-label={t("Закрыть")}><Glyph name="x" s="sm" /></button></div>
        <div className="sc">{children}</div>
        {foot && <div className="sf">{foot}</div>}
      </div>
    </>, document.body);
}

export function CardSkeleton({ n = 6 }: { n?: number }) {
  return <>{Array.from({ length: n }, (_, i) => (
    <div key={i} className="skel glow turn" style={{ ["--k" as string]: i % 4 }} aria-hidden><div className="sph" /><div className="sb"><i style={{ width: "70%" }} /><i style={{ width: "40%", height: 22 }} /><i style={{ width: "85%" }} /></div></div>
  ))}</>;
}

export function Brand() {
  // Символ без плитки (рисунок владельца: светлое и тёмное колесо) + название в две строки: «dot.» и «avto».
  return <span className="brand" aria-label="dot.avto"><img className="mk-l" src="/brand/avto-light.webp" alt="" width={46} height={46} /><img className="mk-d" src="/brand/avto-dark.webp" alt="" width={46} height={46} /><span className="bw"><b>dot<i aria-hidden /></b><span>avto</span></span></span>;
}

/** Подсказки при наведении для всего, что помечено data-tip. Системных (title) не ставим. */
export function Tips() {
  const [tip, setTip] = useState<{ s: string; x: number; y: number; up: boolean } | null>(null);
  useEffect(() => {
    if (!matchMedia("(hover: hover)").matches) return;
    let at: Element | null = null, wait: ReturnType<typeof setTimeout>;
    const hide = () => { clearTimeout(wait); setTip(null); };
    const over = (e: PointerEvent) => {
      const el = (e.target as Element).closest?.("[data-tip]") ?? null;
      if (el === at) return;
      at = el; hide();
      if (el) wait = setTimeout(() => {
        if (!el.isConnected) return;
        const r = el.getBoundingClientRect(), up = r.bottom + 48 > innerHeight;
        setTip({ s: el.getAttribute("data-tip") ?? "", x: Math.min(innerWidth - 90, Math.max(90, r.left + r.width / 2)), y: up ? r.top - 8 : r.bottom + 8, up });
      }, 450);
    };
    document.addEventListener("pointerover", over); document.addEventListener("pointerdown", hide); document.addEventListener("scroll", hide, true); document.addEventListener("keydown", hide);
    return () => { hide(); document.removeEventListener("pointerover", over); document.removeEventListener("pointerdown", hide); document.removeEventListener("scroll", hide, true); document.removeEventListener("keydown", hide); };
  }, []);
  return tip?.s ? createPortal(<div className={`tip ${tip.up ? "up" : ""}`} style={{ left: tip.x, top: tip.y }} aria-hidden>{tip.s}</div>, document.body) : null;
}

/** Лицо аккаунта: фото из dot ID, а без него — симметричный узор из точек, у каждой почты свой. */
export function Face({ of, photo, s = 36 }: { of: string; photo?: string | null; s?: number }) {
  const [bad, setBad] = useState("");
  if (photo && bad !== photo) return <img className="face" src={photo} width={s} height={s} alt="" referrerPolicy="no-referrer" onError={() => setBad(photo)} />;
  let h = 2166136261;
  for (const c of of) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const on = (x: number, y: number) => (h >>> ((y * 3 + (x > 2 ? 4 - x : x)) % 31)) & 1;
  return <svg className="face" width={s} height={s} viewBox="0 0 9 9" aria-hidden>{Array.from({ length: 25 }, (_, i) => { const x = i % 5, y = (i / 5) | 0; return <circle key={i} cx={2.1 + x * 1.2} cy={2.1 + y * 1.2} r={0.45} className={on(x, y) ? "df" : "dg"} />; })}</svg>;
}

// ── уведомления ─────────────────────────────────────
type Act = { label: string; run: () => void };
let push: ((s: string, act?: Act) => void) | null = null;
/** Сообщение внизу экрана; act — кнопка рядом, например «Вернуть». */
export const toast = (s: string, act?: Act) => push?.(t(s), act);
export function Toaster() {
  const [msg, setMsg] = useState<{ s: string; k: number; act?: Act } | null>(null);
  useEffect(() => {
    push = (s, act) => setMsg({ s, k: Date.now(), act });
    return () => { push = null; };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), msg.act ? 6000 : 3200);
    return () => clearTimeout(t);
  }, [msg]);
  return msg ? <div key={msg.k} className="toast" role="status"><i />{msg.s}{msg.act && <button onClick={() => { msg.act!.run(); setMsg(null); }}>{t(msg.act.label)}</button>}</div> : null;
}
