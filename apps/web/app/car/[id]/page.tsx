import { readFileSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type Data, FUEL, TRANS, ago, fmt, fmtKm, marketIndex } from "@/lib/data";
import { CarCard, MarketBar, MarketMark } from "../../ui";

// Файл читается один раз на процесс сборки, а не на каждую страницу.
let cache: { data: Data; byId: Map<string, Data["items"][number]>; market: ReturnType<typeof marketIndex> } | null = null;
const load = () => {
  if (!cache) {
    const data: Data = JSON.parse(readFileSync(join(process.cwd(), "full.json"), "utf8"));
    cache = { data, byId: new Map(data.items.map((c) => [String(c.id), c])), market: marketIndex(data.items) };
  }
  return cache;
};

export function generateStaticParams() {
  return load().data.items.map((c) => ({ id: String(c.id) }));
}

export default async function CarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, byId, market } = load();
  const c = byId.get(id);
  if (!c) notFound();
  const m = market(c);
  // похожие: та же модель ±1 год, ближе всего по цене
  const similar = c.md === "другая модель" ? [] : data.items
    .filter((x) => x.id !== c.id && x.mk === c.mk && x.md === c.md && x.p && (!c.y || !x.y || Math.abs(x.y - c.y) <= 1))
    .sort((a, b) => Math.abs((a.p ?? 0) - (c.p ?? 0)) - Math.abs((b.p ?? 0) - (c.p ?? 0)))
    .slice(0, 4);
  const rows: [string, string | null][] = [
    ["год", c.y ? String(c.y) : null], ["пробег", fmtKm(c.km)], ["двигатель", c.e ? `${c.e} л` : null],
    ["коробка", c.tr ? TRANS[c.tr] : null], ["топливо", c.f ? FUEL[c.f] : null], ["краска", c.pt],
    ["регион", [c.rg, c.ct].filter(Boolean).join(", ") || null],
  ];

  return (
    <main className="car">
      <div className="wide"><Link href="/" className="lbl">← все машины</Link></div>
      {c.ph.length > 0 && (
        <div className="gallery wide">
          {c.ph.map((src, i) => <img key={i} src={src} alt="" referrerPolicy="no-referrer" />)}
        </div>
      )}

      <section className="panel">
        <span className="lbl">{ago(c.d)}</span>
        <h1 className="h" style={{ marginTop: 10 }}>{c.t}</h1>
        <div className="num" style={{ marginTop: 18 }}>{c.p ? fmt(c.p) : "—"}<span className="unit"> $ {c.pn ?? ""}</span></div>
        {m && (<>
          <MarketBar m={m} />
          <MarketMark m={m} />
          <p className="sm dim" style={{ margin: "8px 0 0" }}>Медиана по {m.count} похожим машинам: {fmt(m.median)} $</p>
        </>)}
        <div style={{ marginTop: 16 }}>
          {rows.filter(([, v]) => v).map(([k, v]) => <div className="row" key={k}><span className="lbl">{k}</span><span>{v}</span></div>)}
        </div>
      </section>

      <section className="panel">
        <span className="lbl">текст объявления</span>
        <p className="text">{c.tx}</p>
        <div className="row"><span className="lbl">источник</span>
          <a href={c.url} target="_blank" rel="noopener" className="mono">t.me/{c.src} ↗</a></div>
        {c.n > 1 && <p className="sm dim">Это же объявление ещё в {c.n - 1} канал(ах).</p>}
        <p className="sm dim">Контакты продавца — в оригинальном объявлении.</p>
      </section>

      {similar.length > 0 && (
        <section className="wide">
          <span className="lbl" style={{ margin: "20px 0 12px" }}>похожие машины</span>
          <div className="grid">{similar.map((x) => <CarCard key={x.id} c={{ ...x, ph: x.ph.slice(0, 1), pc: x.ph.length }} m={market(x)} />)}</div>
        </section>
      )}
    </main>
  );
}
