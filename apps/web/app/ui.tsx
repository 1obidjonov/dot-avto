import Link from "next/link";
import { type Car, FUEL, TRANS, ago, fmt, fmtKm, plural } from "@/lib/data";

export type Market = { median: number; diff: number; count: number } | null;

/** Цена относительно рынка: красная точка только у «ниже рынка». */
export function MarketMark({ m }: { m: Market }) {
  if (!m) return null;
  const pct = Math.round(m.diff * 100);
  if (pct <= -10) return <span className="mk low"><i />ниже рынка на {-pct}%</span>;
  if (pct >= 10) return <span className="mk"><i />выше рынка на {pct}%</span>;
  return <span className="mk mid"><i />в рынке</span>;
}

/** 24 точки: шкала от −30% до +30% к медиане, красная — эта машина. */
export function MarketBar({ m }: { m: NonNullable<Market> }) {
  const pos = Math.max(0, Math.min(23, Math.round(((m.diff + 0.3) / 0.6) * 23)));
  return (
    <div className="dotbar" aria-hidden>
      {Array.from({ length: 24 }, (_, i) => <i key={i} className={i === pos ? "now" : i === 11 || i === 12 ? "on" : ""} />)}
    </div>
  );
}

export function Specs({ c }: { c: Car }) {
  const s = [c.y, fmtKm(c.km), c.e ? `${c.e} л` : null, c.tr ? TRANS[c.tr] : null, c.f ? FUEL[c.f] : null].filter(Boolean);
  return <div className="spec">{s.map((x, i) => <span key={i}>{x}</span>)}</div>;
}

export function CarCard({ c, m }: { c: Car; m: Market }) {
  return (
    <Link href={`/car/${c.id}/`} className="card">
      <div className="ph">
        {c.ph[0] ? <div className="img" role="img" aria-label={c.t} style={{ backgroundImage: `url("${c.ph[0]}")` }} />
          : <div className="noph lbl">нет фото</div>}
        {(c.pc ?? c.ph.length) > 1 && <span className="cnt">{c.pc ?? c.ph.length} фото</span>}
      </div>
      <div className="body">
        <h3 className="title">{c.t}</h3>
        <div className="price">
          {c.p ? <>{fmt(c.p)}<span className="unit">$</span></> : <span className="unit">цена не указана</span>}
        </div>
        <MarketMark m={m} />
        <Specs c={c} />
        <div className="meta"><span>{[c.ct ?? c.rg].filter(Boolean).join("")}</span>
          <span>{c.n > 1 ? `${c.n} ${plural(c.n, "канал", "канала", "каналов")} · ` : ""}{ago(c.d)}</span></div>
      </div>
    </Link>
  );
}

export function Brand() {
  return (
    <span className="brand" aria-label="dot.avto">
      dot<i aria-hidden />
      <span>avto</span>
    </span>
  );
}
