"use client";
import Link from "next/link";
import { useState } from "react";
import { ago, fmt, fmtKm } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { type Snap, store, useStore } from "@/lib/store";
import { Glyph } from "../dots";

function Row({ s, i, live, onRemove }: { s: Snap; i: number; live: { p: number | null } | null; onRemove?: () => void }) {
  const gone = live === null;
  const delta = live && live.p && s.p ? live.p - s.p : 0;
  const body = (
    <>
      <div className="th">{s.ph ? <img src={s.ph} alt="" loading="lazy" referrerPolicy="no-referrer" /> : null}</div>
      <div className="info">
        <b>{s.t}</b>
        <span className="mono">{live?.p ? `${fmt(live.p)} $` : s.p ? `${fmt(s.p)} $` : "цена не указана"}
          {delta !== 0 && <span className={`delta ${delta < 0 ? "down" : ""}`}> {delta < 0 ? "−" : "+"}{fmt(Math.abs(delta))} $</span>}</span>
        <span className="xs dim">{gone ? "Продана или снята с продажи" : [fmtKm(s.km), s.rg, `сохранено ${ago(new Date(s.at).toISOString())}`].filter(Boolean).join(" · ")}</span>
      </div>
    </>
  );
  return (
    <div className={`saved-row ${gone ? "gone" : ""}`} style={{ ["--i" as string]: i }}>
      {gone ? body : <Link href={`/car/${s.id}/`} style={{ display: "contents" }}>{body}</Link>}
      {onRemove && <button className="ibtn" onClick={onRemove} aria-label="Убрать"><Glyph name="x" size={2.4} gap={1.2} /></button>}
    </div>
  );
}

export default function Saved() {
  const me = useStore();
  const feed = useFeed();
  const [tab, setTab] = useState<"fav" | "recent">("fav");
  const live = (id: number) => (!feed ? { p: null } : feed.byId.get(id) ?? null);
  const list = tab === "fav" ? me.fav : me.recent;
  const cheaper = me.fav.filter((s) => { const l = feed?.byId.get(s.id); return l?.p && s.p && l.p < s.p; }).length;
  return (
    <main className="wrap">
      <div className="page-h">
        <h1 className="display" style={{ fontSize: "clamp(34px, 5vw, 52px)" }}>Избранное</h1>
        <p className="sm dim" style={{ margin: 0 }}>
          {cheaper > 0 ? `${cheaper} из сохранённых подешевели с момента сохранения. ` : ""}Хранится на этом устройстве — после входа в аккаунт будет на всех.
        </p>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === "fav"} className={tab === "fav" ? "on" : ""} onClick={() => setTab("fav")}>Сохранённые · {me.fav.length}</button>
          <button role="tab" aria-selected={tab === "recent"} className={tab === "recent" ? "on" : ""} onClick={() => setTab("recent")}>Просмотренные · {me.recent.length}</button>
        </div>
      </div>
      {list.length === 0 ? (
        <div className="blank">
          <Glyph name={tab === "fav" ? "heart" : "clock"} size={6} gap={3.5} />
          <p className="title" style={{ margin: 0 }}>{tab === "fav" ? "Пока ничего не сохранено" : "Вы ещё не смотрели машины"}</p>
          <p className="sm dim" style={{ margin: 0, maxWidth: 440 }}>{tab === "fav" ? "Нажмите на сердце на карточке машины — она появится здесь. Покажем, если цена снизится или машину продадут." : "Открытые машины появятся здесь, чтобы к ним было легко вернуться."}</p>
          <Link href="/" className="btn">Смотреть машины</Link>
        </div>
      ) : (
        <div className="stack">
          {list.map((s, i) => <Row key={s.id} s={s} i={i} live={live(s.id)} onRemove={tab === "fav" ? () => store.removeFav(s.id) : undefined} />)}
          {tab === "recent" && <button className="link" style={{ justifySelf: "start", padding: "8px 0" }} onClick={() => store.clearRecent()}>Очистить историю</button>}
        </div>
      )}
    </main>
  );
}
