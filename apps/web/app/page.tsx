"use client";
import { t } from "@/lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { accountsOn } from "@/lib/account";
import { useFeed } from "@/lib/feed";
import { buildPicks, homeStats } from "@/lib/picks";
import { useStore } from "@/lib/store";
import { Reveal } from "./field";
import { Banner, Budgets, Cols, End, Hero, Models, Pulse, Rail, Regions } from "./home";

// Главная: первый экран с поиском, бюджеты и лента подборок, которая подгружается по мере прокрутки.
export default function Home() {
  const feed = useFeed();
  const me = useStore();
  const [shown, setShown] = useState(5);
  const more = useRef<HTMLDivElement>(null);

  const recentIds = useMemo(() => me.recent.map((r) => r.id), [me.recent]);
  const seen = useMemo(() => new Set(recentIds), [recentIds]);
  const st = useMemo(() => (feed ? homeStats(feed.data.items, feed.market) : null), [feed]);
  const signedIn = !!me.acct;
  const picks = useMemo(() => (feed ? buildPicks(feed.data.items, feed.market, recentIds, accountsOn && !signedIn) : []), [feed, recentIds, signedIn]);

  useEffect(() => {
    const el = more.current;
    if (!el || !picks.length) return;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) setShown((v) => v + 4); }, { rootMargin: "1200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [picks.length, shown]);

  return (
    <main className="wrap home">
      <Hero feed={feed} st={st} />
      <Reveal><Budgets st={st} /></Reveal>
      {!feed || !st ? (
        <>
          <Rail title={t("Свежие")} href="/cars/" cars={null} feed={null} seen={seen} />
          <Rail title={t("Дешевле рынка")} href="/cars/?low=1&sort=deal" cars={null} feed={null} seen={seen} />
        </>
      ) : (
        <>
          {picks.slice(0, shown).map((p) => (
            <Reveal key={p.key}>
              {p.kind === "rail" ? <Rail title={p.title} sub={p.sub} href={p.href} cars={p.cars} feed={feed} seen={seen} />
                : p.kind === "models" ? <Models title={p.title} models={p.models} />
                : p.kind === "cols" ? <Cols title={p.title} cols={p.cols} />
                  : p.kind === "regions" ? <Regions title={p.title} regions={p.regions} />
                    : p.kind === "pulse" ? <Pulse feed={feed} st={st} />
                      : <Banner id={p.id} st={st} />}
            </Reveal>))}
          {shown < picks.length ? <div ref={more} className="more-s"><Rail title={t("Ещё подборки")} href="/cars/" cars={null} feed={null} seen={seen} /></div> : <End st={st} />}
        </>
      )}
    </main>
  );
}
