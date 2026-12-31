import Link from "next/link";
import { notFound } from "next/navigation";
import { need } from "../../../../lib/auth";
import { sql } from "../../../../lib/db";
import { ACT, CONTACT, LEAD, usd, when } from "../../../../lib/labels";
import { deleteLead, saveLead } from "../../../actions";
import { Form } from "../../../ui";

export default async function Lead({ params }: { params: Promise<{ id: string }> }) {
  const me = await need(), id = Number((await params).id);
  if (!Number.isInteger(id) || id > 2e9) notFound();
  const [[l], team, hist] = await Promise.all([sql`select * from leads where id = ${id}`, sql`select id, email from admin_users where not blocked order by id`,
    sql`select a.*, u.email from admin_log a left join admin_users u on u.id = a.user_id where target = ${`lead:${id}`} order by at desc limit 50`]);
  if (!l) notFound();
  const tel = l.phone.replace(/[^+\d]/g, "");
  return <>
    <div className="a-head"><div><Link href="/leads/" className="sm dim">Заявки</Link><h1>{l.name}</h1></div></div>
    <div className="a-two"><div className="a-main">
      <section className="panel"><div className="a-kv">
        <div><span className="k">Телефон</span><span className="v"><a className="link" href={`tel:${tel}`}>{l.phone}</a></span></div>
        <div><span className="k">Как связаться</span><span className="v">{l.contact === "whatsapp" ? <a className="link" href={`https://wa.me/${tel.replace("+", "")}`} target="_blank" rel="noreferrer">WhatsApp</a> : l.contact === "telegram" ? <a className="link" href={`https://t.me/${tel}`} target="_blank" rel="noreferrer">Telegram</a> : CONTACT[l.contact]}</span></div>
        <div><span className="k">Язык</span><span className="v">{l.lang === "uz" ? "узбекский" : "русский"}</span></div>
        <div><span className="k">Машина</span><span className="v">{l.car_id ? <Link className="link" href={`/cars/${l.car_id}/`}>{l.car_title}</Link> : l.car_title ?? "—"}</span></div>
        {l.price_usd && <div><span className="k">Цена на момент заявки</span><span className="v">{usd(l.price_usd)}</span></div>}
        {l.message && <div><span className="k">Вопрос</span><span className="v">{l.message}</span></div>}
        <div><span className="k">Пришла</span><span className="v">{when(l.created_at)}</span></div></div></section>
      <section className="panel"><h2 className="h2" style={{ marginBottom: 8 }}>История</h2><div className="a-kv">{hist.map((h) => <div key={h.id}><span>{ACT[h.action] ?? h.action}{h.detail.status ? `: ${LEAD[h.detail.status[0]]} → ${LEAD[h.detail.status[1]]}` : ""}</span><span className="v dim sm">{h.email?.split("@")[0]} {when(h.at)}</span></div>)}</div></section></div>
      <div className="a-main"><section className="panel"><Form action={saveLead.bind(null, id)}>
        <label className="f"><span>Статус</span><select className="inp" name="status" key={l.status} defaultValue={l.status}>{Object.entries(LEAD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="f"><span>Ответственный</span><select className="inp" name="who" key={l.assigned_to} defaultValue={l.assigned_to ?? ""}><option value="">никто</option>{team.map((u) => <option key={u.id} value={u.id}>{u.email}</option>)}</select></label>
        <label className="f"><span>Заметка</span><textarea className="inp" name="note" rows={4} defaultValue={l.note ?? ""} /></label></Form></section>
        {me.role === "owner" && <Form action={deleteLead.bind(null, id)} label="Удалить заявку" cls="danger" ask="Удалить заявку вместе с именем и телефоном? Вернуть нельзя." />}</div></div></>;
}
