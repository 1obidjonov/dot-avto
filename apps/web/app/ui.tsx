"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type Car, type Market, LOW, TRANS, ago, ageDays, carName, fmt, fmtKm, fmtUzs, fuelLabel, plural, isRs } from "@/lib/data";
import { store, useStore } from "@/lib/store";
import { CarMark, Glyph } from "./dots";

/** Фото: проявляется после загрузки; протухшая ссылка CDN даёт пустую плашку, а не значок битой картинки. */
/** Фото: обычная ссылка или кадр коллажа «url#x,y,w,h,ar» (доли исходника) — вырезаем кадр при показе. */
export function Photo({ src, alt, eager = false, fit = "cover", onFail }: { src?: string | null; alt: string; eager?: boolean; fit?: "cover" | "contain"; onFail?: () => void }) {
  const [st, setSt] = useState<"load" | "ok" | "err">("load");
  useEffect(() => { if (st === "err" || !src) onFail?.(); }, [st, src]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!src || st === "err") return <NoPhoto />;
  const [u, frag] = src.split("#");
  const img = (style?: React.CSSProperties) => (
    <img src={u} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" style={style}
      className={st === "ok" ? "ok" : ""} onLoad={() => setSt("ok")} onError={() => setSt("err")}
      ref={(el) => { if (el?.complete && el.naturalWidth && st === "load") setSt("ok"); }} />);
  if (!frag) return img();
  const [x, y, w, h, ar] = frag.split(",").map(Number);
  if (!(w > 0 && h > 0 && ar > 0)) return img();
  return (
    <div className={`crop-c ${fit}`}>
      <div className="crop" style={{ ["--a" as string]: (w * ar) / h }}>
        {img({ width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` })}
      </div>
    </div>);
}

/** Машины без фото: силуэт из точек вместо пустого места. */
export function NoPhoto({ big = false }: { big?: boolean }) {
  return <div className={`ph-empty ${big ? "big" : ""}`}><CarMark /><span className="lbl">нет фото</span></div>;
}

/** Цена относительно рынка: красная точка — только у «ниже рынка». */
export function MarketMark({ m }: { m: Market }) {
  if (!m) return null;
  const pct = Math.round(m.diff * 100);
  if (m.diff <= LOW) return <span className="mk low"><i />ниже рынка на {-pct}%</span>;
  if (pct >= 10) return <span className="mk"><i />выше рынка на {pct}%</span>;
  return <span className="mk mid"><i />в рынке</span>;
}

/** Цена в выбранной валюте; вторая валюта — мелкой строкой. */
export function Price({ p, rate, big = false }: { p: number | null; rate: number; big?: boolean }) {
  const { settings } = useStore();
  if (!p) return <div className={big ? "price-big" : "price"}><span className="unit">цена не указана</span>{!big && <span className="alt">{"\u00a0"}</span>}</div>;
  const uzs = settings.cur === "uzs" && rate;
  return (
    <div className={big ? "price-big" : "price"}>
      {uzs ? <>{fmtUzs(p, rate).replace(/ (млн|млрд) сум$/, "")}<span className="unit">{/млрд/.test(fmtUzs(p, rate)) ? "млрд сум" : "млн сум"}</span></>
        : <>{fmt(p)}<span className="unit">$</span></>}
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
      aria-label={on ? "Убрать из избранного" : "В избранное"} title={on ? "Убрать из избранного" : "В избранное"}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); const now = store.toggleFav(c); setPop(true); setTimeout(() => setPop(false), 420); toast(now ? "Добавлено в избранное" : "Убрано из избранного"); }}>
      <Glyph name="heart" s="sm" />
    </button>
  );
}

/** Ярлыки из текста объявления — самое полезное для выбора, не больше трёх. */
export function carTags(c: Car): string[] {
  const t: string[] = [];
  if (c.pz) t.push("чистая краска");
  if (c.ps) t.push(`${c.ps} позиция`);
  if (c.dr) t.push("полный привод");
  if (c.tg) t.push("торг");
  if (c.kr) t.push("кредит");
  if (c.ob) t.push("обмен");
  return t.slice(0, 3);
}

export function specLine(c: Car): string[] {
  return [fmtKm(c.km), c.tr ? TRANS[c.tr] : null, fuelLabel(c.f, c.gs)].filter(Boolean) as string[];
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

export function CarCard({ c, m, rate, i = 0, seen = false, onNoPhoto }: { c: Car; m: Market; rate: number; i?: number; seen?: boolean; onNoPhoto?: () => void }) {
  const fresh = ageDays(c.d) < 1;
  const pc = c.pc ?? c.ph.length;
  const router = useRouter();
  const warm = () => router.prefetch(`/car/?id=${c.id}`);  // подгружаем страницу при наведении или касании — открытие мгновенное
  const hot = !isRs(c) && (m?.diff ?? 0) <= HOT;
  return (
    <Link ref={hot ? lightOnce : undefined} href={`/car/?id=${c.id}`} prefetch={false} onPointerEnter={warm} onTouchStart={warm}
      className={`card ${seen ? "seen" : ""} ${hot ? "glow once" : ""}`} style={{ ["--i" as string]: i % 12 }}>
      <div className="ph">
        <Photo src={c.ph[0]} alt={`${carName(c)} ${c.y ?? ""}`} eager={i < 4} onFail={onNoPhoto} />
        <div className="top-l">{fresh && <span className="tag new">новое</span>}{seen && <span className="tag">просмотрено</span>}</div>
        {pc > 1 && <div className="bot-l"><span className="tag">{pc} фото</span></div>}
      </div>
      <FavButton c={c} />
      <div className="body">
        <div className="name"><h3>{carName(c)}</h3>{c.y && <span className="y">{c.y}</span>}</div>
        <Price p={c.p} rate={rate} />
        {/* все строки карточки — по одной линии и всегда на месте: карточки в сетке одной высоты */}
        <div className="status">{isRs(c) ? <span className="mk rs"><i />рассрочка · первый взнос</span> : <MarketMark m={m} />}</div>
        <div className="spec">{specLine(c).join(" · ") || "\u00a0"}</div>
        <div className="meta"><span>{c.ct ?? c.rg ?? "Узбекистан"}</span><span>{ago(c.d)}</span></div>
      </div>
    </Link>
  );
}

export function CardSkeleton({ n = 6 }: { n?: number }) {
  return <>{Array.from({ length: n }, (_, i) => (
    <div key={i} className="skel glow turn" style={{ ["--k" as string]: i % 4 }} aria-hidden><div className="sph" /><div className="sb"><i style={{ width: "70%" }} /><i style={{ width: "40%", height: 22 }} /><i style={{ width: "85%" }} /></div></div>
  ))}</>;
}

export function Brand() {
  return <span className="brand" aria-label="dot.avto">dot<i aria-hidden /><span>avto</span></span>;
}

// ── уведомления ─────────────────────────────────────
let push: ((s: string) => void) | null = null;
export const toast = (s: string) => push?.(s);
export function Toaster() {
  const [msg, setMsg] = useState<{ s: string; k: number } | null>(null);
  useEffect(() => {
    push = (s) => setMsg({ s, k: Date.now() });
    return () => { push = null; };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3200);
    return () => clearTimeout(t);
  }, [msg]);
  return msg ? <div key={msg.k} className="toast" role="status"><i />{msg.s}</div> : null;
}
