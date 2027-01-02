import Link from "next/link";
import { Glyph, type GlyphName } from "@/app/dots";
import { need } from "../../../lib/auth";
import { sql } from "../../../lib/db";
import { ACT, LEAD1, day, hm, n, nameOf } from "../../../lib/labels";

const F: Record<string, string> = { delivery: "доставка, $", days: "срок, дней", brv: "БРВ", utilFree: "без утилизационного сбора до, $", erevAsEv: "генератор как электро", maxAge: "предел возраста", usdUzs: "сум за доллар", usdCny: "юаней за доллар", tg: "Telegram", phone: "телефон", chat: "чат", hidden: "скрыта", pinned: "закреплена", price_usd: "своя цена", note: "заметка", reason: "причина", src: "источник", old: "забытые объявления", c_mk: "марка", c_md: "модель", c_y: "год", c_km: "пробег", c_p: "цена", c_rg: "область", c_ct: "город", c_rs: "вид цены", status: "статус", who: "ответственный" };
const VIEW: [string, string, string[]][] = [["", "Всё", []], ["cars", "Машины", ["car_sold", "car_ok", "car_back", "car_hide", "car_fix", "car_unfix", "removal_ok", "removal_no", "removal_back"]], ["ads", "Объявления и люди", ["ad_new", "ad_ok", "ad_no", "ad_del", "user_block", "user_unblock", "user_del"]], ["import", "Из Китая", ["car", "sync", "lead", "lead_new", "lead_del", "markup", "settings", "open", "close"]], ["price", "Настройки", ["site", "src_on", "src_off"]], ["in", "Входы и доступ", ["login", "login_denied", "2fa_on", "code_fail", "member_add", "member_block", "member_unblock", "member_reset", "member_areas"]]];
const icon = (a: string): GlyphName => (a === "markup" ? "percent" : ["settings", "open", "close", "site"].includes(a) ? "sliders" : a.startsWith("src_") ? "feed" : a.startsWith("car_") ? "car" : a.startsWith("removal") ? "trash" : a.startsWith("lead") ? "tray" : a.startsWith("ad_") ? "doc" : a.startsWith("user_") ? "user" : a === "sync" ? "sync" : a === "car" ? "car" : a.startsWith("member") ? "team" : "lock");
const val = (v: unknown): string => (v === null || v === "" || v === 0 || v === false ? "нет" : v === true ? "да" : Array.isArray(v) ? v.join("–") : typeof v === "number" ? (v > 1900 && v < 2100 ? String(v) : n(v)) : LEAD1[String(v)]?.toLowerCase() ?? String(v));
export default async function Log({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await need("owner");
  const sp = await searchParams, before = Number(sp.before) || Number.MAX_SAFE_INTEGER, [view, , acts] = VIEW.find(([k]) => k === sp.v) ?? VIEW[0];
  const [rows, users] = await Promise.all([sql`select a.*, coalesce(u.name, u.email) as by, coalesce(t.name, t.email) as about from admin_log a left join admin_users u on u.id = a.user_id left join admin_users t on a.target = 'user:' || t.id where a.id < ${before} ${acts.length ? sql`and a.action in ${sql(acts)}` : sql``} order by a.id desc limit 100`, sql`select id, name, email from admin_users`]);
  const text = (a: string, d: Record<string, unknown>) => {
    if (a === "markup") { const m = (x: unknown) => { const y = x as { default: number; rules: unknown[] } | null; return y ? `${String(y.default).replace(".", ",")}%${y.rules.length ? `, правил ${y.rules.length}` : ""}` : "не было"; }; return `${m(d.old)} → ${m(d.new)}`; }
    const who = (x: unknown) => nameOf(users.find((u) => u.id === x)) || "никто";
    return Object.entries(d).map(([k, v]) => `${F[k] ?? k}: ${Array.isArray(v) ? (k === "who" ? `${who(v[0])} → ${who(v[1])}` : `${val(v[0])} → ${val(v[1])}`) : v}`).join("; ");
  };
  const days = new Map<string, typeof rows[number][]>();
  for (const r of rows) { const k = day(r.at); days.set(k, [...(days.get(k) ?? []), r]); }
  return <>
    <header className="a-hero"><h1 className="display">Журнал</h1></header>
    <div className="chips scroll a-tabs">{VIEW.map(([k, l]) => <Link key={k} className={`chip ${view === k ? "on" : ""}`} href={`/log/${k ? `?v=${k}` : ""}`}>{l}</Link>)}</div>
    {[...days].map(([d, list]) => <section key={d} className="lg"><h2 className="h2">{d}</h2><ol>{list.map((r) => { const [k, id] = (r.target ?? "").split(":"), href = r.action === "lead_del" || r.action === "ad_del" ? null : k === "ad" ? `/ads/${id}/` : k === "car" ? (r.action === "car" ? `/import/cars/${id}/` : `/cars/${id}/`) : k === "seller" && r.action !== "user_del" ? `/people/${id}/` : k === "lead" ? `/leads/${id}/` : null, more = r.about ?? text(r.action, r.detail ?? {}); return <li key={r.id} className={["login_denied", "code_fail"].includes(r.action) ? "bad" : ""}>
      <time>{hm(r.at)}</time><Glyph name={icon(r.action)} s="sm" /><span><b>{ACT[r.action] ?? r.action}</b>{href && <> <Link className="u" href={href}>№ {id}</Link></>}{more && <small>{more}</small>}</span><em>{r.by ? r.by : ["lead_new", "ad_new", "ad_del"].includes(r.action) ? "сайт" : ""}</em></li>; })}</ol></section>)}
    {!rows.length && <div className="a-nil"><Glyph name="clock" s="xl" /><p className="title">Записей нет</p></div>}
    {rows.length === 100 && <Link className="btn ghost sm" href={`/log/?${view ? `v=${view}&` : ""}before=${rows[99].id}`} style={{ justifySelf: "start" }}>Раньше</Link>}</>;
}
