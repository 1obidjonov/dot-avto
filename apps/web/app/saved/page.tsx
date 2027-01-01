"use client";
import { t, tv } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { carHref, fmt, fmtKm, isImp } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { useImport } from "@/lib/import/feed";
import { type Snap, store, useStore } from "@/lib/store";
import { TgAlerts } from "../alerts";
import { Glyph } from "../dots";
import { Photo, toast } from "../ui";

function Row({ s, i, live, onRemove }: { s: Snap; i: number; live: { p: number | null } | null; onRemove?: () => void }) {
  const gone = live === null;
  const delta = live && live.p && s.p ? live.p - s.p : 0;
  const body = (
    <>
      <div className="th"><Photo src={s.ph} alt="" /></div>
      <div className="info">
        <b>{s.t}</b>
        <span className="mono">{live?.p ? `${fmt(live.p)} $` : s.p ? `${fmt(s.p)} $` : t("цена не указана")}
          {delta !== 0 && <span className={`delta ${delta < 0 ? "down" : ""}`}> {delta < 0 ? "−" : "+"}{fmt(Math.abs(delta))} $</span>}</span>
        <span className="xs dim">{gone ? t("Продана или снята с продажи") : [fmtKm(s.km), isImp(s.id) ? t("под ключ в Ташкенте") : tv(s.rg)].filter(Boolean).join(" · ")}</span>
      </div>
    </>
  );
  return (
    <div className={`saved-row ${gone ? "gone" : ""}`} style={{ ["--i" as string]: i }}>
      {gone ? body : <Link href={carHref(s.id)} style={{ display: "contents" }}>{body}</Link>}
      {onRemove && <button className="ibtn" onClick={onRemove} aria-label={t("Убрать")}><Glyph name="x" s="sm" /></button>}
    </div>
  );
}

export default function Saved() {
  const me = useStore();
  const feed = useFeed();
  const [tab, setTab] = useState<"fav" | "recent">("fav");
  useEffect(() => { if (new URLSearchParams(location.search).get("v") === "recent") setTab("recent"); }, []);
  const china = useImport([...me.fav, ...me.recent].some((s) => isImp(s.id)));
  // лента ещё грузится или раздел закрыт — показываем сохранённую цену, а не «продана»
  const now = (id: number) => (isImp(id) ? china?.cat : feed)?.byId.get(id);
  const live = (id: number) => ((isImp(id) ? china : feed) ? now(id) ?? null : { p: null });
  const list = tab === "fav" ? me.fav : me.recent;
  const cheaper = me.fav.filter((s) => { const l = now(s.id); return l?.p && s.p && l.p < s.p; }).length;
  return (
    <main className="wrap">
      <div className="page-h">
        <h1 className="display" style={{ fontSize: "clamp(34px, 5vw, 52px)" }}>{t("Избранное")}</h1>
        <p className="sm dim" style={{ margin: 0 }}>
          {cheaper > 0 ? `${t("{n} из сохранённых подешевели с момента сохранения.", { n: cheaper })} ` : ""}{me.acct ? "" : t("Хранится на этом устройстве — после входа в аккаунт будет на всех.")}
        </p>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === "fav"} className={tab === "fav" ? "on" : ""} onClick={() => setTab("fav")}>{t("Сохранённые")} · {me.fav.length}</button>
          <button role="tab" aria-selected={tab === "recent"} className={tab === "recent" ? "on" : ""} onClick={() => setTab("recent")}>{t("Просмотренные")} · {me.recent.length}</button>
        </div>
        <Link href="/searches/" className="link m-link">{t("Мои поиски")} · {me.searches.length}<Glyph name="right" s="xs" /></Link>
      </div>
      {tab === "fav" && me.fav.some((s) => !isImp(s.id)) && <TgAlerts sub="Напишем, когда машина из избранного подешевеет." back="/saved/" />}
      {list.length === 0 ? (
        <div className="blank">
          <Glyph name={tab === "fav" ? "heart" : "clock"} s="xl" />
          <p className="title" style={{ margin: 0 }}>{tab === "fav" ? t("Пока ничего не сохранено") : t("Вы ещё не смотрели машины")}</p>
          <p className="sm dim" style={{ margin: 0, maxWidth: 440 }}>{t(tab === "fav" ? "Нажмите на сердце на карточке машины — она появится здесь. Покажем, если цена снизится или машину продадут." : "Открытые машины появятся здесь, чтобы к ним было легко вернуться.")}</p>
          <Link href="/cars/" className="btn">{t("Смотреть машины")}</Link>
        </div>
      ) : (
        <div className="stack">
          {list.map((s, i) => <Row key={s.id} s={s} i={i} live={live(s.id)} onRemove={tab === "fav" ? () => { store.removeFav(s.id); toast("Убрали из избранного", { label: "Вернуть", run: () => store.putBack({ fav: [s] }) }); } : undefined} />)}
          {tab === "recent" && <button className="link" style={{ justifySelf: "start", padding: "8px 0" }} onClick={() => { const was = me.recent; store.clearRecent(); toast("История очищена", { label: "Вернуть", run: () => store.putBack({ recent: was }) }); }}>{t("Очистить историю")}</button>}
        </div>
      )}
    </main>
  );
}
