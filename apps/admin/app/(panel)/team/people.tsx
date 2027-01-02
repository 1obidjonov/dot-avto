"use client";
import { useState } from "react";
import { ROLE, n, nameOf, since } from "../../../lib/labels";
import type { Area } from "../../../lib/auth";
import { addMember, memberAct, setAreas } from "../../actions";
import { Face, Pick, Sure, useSend } from "../../ui";

type P = { id: number; email: string; name: string | null; photo: string | null; role: string; areas: Area[]; blocked: boolean; app: boolean; seen: number | null; work: number; won: number };
export function People({ list, me }: { list: P[]; me: number }) {
  const [mail, setMail] = useState(""), [bad, setBad] = useState(""), [send, busy] = useSend();
  const state = (u: P) => (u.blocked ? "Доступ закрыт" : !u.seen ? "Входа пока не было" : Date.now() - u.seen < 5 * 6e4 ? "Сейчас здесь" : `Последний вход ${since(u.seen) === "только что" ? "только что" : `${since(u.seen)} назад`}`);
  return <>
    <header className="a-hero"><h1 className="display">Команда</h1></header>
    <div className="a-split"><div className="tm">{list.map((u) => <article key={u.id} className={u.blocked ? "off" : ""}><Face of={u.email} photo={u.photo} s={56} />
      <div><b>{nameOf(u)}</b>{u.name && <small>{u.email}</small>}<p className="sm">{ROLE[u.role]}{u.id === me ? ", это вы" : `. ${state(u)}`}{!u.app && !u.blocked && ". Приложение с кодами не подключено"}{u.work + u.won > 0 && `. В работе ${n(u.work)}, продаж ${n(u.won)}`}</p></div>
      {u.role !== "owner" && <span className="a-row">{!u.blocked && <Pick label="Что видит" value={u.areas.length > 1 ? "all" : u.areas[0]} set={(v) => send(() => setAreas(u.id, v === "all" ? ["local", "import"] : [v as Area]))} opts={[["all", "Вся админка"], ["local", "Только площадка"], ["import", "Только «Из Китая»"]]} />}{u.app && !u.blocked && <Sure label="Сбросить коды" yes="Да, подключит приложение заново" busy={busy} onYes={() => send(() => memberAct(u.id, "reset"))} />}
        {u.blocked ? <button className="btn sm ghost" disabled={busy} onClick={() => send(() => memberAct(u.id, "unblock"))}>Вернуть доступ</button> : <Sure label="Закрыть доступ" yes="Да, закрыть сейчас" busy={busy} onYes={() => send(() => memberAct(u.id, "block"))} />}</span>}</article>)}</div>
      <aside className="a-aside"><form className="tm-a" onSubmit={(e) => { e.preventDefault(); send(() => addMember(mail), (r) => (r.error ? setBad(r.error) : setMail(""))); }}><h2 className="h2">Добавить менеджера</h2>
        <label className={`fld ${bad ? "err" : ""}`}><span>{bad || "Почта в dot ID"}</span><input type="email" autoComplete="off" value={mail} onChange={(e) => { setBad(""); setMail(e.target.value); }} /></label><button className="btn" disabled={busy || !mail.trim()}>Добавить</button>
        <p className="sm dim">Менеджер проверяет объявления, правит и убирает машины, разбирает заявки. Можно открыть ему только площадку или только «Из Китая». Людей, источники, наценку, настройки, команду и журнал видит только владелец.</p></form></aside></div></>;
}
