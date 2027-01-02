"use client";
// «Сколько стоит моя машина»: модель, год, пробег — и сразу цена. Без входа. Дальше — подать объявление с этими же данными.
import { MorePrice } from "../car/more";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TRANSM } from "@/lib/ad";
import { carName, fmt, fmtUzs, plural } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { t } from "@/lib/i18n";
import { neat, worth } from "@/lib/worth";
import { DotHisto, DotLoader, Glyph } from "../dots";
import { Count } from "../field";
import { CheckBanner } from "../home";
import { Pick } from "../pick";
import { CarScene } from "../scene";
import { ModelPick } from "../sell/model";
import { CarCard, toast } from "../ui";

type Q = { mk: string; md: string; y: number; km: number | null; tr: string };
const ZERO: Q = { mk: "", md: "", y: 0, km: null, tr: "" };
const query = (q: Q, extra: Record<string, string> = {}) => new URLSearchParams({ mk: q.mk, md: q.md, ...(q.y ? { y: String(q.y) } : {}), ...(q.km != null ? { km: String(q.km) } : {}), ...(q.tr ? { tr: q.tr } : {}), ...extra }).toString();

export default function PricePage() {
  const feed = useFeed(), [q, setQ] = useState<Q>(ZERO), set = (p: Partial<Q>) => setQ((x) => ({ ...x, ...p }));
  // ссылка хранит машину: ею можно поделиться, и «назад» вернёт тот же расчёт
  useEffect(() => { const s = new URLSearchParams(location.search), km = s.get("km"); if (s.get("md")) setQ({ mk: s.get("mk") ?? "", md: s.get("md")!, y: Number(s.get("y")) || 0, km: km == null ? null : Number(km) || 0, tr: s.get("tr") ?? "" }); }, []);
  useEffect(() => { if (q.md) history.replaceState(history.state, "", `/price/?${query(q)}`); }, [q]);
  const w = useMemo(() => (feed && q.md && q.y ? worth(feed.data.items, q) : null), [feed, q]);
  const years = useMemo(() => { const now = new Date().getFullYear() + 1; return Array.from({ length: now - 1979 }, (_, i) => String(now - i)); }, []);
  const name = q.md ? carName({ mk: q.mk, md: q.md, t: "" }) : "";
  const N = 24, lo = w?.prices[0] ?? 0, hi = w?.prices.at(-1) ?? 1, col = (p: number) => Math.max(0, Math.min(N - 1, Math.floor(((p - lo) / (hi - lo || 1)) * N)));
  const bins = Array<number>(N).fill(0);
  w?.prices.forEach((p) => bins[col(p)]++);
  return (
    <main className="wrap pv">
      <div className="page-h"><h1 className="display">{t("Сколько стоит моя машина")}</h1><p className="dim">{t("Модель, год и пробег — и сразу цена. Сравним с такими же в продаже, вход не нужен.")}</p></div>
      <div className="pv-g">
        <div className="pv-f">
          {!feed ? <div className="wait-c"><DotLoader /></div> : <ModelPick feed={feed} mk={q.mk} md={q.md} set={(mk, md) => set({ mk, md })} />}
          {q.md && <>
            <div className="sl-g">
              <label className="fld"><span>{t("Год выпуска")}</span><Pick label={t("Год выпуска")} cols={4} value={q.y ? String(q.y) : ""} set={(y) => set({ y: Number(y) || 0 })} opts={years.map((y) => [y, y] as const)} /></label>
              <label className="fld"><span>{t("Пробег, км")}</span><input className="tnum" inputMode="numeric" value={q.km == null ? "" : fmt(q.km)} placeholder="85 000" onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 7); set({ km: d ? Number(d) : null }); }} /></label>
            </div>
            <div className="chips" role="radiogroup" aria-label={t("Коробка")}>{TRANSM.map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={q.tr === k} className={`chip ${q.tr === k ? "on" : ""}`} onClick={() => set({ tr: q.tr === k ? "" : k })}>{t(l)}</button>)}</div>
          </>}
        </div>
        <section className="panel inv pv-r" aria-live="polite">
          {w ? <>
            <p className="sm dim">{t("Такие машины сейчас продают за")}</p>
            <p className="pv-p"><Count v={w.mid} /> $</p>
            <p className="pv-d">{t("Чаще всего от {a} до {b} $", { a: fmt(w.lo), b: fmt(w.hi) })}{feed && feed.rate > 0 && <span className="dim"> ≈ {fmtUzs(w.mid, feed.rate)}</span>}</p>
            <div className="pv-h"><DotHisto bins={bins} rows={7} sel={[col(w.lo), col(w.hi)]} mark={col(w.mid)} /><div className="axis mono dim"><span>{fmt(neat(lo))} $</span><span>{fmt(neat(hi))} $</span></div></div>
            <p className="sm dim">{t("Сравнили с {n} {u} в продаже", { n: w.n, u: plural(w.n, "похожей машиной", "похожими машинами", "похожими машинами") })}{w.span > 1 ? `, ${t("годы {a}–{b}", { a: q.y - w.span, b: q.y + w.span })}` : ""}. {w.sure ? t("Чистая краска и полная комплектация стоят дороже.") : t("Таких машин мало, поэтому цена примерная.")}</p>
            <div className="sl-row"><Link href={`/sell/?${query(q, { p: String(w.mid) })}`} className="btn">{t("Продать за эту цену")}</Link>
              <button type="button" className="btn ghost" onClick={() => void navigator.clipboard.writeText(location.href).then(() => toast("Ссылка скопирована"), () => toast("Не получилось скопировать"))}>{t("Скопировать ссылку")}</button></div>
          </> : <div className="pv-0"><CarScene mode={q.md ? "lit" : undefined} />
            <p>{!q.md ? t("Выберите модель") : !q.y ? t("Теперь год выпуска") : t("Таких машин сейчас почти нет в продаже, честно назвать цену не можем.")}</p>{q.md && q.y && feed ? <Link className="btn" href={`/cars/?${new URLSearchParams({ mk: q.mk, md: q.md })}`}>{t("Смотреть {x}", { x: name })}</Link> : null}</div>}
        </section>
      </div>
      {w && feed && <section className="pick"><div className="sec-h"><h2 className="h2">{t("Что будет с ценой")}</h2></div><MorePrice c={{ mk: q.mk, md: q.md, y: q.y, p: w.mid }} items={feed.data.items} /></section>}
      {w && feed && <section className="pick pv-n">
        <div className="sec-h"><div className="sec-t"><h2 className="h2">{t("С чем сравнили")}</h2><span className="sm dim">{t("Самые близкие по году и пробегу")}</span></div><Link className="link" href={`/market/?${new URLSearchParams({ mk: q.mk, md: q.md })}`}>{t("Весь рынок модели")}<Glyph name="right" s="xs" /></Link></div>
        <div className="rail">{w.near.slice(0, 10).map((c, i) => <CarCard key={c.id} c={c} m={feed.market(c)} rate={feed.rate} i={i} />)}</div>
      </section>}
      <CheckBanner />
    </main>);
}
