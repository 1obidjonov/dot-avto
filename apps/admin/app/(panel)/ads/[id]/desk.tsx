"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MarketBar } from "@/app/dots";
import { REASONS } from "@/lib/ad.ts";
import { telFmt } from "@/lib/contact";
import { AD, n, pct, usd } from "../../../../lib/labels";
import { blockUser, decideAd } from "../../../actions";
import { Face, Sure, useSend } from "../../../ui";

type A = { id: number; status: string; reason: string | null; price: string; usd: number | null; diff: number | null; med: number | null; cnt: number; name: string; phone: string; tg: string | null };
/** Решение по объявлению: цена рядом с рынком, продавец, «Опубликовать» или «Отклонить» с причиной. */
export function Desk({ a, who }: { a: A; who: { id: number; email: string; name: string | null; nick: string | null; photo: string | null; blocked: boolean; since: string } }) {
  const [no, setNo] = useState(false), [why, setWhy] = useState(""), [send, busy] = useSend(), r = useRouter(), review = a.status === "review";
  const go = (ok: boolean) => send(() => decideAd(a.id, ok, why), (x) => { if (!x.ok) return; const { next } = x as { next?: number }; if (review) r.push(next ? `/ads/${next}/` : "/ads/"); });
  return <section className="pd">
    <div className="pd-t"><span className="num">{a.price}</span><p>{a.usd && <>{usd(a.usd)}, </>}{a.diff != null ? `${Math.abs(a.diff) < 0.03 ? "как у таких же" : `${pct(a.diff)} к таким же`}, обычно ${usd(a.med!)} (${n(a.cnt)} объявл.)` : "сравнить не с чем: таких машин в ленте мало"}</p></div>
    {a.diff != null && <MarketBar diff={a.diff} />}
    {!review && <p className={a.status === "rejected" ? "a-warn" : "sm"}>{AD[a.status]}{a.reason ? `: ${a.reason}` : ""}</p>}
    {no ? <div className="ad-no"><div className="chips">{REASONS.map((x) => <button key={x} className={`chip ${why === x ? "on" : ""}`} aria-pressed={why === x} onClick={() => setWhy(why === x ? "" : x)}>{x}</button>)}</div>
      <label className="fld"><span>Причина, её увидит продавец</span><textarea rows={2} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
      <div className="a-row"><button className="btn" disabled={busy || !why.trim()} onClick={() => go(false)}>{review ? "Отклонить" : "Снять с сайта"}</button><button className="btn ghost" onClick={() => setNo(false)}>Отмена</button></div></div>
      : <div className="a-row">{(review || a.status === "rejected") && <button className="btn" disabled={busy || who.blocked} onClick={() => go(true)}>Опубликовать</button>}{["review", "live", "hidden"].includes(a.status) && <button className="btn ghost" disabled={busy} onClick={() => setNo(true)}>{review ? "Отклонить" : "Снять с сайта"}</button>}</div>}
    <dl className="a-kv"><div><dt>Продавец</dt><dd>{a.name}</dd></div><div><dt>Телефон</dt><dd><a className="u" href={`tel:${a.phone}`}>{telFmt(a.phone)}</a></dd></div>{a.tg && <div><dt>Telegram</dt><dd><a className="u" href={`https://t.me/${a.tg}`} target="_blank" rel="noreferrer">@{a.tg}</a></dd></div>}<div><dt>dot ID</dt><dd className="ad-id"><Face of={who.email} photo={who.photo} s={28} /><span>{who.name ?? (who.nick ? `@${who.nick}` : who.email)}{(who.name || who.nick) && <small>{[who.name && who.nick && `@${who.nick}`, who.email].filter(Boolean).join(", ")}</small>}</span></dd></div><div><dt>С нами</dt><dd>{who.since}</dd></div></dl>
    {who.blocked ? <button className="btn ghost sm" disabled={busy} onClick={() => send(() => blockUser(who.id, false))}>Разблокировать продавца</button> : <Sure label="Заблокировать продавца" yes="Да, убрать все объявления" busy={busy} onYes={() => send(() => blockUser(who.id, true))} />}
  </section>;
}
