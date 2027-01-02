import { t, tv } from "@/lib/i18n";
// Страница машины: подробности из своей части public/data/car/*.json, рынок и похожие — из общей ленты.
import { type Car, type Data, ODD, kmUsual, OTHER_MODEL, TRANS, ago, ageDays, carName, fmt, fmtKm, fuelLabel, isExt, isOwn, isRs, rsKind, isSite, marketIndex, owed, place, plural } from "@/lib/data";
import { DotScale, Glyph, type GlyphName, MarketBar } from "../dots";
import { Reveal } from "../field";
import { siteName } from "@/lib/ext";
import { CarCard, SiteShot, HOT, MarketMark, Price } from "../ui";
import { MarketSimple } from "./market";
import { useContact } from "@/lib/contact";
import { Story } from "./story";
import { MorePrice } from "./more";
import { Honest } from "./honest";
import { Round, Said } from "./round";
import { photoOf } from "@/lib/photo";
import { Actions, Back, BuyBar, Call, Gallery, Phones, Viewed } from "./parts";

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}\u{FE0F}\u{200D}\u{20E3}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}\u{E0020}-\u{E007F}\u{3030}\u{303D}\u{3297}\u{3299}\u{00A9}\u{00AE}\u{2122}\u{2139}\u{2934}\u{2935}\u{24C2}]/gu;
const clean = (s: string) => s.replace(EMOJI, "").split("\n").map((l) => l.replace(/^[\s\-–—•*·:|>]+/, "").replace(/\s{2,}/g, " ").trim()).filter(Boolean).join("\n");
/** Текст объявления как есть: убираем только эмодзи и лишние пустые строки. */
const original = (s: string) => s.replace(EMOJI, "").split("\n").map((l) => l.replace(/[ \t]{2,}/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
/** В ленту карточек «похожих» — облегчённая машина, как в listings.json. */
/** Цена не вся: что именно назвали, сколько ещё платить и сколько выйдет всего. */
function Owed({ c, rate }: { c: Car; rate: number }) {
  const debt = rsKind(c) === 2, { n, m, cur, all } = owed(c, rate);
  const sum = cur === "$" ? `${fmt(m)} $` : m >= 1e6 ? `${(m / 1e6).toFixed(2).replace(/0$/, "").replace(/\.0$/, "").replace(".", ",")} ${t("млн сум")}` : `${fmt(m)} ${t("сум")}`;
  return (
    <div className="owed">
      <span className="mk rs"><i />{t(debt ? "плюс остаток кредита" : "это первый взнос")}</span>
      <p className="sm">{t(debt ? "Машина куплена в кредит: кроме этой суммы покупатель выплачивает остаток." : "Это не вся цена: остальное платят частями.")}{!m && <> {t("Сколько осталось, спросите у продавца.")}</>}</p>
      {m > 0 && <dl>
        {n > 0 ? <div><dt>{t("Осталось")}</dt><dd>{t("{n} мес. по {s}", { n, s: sum })}</dd></div> : <div><dt>{t("Остаток долга")}</dt><dd>{sum}</dd></div>}
        {all > 0 && <div><dt>{t("Всего выйдет")}</dt><dd>≈ {fmt(all)} $</dd></div>}
      </dl>}
    </div>);
}

const lite = (x: Car): Car => ({ ...x, tx: undefined, also: undefined, x: undefined, ph: x.ph.slice(0, 1), pc: x.ph.length, rv: x.rvs?.length ? x.rvs[0][1] || 1 : undefined,
  cl: x.x?.cl, ps: x.x?.posn, pz: x.x?.paint === "чистая" || x.x?.paint === "без окраса" ? 1 : undefined, gs: x.x?.gas, tg: x.x?.torg, ob: x.x?.obmen, kr: x.x?.kredit, rs: x.x?.rs, dr: x.x?.drive });

type Tile = { g: GlyphName; k: string; v: React.ReactNode; pix?: boolean; sub?: string };

export function CarView({ c, items, market, rate, sell }: { sell?: Data["sell"]; c: Car; items: Car[]; market: ReturnType<typeof marketIndex>; rate: number }) {
  const x = c.x ?? {}, contact = useContact(c);
  const m = market(c);
  const name = carName(c);
  const yearNow = new Date().getFullYear();
  const age = c.y ? Math.max(1, yearNow - c.y) : null;

  // своих фото нет, есть только круглое видео — оно и стоит на месте галереи
  const vids = c.rvs ?? [], only = vids.length > 0 && (!c.ph.length || photoOf(c.ph[0]).round);
  const ear = (k: "y" | "km" | "p") => c.hd?.includes(k);
  const tiles: Tile[] = [
    c.y ? { g: "cal", k: "год", v: c.y, pix: true, sub: ear("y") ? t("сказано в видео") : age && age > 1 ? `${age} ${plural(age, "год", "года", "лет")}` : t("почти новая") } : null,
    c.km != null ? { g: "gauge", k: "пробег", v: c.km === 0 ? "0" : fmt(c.km), pix: true,
      sub: ear("km") ? t("км, сказано в видео") : c.km === 0 ? t("без пробега") : age && c.km > 0 ? t("км · ≈ {n} в год", { n: fmt(Math.round(c.km / age / 1000) * 1000) }) : t("км") } : null,
    c.tr ? { g: "gear", k: "коробка", v: TRANS[c.tr] } : null,
    c.f ? { g: "fuel", k: "топливо", v: fuelLabel(c.f, x.gas) } : null,
    c.e ? { g: "engine", k: "двигатель", v: <>{c.e.toFixed(1)}<small>{t("л")}</small></> } : null,
    x.posn || x.pos ? { g: "bars", k: "позиция", v: x.posn ? <span style={{ display: "flex", alignItems: "center", gap: 10 }}>{x.posn}<DotScale on={x.posn} n={4} /></span> : tv(x.pos),
      sub: x.posn && x.pos && x.pos.replace(/^\d\s*/, "") ? x.pos.replace(/^\d\s*/, "") : undefined } : null,
    x.paint || c.pt ? { g: "drop", k: "краска", v: tv(x.paint === "без окраса" ? "чистая" : x.paint ?? c.pt) } : null,
    x.cl ? { g: "color", k: "цвет", v: tv(x.cl) } : null,
    x.drive ? { g: "drive", k: "привод", v: tv(x.drive) } : null,
    x.body ? { g: "car", k: "кузов", v: tv(x.body) } : null,
    x.owners ? { g: "user", k: "владельцев", v: x.owners } : null,
    x.cond ? { g: "check", k: "состояние", v: tv(x.cond) } : null,
    c.rg || c.ct ? { g: "pin", k: "где", v: place(c), sub: c.ct && c.rg && c.ct !== c.rg ? tv(c.rg) : undefined } : null,
  ].filter(Boolean) as Tile[];

  const terms: [GlyphName, string, string][] = [];
  if (x.torg) terms.push(["percent", "Торг", "уместен"]);
  if (x.obmen) terms.push(["sort", "Обмен", "рассмотрит"]);
  if (x.kredit) terms.push(["cal", "Кредит или рассрочка", "возможны"]);
  if (x.gen) terms.push(["doc", "Генеральная доверенность", "оформит"]);

  const own = isOwn(c.id), ext = isExt(c.id), sources = [{ src: c.src, url: c.url!, p: c.p, d: c.d }, ...(c.also ?? [])].sort((a, b) => (b.d ?? "").localeCompare(a.d ?? ""));
  const prices = [...new Set(sources.map((s) => s.p).filter(Boolean))] as number[];
  const onSale = c.fd ? Math.floor(ageDays(c.fd)) : 0;
  const live = items.find((y) => y.id === c.id), dn = live?.dn ?? c.dn;
  const same = (c.so ?? []).flatMap((id) => items.find((y) => y.id === id) ?? []);
  const similar = c.md === OTHER_MODEL ? [] : items
    .filter((y) => y.id !== c.id && y.mk === c.mk && y.md === c.md && y.p && (!c.y || !y.y || Math.abs(y.y - c.y) <= 1))
    .sort((a, b) => Math.abs((a.p ?? 0) - (c.p ?? 0)) - Math.abs((b.p ?? 0) - (c.p ?? 0)))
    .slice(0, 8).map((y) => (isOwn(y.id) || isExt(y.id) ? y : lite(y)));
  const full = original(c.tx ?? "");
  const me = ext ? c : own ? { ...lite(c), ph: c.ph.slice(0, 1).map((u) => `${u}s/`) } : lite(c);
  // длиннее — это уже не пометка к цене, а всё объявление одной строкой: оно есть в описании
  const note = c.pn && c.pn.length <= 80 ? clean(c.pn).replace(/\$|сум|so.?m|(?<!\p{L})(?:nar[xh]i?|нархи?|цена|narxlari)(?!\p{L})[\s:–-]*/giu, "").trim() : "";

  return (
    <main className="wrap">
      <Viewed c={me} />
      <div className="crumbs"><Back /><span className="sm dim">{ago(c.d)}</span></div>

      <div className="cp">
        <div className="c-gal">{ext ? <SiteShot c={c} big /> : only ? <Round posts={vids} cover={c.ph[0]} alt={`${name} ${c.y ?? ""}`} />
          : <><Gallery photos={c.ph} alt={`${name} ${c.y ?? ""}`} />{vids.length > 0 && <Round posts={vids} alt={`${name} ${c.y ?? ""}`} />}</>}</div>

          <section className={`panel pc c-price ${m && m.diff <= HOT && !isRs(c) ? "glow once lit" : ""}`} id="price-card">
            <div className="hd">
              <h1 className="c-name">{name}</h1>
              <span className="sm dim">{[c.y, fmtKm(c.km), place(c)].filter(Boolean).join(" · ")}</span>
            </div>
            <Price p={c.p} rate={rate} big was={dn && c.p ? c.p + dn : undefined} />
            {ear("p") && <p className="sm dim" style={{ margin: "-8px 0 0" }}>{t("Цену назвали в видео, уточните её у продавца.")}</p>}
            {isRs(c) && <Owed c={c} rate={rate} />}
            {(x.torg || note && !isRs(c)) && <span className="sm dim" style={{ marginTop: -8 }}>{[x.torg ? t("Торг уместен") : "", isRs(c) ? "" : note].filter(Boolean).join(" · ")}</span>}
            <Actions c={me} title={`${name} ${c.y ?? ""}`} main={<Call k={contact} url={c.url} site={ext ? c.src : undefined} />} />
            {ext ? <p className="sm dim" style={{ margin: 0 }}>{t("Фото, описание и номер продавца — на {s}.", { s: siteName(c.src) })}</p> : <Phones k={contact} site={sources.find((s) => isSite(s.src))?.src} />}
            {m && (
              <div className="mkt">
                <div className="verdict"><MarketMark m={m} /><span className="mono dim">{t("обычно {p} $", { p: fmt(m.median) })}</span></div>
                <MarketBar diff={m.diff} run />
              </div>)}
            <Honest c={{ ...c, sm: live?.sm }} m={m} usual={kmUsual(c, items)} />
          </section>

        <div className="c-body">
          {tiles.length > 0 && (
            <Reveal>
            <section aria-label={t("Характеристики")}>
              <div className="sec-h"><h2 className="h2">{t("Характеристики")}</h2></div>
              <div className="specs">
                {tiles.map((x, i) => (
                  <div key={x.k} className="spec-t" style={{ ["--i" as string]: i }}>
                    <Glyph name={x.g} s="md" />
                    <span className="k">{t(x.k)}</span>
                    <span className={`v ${x.pix ? "pix" : ""}`}>{x.v}</span>
                    {x.sub && <span className="sub">{x.sub}</span>}
                  </div>))}
              </div>
            </section>
            </Reveal>)}

          {x.opts && x.opts.length > 0 && (
            <Reveal><section>
              <div className="sec-h"><h2 className="h2">{t("Комплектация и доработки")}</h2></div>
              <div className="panel opts">{x.opts.map((o) => <span key={o}><Glyph name="check" s="sm" />{t(o)}</span>)}</div>
            </section></Reveal>)}

          {terms.length > 0 && (
            <Reveal><section>
              <div className="sec-h"><h2 className="h2">{t("Условия сделки")}</h2></div>
              <div className="panel terms">
                {terms.map(([g, k, v]) => <div key={k} className="row"><span className="t"><Glyph name={g} s="sm" />{t(k)}</span><span className="sm dim">{t(v)}</span></div>)}
              </div>
            </section></Reveal>)}

          {!ext && !(c.say && full.length < 40) && <Reveal><section>
            <div className="sec-h"><h2 className="h2">{t("Описание продавца")}</h2></div>
            <div className="panel">
              {full ? <p className="quote full">{full}</p> : <p className="sm dim" style={{ margin: 0 }}>{t("Продавец не добавил описания.")}</p>}
            </div>
          </section></Reveal>}

          {c.say && (
            <Reveal><section>
              <div className="sec-h"><h2 className="h2">{t("Что говорят в видео")}</h2></div>
              <Said text={c.say} />
            </section></Reveal>)}

          {m && c.p && (
            <Reveal><section className="mk-sec">
              <div className="sec-h"><div className="sec-t"><h2 className="h2">{t("Сколько стоят такие машины")}</h2><span className="sm dim">{c.md}{c.y ? ` ${c.y - 1}–${c.y + 1}` : ""} {t("в продаже сейчас")}</span></div></div>
              <MarketSimple c={c} m={m} />
            </section></Reveal>)}

          {m && c.p && m.diff > ODD && !isRs(c) && (
            <Reveal><section>
              <div className="sec-h"><h2 className="h2">{t("Что будет с ценой")}</h2></div>
              <MorePrice c={{ mk: c.mk, md: c.md, y: c.y, p: c.p, rg: c.rg, paint: c.pz || x.paint === "чистая" || x.paint === "без окраса" ? "clean" : x.paint?.startsWith("крашен") ? "dyed" : undefined }} items={items} />
            </section></Reveal>)}

          <Story c={c} dn={dn} days={onSale} sell={sell?.[`${c.mk}|${c.md}`]} />

          <Reveal><section>
            <div className="sec-h"><div className="sec-t"><h2 className="h2">{t("Где продаётся")}</h2>
              <span className="sm dim">{onSale >= 1 ? t("В продаже {n} {u}", { n: onSale, u: plural(onSale, "день", "дня", "дней") }) : t("Появилась сегодня")}{sources.length > 1 ? ` · ${t("в {n} {u}", { n: sources.length, u: plural(sources.length, "месте", "местах", "местах") })}` : ""}</span></div></div>
            <div className="panel">
            {own ? <p className="own-s"><Glyph name="user" s="sm" /><span><b>{t("Объявление подал сам продавец")}</b><span className="sm dim">{t("Оно есть только на dot.avto. Номер и цену указал продавец.")}</span></span></p> : <>
            {prices.length > 1 && <p className="sm" style={{ margin: "0 0 8px" }}>{t("Цена в разных объявлениях отличается: {p}.", { p: prices.map((p) => `${fmt(p)} $`).join(` ${t("и")} `) })}</p>}
            <div className="srcs">
              {sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noopener">
                  <span className="tl" />
                  <span style={{ display: "grid", gap: 4 }}><span className="mono">{isSite(s.src) ? siteName(s.src) : `t.me/${s.src}`}</span><span className="xs dim">{ago(s.d)}</span></span>
                  <span style={{ display: "flex", alignItems: "center", gap: 12 }}>{s.p && <span className="p tnum">{fmt(s.p)} $</span>}<Glyph name="ext" s="sm" /></span>
                </a>))}
            </div></>}
            </div>
          </section></Reveal>

          <section className="panel safe">
            <Glyph name="lock" s="sm" />
            <div style={{ display: "grid", gap: 6 }}>
              <b style={{ fontWeight: 500 }}>{t("Не переводите деньги заранее")}</b>
              <span className="sm dim">{t("Смотрите машину вживую, сверяйте документы и номер кузова. dot.avto не продаёт машины и не принимает оплату: вы договариваетесь с продавцом напрямую.")}</span>
            </div>
          </section>
        </div>
      </div>

      {same.length > 0 && (
        <section aria-label={t("Ещё с этого номера")}>
          <div className="sec-h"><div className="sec-t"><h2 className="h2">{t("Ещё с этого номера")}</h2><span className="sm dim">{t((c.sl ?? 0) > 2 ? "На этом номере {n} {u}: похоже на перекупа или салон" : "На этом номере {n} {u}", { n: c.sl ?? 0, u: plural(c.sl ?? 0, "машина", "машины", "машин") })}</span></div></div>
          <div className="hscroll">{same.map((s, i) => <CarCard key={s.id} c={s} m={market(s)} rate={rate} i={i} />)}</div>
        </section>)}

      {similar.length > 0 && (
        <section aria-label={t("Похожие машины")}>
          <div className="sec-h"><div className="sec-t"><h2 className="h2">{t("Похожие {md}", { md: c.md })}</h2><span className="sm dim">{c.y ? `${c.y - 1}–${c.y + 1}, ${t("ближе по цене")}` : t("Ближе по цене")}</span></div></div>
          <div className="hscroll">{similar.map((s, i) => <CarCard key={s.id} c={s} m={market(s)} rate={rate} i={i} />)}</div>
        </section>)}

      <BuyBar c={me} call={<Call k={contact} url={c.url} short site={ext ? c.src : undefined} />} rate={rate} />
    </main>
  );
}
