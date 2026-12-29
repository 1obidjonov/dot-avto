"use client";
import { t, tv } from "@/lib/i18n";
// Бесконечная лента главной: после подборок идут все машины подряд, вперемешку с лентами моделей и регионов.
// Карточка попадает на экран только с уже загруженным фото, поэтому сетка не дёргается и в ней нет дыр.
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { Car } from "@/lib/data";
import type { Feed } from "@/lib/feed";
import { type Pick, endlessPool, endlessRails } from "@/lib/picks";
import { Glyph } from "./dots";
import { Reveal } from "./field";
import { Rail } from "./home";
import { CarCard, CardSkeleton } from "./ui";

const STEP = 12;      // карточек в блоке: ровные ряды при 2, 3 и 4 колонках
const BATCH = 24;     // сколько фото проверяем за раз
const AHEAD = "2400px 0px";

/** Где человек остановился: чтобы «назад» с машины вернул в то же место ленты. */
export const keep: { shown: number; cars: Car[]; blocks: number; y: number; href: string; top: number } = { shown: 5, cars: [], blocks: 0, y: 0, href: "", top: 0 };
let popped = 0;
if (typeof window !== "undefined") window.addEventListener("popstate", () => { popped = Date.now(); });
export const cameBack = () => keep.y > 0 && Date.now() - popped < 4000;

/** true — фото открылось; null — не дождались ответа (медленная сеть): карточку всё равно берём. */
const probe = (src: string) => new Promise<boolean | null>((done) => {
  const im = new Image();
  im.referrerPolicy = "no-referrer";
  im.onload = () => done(true);
  im.onerror = () => done(false);
  im.src = src.split("#")[0];
  setTimeout(() => done(null), 6000);
});

export function Endless({ feed, picks, seen }: { feed: Feed; picks: Pick[]; seen: Set<number> }) {
  const [cars, setCars] = useState<Car[]>(() => (cameBack() ? keep.cars : []));
  const [blocks, setBlocks] = useState(() => (cameBack() ? keep.blocks : 1));
  const [end, setEnd] = useState(false);
  const pool = useMemo(() => endlessPool(feed.data.items, feed.market, picks), [feed, picks]);
  const rails = useMemo(() => endlessRails(feed.data.items, feed.market), [feed]);
  const tried = useRef(new Set(cars.map((c) => c.id)));
  const busy = useRef(false);
  const empty = useRef(0);
  const more = useRef<HTMLDivElement>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { keep.cars = cars; keep.blocks = blocks; }, [cars, blocks]);

  // держим в запасе один готовый блок сверх показанного
  useEffect(() => {
    if (end || busy.current || cars.length >= (blocks + 1) * STEP) return;
    const next = pool.filter((c) => !tried.current.has(c.id)).slice(0, BATCH);
    if (!next.length || empty.current >= 5) { setEnd(true); return; }  // машины кончились или фото не открываются совсем
    busy.current = true;
    next.forEach((c) => tried.current.add(c.id));
    Promise.all(next.map((c) => probe(c.ph[0]))).then((ok) => {
      busy.current = false;
      if (!live.current) return;
      const good = next.filter((_, i) => ok[i] !== false);
      empty.current = good.length ? 0 : empty.current + 1;
      setCars((a) => [...a, ...good]);
    });
  }, [cars, blocks, pool, end]);

  const ready = Math.min(blocks, end ? Math.ceil(cars.length / STEP) : Math.floor(cars.length / STEP));
  useEffect(() => {
    const el = more.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting && ready === blocks) setBlocks(blocks + 1); }, { rootMargin: AHEAD });
    io.observe(el);
    return () => io.disconnect();
  }, [ready, blocks]);
  const done = end && ready * STEP >= cars.length;

  return (
    <section className="endless" aria-label={t("Все машины")}>
      <div className="sec-h">
        <h2 className="h2">{t("Все машины")}</h2>
        <Link href="/cars/" className="link">{t("Каталог")}<Glyph name="right" s="xs" /></Link>
      </div>
      {Array.from({ length: ready }, (_, k) => {
        const r = k % 2 === 1 ? rails[(k - 1) / 2] : undefined;
        return (
          <Fragment key={k}>
            <div className="grid">
              {cars.slice(k * STEP, (k + 1) * STEP).map((c, i) => <CarCard key={c.id} c={c} m={feed.market(c)} rate={feed.rate} i={i} seen={seen.has(c.id)} />)}
            </div>
            {r && <Reveal><Rail title={r.region ? tv(r.title) : r.title} sub={r.sub} href={r.href} cars={r.cars} feed={feed} seen={seen} /></Reveal>}
          </Fragment>);
      })}
      {done
        ? <div className="more"><Link href="/cars/" className="btn">{t("Открыть каталог")}</Link></div>
        : <div ref={more} className="grid more-s" aria-hidden><CardSkeleton n={4} /></div>}
    </section>
  );
}
