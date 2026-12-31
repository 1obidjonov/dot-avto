import Link from "next/link";
import { need } from "../../../lib/auth";
import { sql } from "../../../lib/db";
import { CONTACT, LEAD, n, usd, when } from "../../../lib/labels";

export default async function Leads({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await need();
  const { s = "" } = await searchParams, st = s in LEAD ? s : "";
  const [rows, counts] = await Promise.all([
    sql`select l.*, u.email from leads l left join admin_users u on u.id = l.assigned_to ${st ? sql`where status = ${st}` : sql``} order by (status = 'new') desc, created_at desc limit 300`,
    sql`select status, count(*)::int as n from leads group by 1`]);
  const by = Object.fromEntries(counts.map((c) => [c.status, c.n]));
  return <>
    <div className="a-head"><h1>Заявки</h1></div>
    <div className="a-row"><Link className={`chip ${st ? "" : "on"}`} href="/leads/">Все<span className="c">{n(counts.reduce((a, c) => a + c.n, 0))}</span></Link>
      {Object.entries(LEAD).map(([k, l]) => <Link key={k} className={`chip ${st === k ? "on" : ""}`} href={`/leads/?s=${k}`}>{l}<span className="c">{n(by[k] ?? 0)}</span></Link>)}</div>
    {rows.length ? <div className="a-tw"><table className="a-t"><thead><tr><th>Клиент</th><th>Машина</th><th className="r">Цена</th><th>Связь</th><th>Статус</th><th>Ответственный</th><th>Когда</th></tr></thead>
      <tbody>{rows.map((l) => <tr key={l.id}><td><Link className="nm" href={`/leads/${l.id}/`}>{l.name}</Link></td><td>{l.car_title ?? "—"}</td><td className="r">{l.price_usd ? usd(l.price_usd) : "—"}</td><td>{CONTACT[l.contact]}</td>
        <td>{l.status === "new" ? <span className="mk low"><i />{LEAD.new}</span> : LEAD[l.status]}</td><td>{l.email?.split("@")[0] ?? "—"}</td><td style={{ whiteSpace: "nowrap" }}>{when(l.created_at)}</td></tr>)}</tbody></table></div>
      : <div className="panel empty"><p className="title">Здесь пусто</p><p className="sm dim">Заявки со страниц машин появятся тут сразу.</p></div>}</>;
}
