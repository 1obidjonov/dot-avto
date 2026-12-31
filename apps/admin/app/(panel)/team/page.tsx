import { need } from "../../../lib/auth";
import { sql } from "../../../lib/db";
import { ROLE, when } from "../../../lib/labels";
import { addMember, memberAct } from "../../actions";
import { Form } from "../../ui";

export default async function Team() {
  await need("owner");
  const rows = await sql`select * from admin_users order by role desc, id`;
  return <>
    <div className="a-head"><h1>Команда</h1></div>
    <section className="panel" style={{ maxWidth: 560 }}><Form action={addMember} label="Добавить менеджера"><label className="f"><span>Почта в dot ID</span><input className="inp" name="email" type="email" required autoComplete="off" /><span className="hint">Менеджер видит заявки и машины с закупкой. Наценку, настройки и журнал видит только владелец.</span></label></Form></section>
    <div className="a-tw"><table className="a-t"><thead><tr><th>Почта</th><th>Роль</th><th>Приложение с кодами</th><th>Был</th><th>Действия</th></tr></thead><tbody>{rows.map((u) => <tr key={u.id} className={u.blocked ? "off" : ""}>
      <td>{u.email}</td><td>{ROLE[u.role]}</td><td>{u.totp_on ? "подключено" : "нет"}</td><td>{u.last_seen_at ? when(u.last_seen_at) : "ещё не входил"}</td>
      <td>{u.role !== "owner" && <div className="a-row"><Form action={memberAct.bind(null, u.id, u.blocked ? "unblock" : "block")} label={u.blocked ? "Вернуть доступ" : "Закрыть доступ"} cls="ghost" ask={u.blocked ? undefined : `Закрыть доступ для ${u.email}?`} />
        {u.totp_on && <Form action={memberAct.bind(null, u.id, "reset")} label="Сбросить коды" cls="ghost" ask={`${u.email} подключит приложение заново при следующем входе. Сбросить?`} />}</div>}</td></tr>)}</tbody></table></div></>;
}
