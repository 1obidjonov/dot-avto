"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { type Car, carName, fmt, isOwn } from "@/lib/data";
import { loadFeed, useFeed } from "@/lib/feed";
import { pull } from "@/lib/pull";
import { ownCar } from "@/lib/own";
import { Glyph } from "../dots";
import { CarSkeleton } from "./skeleton";
import { CarView } from "./view";

// Одна страница на все машины: /car/?id=123. Раньше на каждую машину собиралась своя страница — 1,5 ГБ на выкладку.
// Подробности (текст, все фото, другие каналы) лежат частями по 100 машин: public/data/car/<id/100>.json (scripts/shards.mjs).
const shards = new Map<number, Promise<Map<number, Car>>>();
const shard = (id: number) => {
  const k = Math.floor(id / 100);
  if (!shards.has(k)) shards.set(k, pull(`/data/car/${k}.json`).then((r) => (r.ok ? r.json() : [])).catch(() => [])
    .then((a: Car[]) => new Map(a.map((c) => [c.id, c]))));
  return shards.get(k)!;
};

function Car_() {
  const id = Number(useSearchParams().get("id"));
  const feed = useFeed();
  const [c, setC] = useState<Car | null | undefined>(undefined);
  useEffect(() => {
    setC(undefined);
    if (!Number.isFinite(id) || id <= 0) { setC(null); return; }
    let live = true;
    if (isOwn(id)) loadFeed().then((f) => ownCar(id, f.rate)).then((x) => { if (live) setC(x); }).catch(() => { if (live) setC(null); });
    else shard(id).then((m) => { if (live) setC(m.get(id) ?? null); });
    return () => { live = false; };
  }, [id]);
  useEffect(() => {
    if (c) document.title = `${carName(c)}${c.y ? ` ${c.y}` : ""}${c.p ? ` — ${fmt(c.p)} $` : ""} · dot.avto`;
  }, [c]);

  if (c === undefined || (c && !feed)) return <CarSkeleton />;
  if (!c || !feed || feed.gone.has(c.id)) return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      <section className="blank" style={{ marginTop: 32 }}>
        <Glyph name="car" s="xl" />
        <p className="title" style={{ margin: 0 }}>{t("Машину продали или сняли с продажи")}</p>
        <p className="sm dim" style={{ margin: 0 }}>{t("Объявление сняли с продажи. Похожие машины — в каталоге.")}</p>
        <Link href="/cars/" className="btn">{t("Открыть каталог")}</Link>
      </section>
    </main>
  );
  return <CarView c={c} items={feed.data.items} market={feed.market} rate={feed.rate} />;
}

export default function CarPage() {
  return <Suspense fallback={<CarSkeleton />}><Car_ /></Suspense>;
}
