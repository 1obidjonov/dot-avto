import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type Car, type Data, LOW, OTHER_MODEL, TRANS, ago, ageDays, carName, fmt, fuelLabel, isRs, marketIndex, plural } from "@/lib/data";
import { DotHisto, DotScale, Glyph, type GlyphName, MarketBar } from "../../dots";
import { CarCard, MarketMark, Price } from "../../ui";
import { Actions, Back, BuyBar, Gallery, Viewed } from "../parts";

// Файлы читаются один раз на процесс сборки, а не на каждую страницу.
let cache: { data: Data; byId: Map<string, Car>; market: ReturnType<typeof marketIndex>; rate: number } | null = null;
const load = () => {
  if (!cache) {
    const data: Data = JSON.parse(readFileSync(join(process.cwd(), "full.json"), "utf8"));
    let rate = 0;
    try { rate = JSON.parse(readFileSync(join(process.cwd(), "public/data/search.json"), "utf8")).usd ?? 0; } catch { /* без курса */ }
    cache = { data, byId: new Map(data.items.map((c) => [String(c.id), c])), market: marketIndex(data.items), rate };
  }
  return cache;
};

export function generateStaticParams() {
  return load().data.items.map((c) => ({ id: String(c.id) }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const c = load().byId.get((await params).id);
  if (!c) return {};
  return { title: `${carName(c)}${c.y ? ` ${c.y}` : ""}${c.p ? ` — ${fmt(c.p)} $` : ""}` };
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}\u{FE0F}\u{200D}\u{20E3}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}\u{E0020}-\u{E007F}\u{3030}\u{303D}\u{3297}\u{3299}\u{00A9}\u{00AE}\u{2122}\u{2139}\u{2934}\u{2935}\u{24C2}]/gu;
const clean = (s: string) => s.replace(EMOJI, "").split("\n").map((l) => l.replace(/^[\s\-–—•*·:|>]+/, "").replace(/\s{2,}/g, " ").trim()).filter(Boolean).join("\n");
/** Текст объявления как есть: убираем только эмодзи и лишние пустые строки. */
const original = (s: string) => s.replace(EMOJI, "").split("\n").map((l) => l.replace(/[ \t]{2,}/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
/** В ленту карточек «похожих» — облегчённая машина, как в listings.json. */
const lite = (x: Car): Car => ({ ...x, tx: undefined, also: undefined, x: undefined, ph: x.ph.slice(0, 1), pc: x.ph.length,
  cl: x.x?.cl, ps: x.x?.posn, pz: x.x?.paint === "без окраса" ? 1 : undefined, gs: x.x?.gas, tg: x.x?.torg, ob: x.x?.obmen, kr: x.x?.kredit, rs: x.x?.rs, dr: x.x?.drive });

type Tile = { g: GlyphName; k: string; v: React.ReactNode; pix?: boolean; sub?: string };

export default async function CarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, byId, market, rate } = load();
  const c = byId.get(id);
  if (!c) notFound();
  const x = c.x ?? {};
  const m = market(c);
  const name = carName(c);
  const yearNow = new Date().getFullYear();
  const age = c.y ? Math.max(1, yearNow - c.y) : null;

  const tiles: Tile[] = [
    c.y ? { g: "cal", k: "год", v: c.y, pix: true, sub: age && age > 1 ? `${age} ${plural(age, "год", "года", "лет")}` : "почти новая" } : null,
    c.km != null ? { g: "gauge", k: "пробег", v: c.km === 0 ? "0" : fmt(c.km), pix: true,
      sub: c.km === 0 ? "без пробега" : age && c.km > 0 ? `км · ≈ ${fmt(Math.round(c.km / age / 1000) * 1000)} в год` : "км" } : null,
    c.tr ? { g: "gear", k: "коробка", v: TRANS[c.tr] } : null,
    c.f ? { g: "fuel", k: "топливо", v: fuelLabel(c.f, x.gas) } : null,
    c.e ? { g: "engine", k: "двигатель", v: <>{c.e.toFixed(1)}<small>л</small></> } : null,
    x.posn || x.pos ? { g: "bars", k: "позиция", v: x.posn ? <span style={{ display: "flex", alignItems: "center", gap: 10 }}>{x.posn}<DotScale on={x.posn} n={4} /></span> : x.pos,
      sub: x.posn && x.pos && x.pos.replace(/^\d\s*/, "") ? x.pos.replace(/^\d\s*/, "") : undefined } : null,
    x.paint || c.pt ? { g: "drop", k: "окрас", v: x.paint ?? c.pt } : null,
    x.cl ? { g: "color", k: "цвет", v: x.cl } : null,
    x.drive ? { g: "drive", k: "привод", v: x.drive } : null,
    x.body ? { g: "car", k: "кузов", v: x.body } : null,
    x.owners ? { g: "user", k: "владельцев", v: x.owners } : null,
    x.cond ? { g: "check", k: "состояние", v: x.cond } : null,
    c.rg || c.ct ? { g: "pin", k: "где", v: c.ct ?? c.rg, sub: c.ct && c.rg && c.ct !== c.rg ? c.rg : undefined } : null,
  ].filter(Boolean) as Tile[];

  const terms: [GlyphName, string, string][] = [];
  if (x.torg) terms.push(["percent", "Торг", "уместен"]);
  if (x.obmen) terms.push(["sort", "Обмен", "рассмотрит"]);
  if (x.kredit) terms.push(["cal", "Кредит или рассрочка", "возможны"]);
  if (x.gen) terms.push(["doc", "Генеральная доверенность", "оформит"]);

  // рынок: распределение цен той же модели ±1 год, эта машина — красная
  let histo: { bins: number[]; lo: number; hi: number; mark: number; cheaperThan: number } | null = null;
  if (m && c.p) {
    // края — 5-й и 95-й перцентили: единичные выбросы (опечатки в цене) не сжимают шкалу
    const ps = m.prices, q = (k: number) => ps[Math.min(ps.length - 1, Math.floor(ps.length * k))];
    const lo = Math.min(q(0.05), c.p), hi = Math.max(q(0.95), c.p), n = 24, w = Math.max(1, (hi - lo) / n);
    const bins = Array<number>(n).fill(0);
    for (const p of ps) if (p >= lo && p <= hi) bins[Math.min(n - 1, Math.floor((p - lo) / w))]++;
    histo = { bins, lo, hi, mark: Math.min(n - 1, Math.floor((c.p - lo) / w)), cheaperThan: Math.round((ps.filter((p) => p > c.p!).length / ps.length) * 100) };
  }

  const sources = [{ src: c.src, url: c.url!, p: c.p, d: c.d }, ...(c.also ?? [])].sort((a, b) => (b.d ?? "").localeCompare(a.d ?? ""));
  const prices = [...new Set(sources.map((s) => s.p).filter(Boolean))] as number[];
  const onSale = c.fd ? Math.floor(ageDays(c.fd)) : 0;
  const similar = c.md === OTHER_MODEL ? [] : data.items
    .filter((y) => y.id !== c.id && y.mk === c.mk && y.md === c.md && y.p && (!c.y || !y.y || Math.abs(y.y - c.y) <= 1))
    .sort((a, b) => Math.abs((a.p ?? 0) - (c.p ?? 0)) - Math.abs((b.p ?? 0) - (c.p ?? 0)))
    .slice(0, 8).map(lite);
  const full = original(c.tx ?? "");
  const me = lite(c);
  const note = c.pn ? clean(c.pn).replace(/\$|сум|so.?m/gi, "").trim() : "";

  return (
    <main className="wrap">
      <Viewed c={me} />
      <div className="crumbs"><Back /><span className="lbl">{ago(c.d)}</span></div>

      <div className="cp">
        <div className="c-gal"><Gallery photos={c.ph} alt={`${name} ${c.y ?? ""}`} /></div>

          <section className="panel pc c-price" id="price-card">
            <div className="hd">
              <span className="lbl">{[c.y, c.ct ?? c.rg].filter(Boolean).join(" · ")}</span>
              <h1 className="h">{name}</h1>
            </div>
            <Price p={c.p} rate={rate} big />
            {isRs(c) && <p className="sm" style={{ margin: 0 }}><span className="mk rs"><i />рассрочка</span> Это первый взнос, а не цена машины. Сроки и платежи — в описании продавца.</p>}
            {(x.torg || note) && <span className="sm dim" style={{ marginTop: -8 }}>{[x.torg ? "Торг уместен" : "", note].filter(Boolean).join(" · ")}</span>}
            <Actions c={me} url={c.url!} title={`${name} ${c.y ?? ""}`} />
            {m && (
              <div className="mkt">
                <div className="verdict"><MarketMark m={m} /><span className="mono dim">медиана {fmt(m.median)} $</span></div>
                <MarketBar diff={m.diff} />
              </div>)}
          </section>

        <div className="c-body">
          {tiles.length > 0 && (
            <section aria-label="Характеристики">
              <div className="sec-h"><span className="h2">Характеристики</span></div>
              <div className="specs">
                {tiles.map((t, i) => (
                  <div key={t.k} className="spec-t" style={{ ["--i" as string]: i }}>
                    <Glyph name={t.g} size={3} gap={1.6} />
                    <span className="lbl">{t.k}</span>
                    <span className={`v ${t.pix ? "pix" : ""}`}>{t.v}</span>
                    {t.sub && <span className="sub">{t.sub}</span>}
                  </div>))}
              </div>
            </section>)}

          {x.opts && x.opts.length > 0 && (
            <section className="panel">
              <span className="lbl" style={{ marginBottom: 16 }}>комплектация и доработки</span>
              <div className="opts">{x.opts.map((o) => <span key={o}><Glyph name="check" size={2.6} gap={1.3} />{o}</span>)}</div>
            </section>)}

          {terms.length > 0 && (
            <section className="panel terms">
              <span className="lbl" style={{ marginBottom: 4 }}>условия сделки</span>
              {terms.map(([g, k, v]) => <div key={k} className="row"><span className="t"><Glyph name={g} size={2.6} gap={1.3} />{k}</span><span className="sm dim">{v}</span></div>)}
            </section>)}

          <section className="panel" style={{ display: "grid", gap: 14 }}>
            <span className="lbl">описание продавца</span>
            {full ? <p className="quote full">{full}</p> : <p className="sm dim" style={{ margin: 0 }}>Продавец не добавил описания.</p>}
          </section>

          {histo && m && (
            <section className="panel" style={{ display: "grid", gap: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
                <span className="lbl">цена на рынке</span>
                <span className="mono dim">{m.count} {plural(m.count, "похожая машина", "похожие машины", "похожих машин")} · {c.y! - 1}–{c.y! + 1}</span>
              </div>
              <DotHisto bins={histo.bins} rows={7} mark={histo.mark} />
              <div style={{ display: "flex", justifyContent: "space-between" }} className="mono dim"><span>{fmt(histo.lo)} $</span><span>{fmt(histo.hi)} $</span></div>
              <p className="title" style={{ margin: 0 }}>
                {histo.cheaperThan >= 50 ? `Дешевле, чем ${histo.cheaperThan}% похожих` : `Дороже, чем ${100 - histo.cheaperThan}% похожих`}
              </p>
              <p className="sm dim" style={{ margin: 0 }}>
                {m.diff <= LOW ? "Заметно ниже медианы — проверьте документы и историю: так бывает и при срочной продаже, и при скрытых проблемах."
                  : m.diff >= 0.1 ? "Выше медианы — возможно, лучше комплектация или состояние. Сравните с похожими ниже."
                    : "Цена в рынке для этой модели и года."}
              </p>
            </section>)}

          <section className="panel" style={{ display: "grid", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
              <span className="lbl">где продаётся</span>
              <span className="mono dim">{onSale >= 1 ? `в продаже ${onSale} ${plural(onSale, "день", "дня", "дней")}` : "появилась сегодня"}</span>
            </div>
            {prices.length > 1 && <p className="sm" style={{ margin: "4px 0" }}>Цена в разных каналах отличается: {prices.map((p) => `${fmt(p)} $`).join(" и ")}.</p>}
            <div className="srcs">
              {sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noopener">
                  <span className="tl" />
                  <span style={{ display: "grid", gap: 4 }}><span className="mono">t.me/{s.src}</span><span className="xs dim">{ago(s.d)}</span></span>
                  <span style={{ display: "flex", alignItems: "center", gap: 12 }}>{s.p && <span className="p tnum">{fmt(s.p)} $</span>}<Glyph name="ext" size={2.2} gap={1.1} /></span>
                </a>))}
            </div>
          </section>

          <section className="panel safe">
            <Glyph name="lock" size={3.4} gap={1.8} />
            <div style={{ display: "grid", gap: 6 }}>
              <b style={{ fontWeight: 500 }}>Не переводите деньги заранее</b>
              <span className="sm dim">Смотрите машину вживую, сверяйте документы и номер кузова. dot.avto не продаёт машины и не принимает оплату — контакты продавца в оригинальном объявлении.</span>
            </div>
          </section>
        </div>
      </div>

      {similar.length > 0 && (
        <section aria-label="Похожие машины">
          <div className="sec-h"><span className="h2">Похожие {c.md}</span><span className="lbl">{c.y ? `${c.y - 1}–${c.y + 1}, ближе по цене` : "ближе по цене"}</span></div>
          <div className="hscroll">{similar.map((s, i) => <CarCard key={s.id} c={s} m={market(s)} rate={rate} i={i} />)}</div>
        </section>)}

      <BuyBar c={me} url={c.url!} rate={rate} />
    </main>
  );
}
