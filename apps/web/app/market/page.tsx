"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { isLow, carName, plural } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { DotLoader, Glyph } from "../dots";
import { Regions } from "../car/more";
import { Market, ModelMarket, modelOf, peersOf } from "../car/market";

// Большой рынок модели. /market/?id=123 — все такие же машины рядом с этой; /market/?mk=&md= — вся модель (вход из каталога).
function Market_() {
  const sp = useSearchParams();
  const id = Number(sp.get("id")), md = sp.get("md") ?? "";
  const feed = useFeed();
  const c = feed?.byId.get(id);
  const mk = sp.get("mk") || feed?.data.items.find((y) => y.md === md)?.mk || "";
  useEffect(() => { if (c) document.title = `${t("Рынок {x}", { x: carName(c) })} · dot.avto`; else if (md) document.title = `${t("Рынок {x}", { x: `${mk} ${md}` })} · dot.avto`; }, [c, mk, md]);

  if (!feed) return <main className="wrap mk-page"><div style={{ padding: "80px 0", display: "grid", placeItems: "center" }}><DotLoader /></div></main>;
  if (!id && md) {
    const n = modelOf(mk, md, feed.data.items).length;
    const yf = Number(sp.get("yFrom")) || undefined, yt = Number(sp.get("yTo")) || undefined;
    return (
      <main className="wrap mk-page">
        <div className="crumbs"><Link href={`/cars/?mk=${encodeURIComponent(mk)}&md=${encodeURIComponent(md)}`} className="link"><Glyph name="left" s="sm" /> {t("К каталогу {x}", { x: md })}</Link></div>
        <div className="sec-h"><div className="sec-t">
          <h1 className="h2">{t("Рынок {x}", { x: `${mk} ${md}` })}</h1>
          <span className="sm dim">{n ? t("{n} {u} в продаже. Цена, пробег и год каждой — сравните сами.", { n, u: plural(n, "машина", "машины", "машин") }) : t("Сейчас таких машин в продаже нет.")}</span>
        </div></div>
        {n > 0 ? <ModelMarket mk={mk} md={md} items={feed.data.items} deal={(y) => isLow(feed.market(y)?.diff)} yFrom={yf} yTo={yt} />
          : <Link href="/cars/" className="btn">{t("Открыть каталог")}</Link>}
        <Regions mk={mk} md={md} items={feed.data.items} />
      </main>
    );
  }
  if (!c || !c.p) return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      <section className="blank" style={{ marginTop: 32 }}>
        <Glyph name="car" s="xl" />
        <p className="title" style={{ margin: 0 }}>{t("Машину продали или сняли с продажи")}</p>
        <p className="sm dim" style={{ margin: 0 }}>{t("Рынок строим вокруг машины из ленты. Откройте любую — и сравните с похожими.")}</p>
        <Link href="/cars/" className="btn">{t("Открыть каталог")}</Link>
      </section>
    </main>
  );
  const n = peersOf(c, feed.data.items, 99).length + 1;
  return (
    <main className="wrap mk-page">
      <div className="crumbs"><Link href={`/car/?id=${c.id}`} className="link"><Glyph name="left" s="sm" /> {t("К машине")}</Link></div>
      <div className="sec-h"><div className="sec-t">
        <h1 className="h2">{t("Рынок {x}", { x: carName(c) })}</h1>
        <span className="sm dim">{t("{n} {u} этой модели в продаже. Красная точка — машина, с которой вы пришли.", { n, u: plural(n, "машина", "машины", "машин") })}</span>
      </div></div>
      <Market c={c} items={feed.data.items} />
    </main>
  );
}

export default function MarketPage() {
  return <Suspense fallback={null}><Market_ /></Suspense>;
}
