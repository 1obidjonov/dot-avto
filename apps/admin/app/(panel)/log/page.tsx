import Link from "next/link";
import { need } from "../../../lib/auth";
import { sql } from "../../../lib/db";
import { ACT, LEAD, when } from "../../../lib/labels";

const F: Record<string, string> = { delivery: "доставка", days: "срок", brv: "БРВ", utilFree: "без утильсбора до", erevAsEv: "генератор как электро", usdUzs: "сум за доллар", usdCny: "юаней за доллар", tg: "Telegram", phone: "телефон", chat: "чат", hidden: "скрыта", pinned: "закреплена", price_usd: "своя цена", note: "заметка", status: "статус", who: "ответственный" };
const val = (v: unknown): string => (v === null || v === "" || v === 0 ? "нет" : v === true ? "да" : v === false ? "нет" : Array.isArray(v) ? v.join("–") : LEAD[String(v)] ?? String(v));
function text(a: string, d: Record<string, unknown>) {
  if (a === "markup") { const m = (x: unknown) => { const y = x as { default: number; rules: unknown[] } | null; return y ? `${y.default}%${y.rules.length ? `, правил: ${y.rules.length}` : ""}` : "не было"; }; return `${m(d.old)} → ${m(d.new)}`; }
  return Object.entries(d).map(([k, v]) => `${F[k] ?? k}: ${Array.isArray(v) ? `${val(v[0])} → ${val(v[1])}` : v}`).join("; ");
}
export default async function Log({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await need("owner");
  const before = Number((await searchParams).before) || Number.MAX_SAFE_INTEGER;
  const rows = await sql`select a.*, u.email, t.email as about from admin_log a left join admin_users u on u.id = a.user_id left join admin_users t on a.target = 'user:' || t.id where a.id < ${before} order by a.id desc limit 100`;
  return <>
    <div className="a-head"><h1>Журнал</h1></div>
    <div className="a-tw"><table className="a-t"><thead><tr><th>Когда</th><th>Кто</th><th>Что</th><th>Подробности</th></tr></thead><tbody>{rows.map((r) => { const [k, id] = (r.target ?? "").split(":"); return <tr key={r.id}>
      <td style={{ whiteSpace: "nowrap" }}>{when(r.at)}</td><td>{r.email?.split("@")[0] ?? "—"}</td><td>{ACT[r.action] ?? r.action}{k === "car" ? <> <Link className="link" href={`/cars/${id}/`}>№ {id}</Link></> : k === "lead" ? <> <Link className="link" href={`/leads/${id}/`}>№ {id}</Link></> : null}</td><td className="sm">{r.about ?? text(r.action, r.detail)}</td></tr>; })}</tbody></table></div>
    {rows.length === 100 && <Link className="btn ghost sm" href={`/log/?before=${rows[99].id}`} style={{ justifySelf: "start" }}>Раньше</Link>}</>;
}
