"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sheet } from "@/app/ui";
import { n, pl } from "../../../../lib/labels";
import { blockUser, dropUser } from "../../../actions";
import { Sure, useSend } from "../../../ui";

const WORD = "удалить";
export function Desk({ id, blocked, ads, fav, find }: { id: number; blocked: boolean; ads: number; fav: number; find: number }) {
  const r = useRouter(), [open, setOpen] = useState(false), [w, setW] = useState(""), [send, busy] = useSend();
  const gone = [ads && `${n(ads)} ${pl(ads, "объявление", "объявления", "объявлений")} с фото`, fav && `избранное: ${n(fav)}`, find && `поиски и уведомления: ${n(find)}`, "вход на всех устройствах"].filter(Boolean) as string[];
  return <section className="pd">
    <p className="dim" style={{ margin: 0 }}>{blocked ? "Подать объявление не может, его машин на сайте нет." : "Заблокированный не сможет подать объявление, а его машины пропадут с сайта."}</p>
    <div className="a-row">{blocked ? <button className="btn sm" disabled={busy} onClick={() => send(() => blockUser(id, false))}>Разблокировать</button> : <Sure label="Заблокировать" yes="Да, закрыть подачу" busy={busy} onYes={() => send(() => blockUser(id, true))} />}
      <button className="btn sm ghost" onClick={() => { setW(""); setOpen(true); }}>Удалить данные</button></div>
    {open && <Sheet title="Удалить все данные человека" onClose={() => setOpen(false)} foot={<button className="btn red" disabled={busy || w.trim().toLowerCase() !== WORD} onClick={() => send(() => dropUser(id), (x) => { if (x.ok) r.push("/people/"); })}>{busy ? "Удаляем" : "Удалить навсегда"}</button>}>
      <form className="gr-e one" onSubmit={(e) => e.preventDefault()}><p>Это делают по просьбе самого человека. Вернуть будет нельзя. Пропадёт:</p><ul className="gr-l">{gone.map((g) => <li key={g}>{g}</li>)}</ul>
        <label className="fld"><span>Напишите «{WORD}»</span><input value={w} autoComplete="off" onChange={(e) => setW(e.target.value)} /></label></form></Sheet>}
  </section>;
}
