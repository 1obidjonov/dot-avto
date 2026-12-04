"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { carName, plural } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { DotLoader, Glyph } from "../dots";
import { Market, peersOf } from "../car/market";

// Большой рынок модели: /market/?id=123 — все такие же машины в продаже рядом с этой, на графике и списком.
function Market_() {
  const id = Number(useSearchParams().get("id"));
  const feed = useFeed();
  const c = feed?.byId.get(id);
  useEffect(() => { if (c) document.title = `Рынок ${carName(c)} · dot.avto`; }, [c]);

  if (!feed) return <main className="wrap mk-page"><div style={{ padding: "80px 0", display: "grid", placeItems: "center" }}><DotLoader /></div></main>;
  if (!c || !c.p) return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      <section className="blank" style={{ marginTop: 32 }}>
        <Glyph name="car" s="xl" />
        <p className="title" style={{ margin: 0 }}>Машину продали или сняли с продажи</p>
        <p className="sm dim" style={{ margin: 0 }}>Рынок строим вокруг машины из ленты. Откройте любую — и сравните с похожими.</p>
        <Link href="/cars/" className="btn">Открыть каталог</Link>
      </section>
    </main>
  );
  const n = peersOf(c, feed.data.items, 99).length + 1;
  return (
    <main className="wrap mk-page">
      <div className="crumbs"><Link href={`/car/?id=${c.id}`} className="link"><Glyph name="left" s="sm" /> К машине</Link></div>
      <div className="sec-h"><div className="sec-t">
        <h1 className="h2">Рынок {carName(c)}</h1>
        <span className="sm dim">{n} {plural(n, "машина", "машины", "машин")} этой модели в продаже. Красная точка — машина, с которой вы пришли.</span>
      </div></div>
      <Market c={c} items={feed.data.items} />
    </main>
  );
}

export default function MarketPage() {
  return <Suspense fallback={null}><Market_ /></Suspense>;
}
