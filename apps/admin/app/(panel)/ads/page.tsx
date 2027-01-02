import Link from "next/link";
import { Glyph } from "@/app/dots";
import { need } from "../../../lib/auth";
import { sql } from "../../../lib/db";
import { AD, n, pl, since, waits } from "../../../lib/labels";
import { Live, Wait } from "../../ui";

// Объявления, которые люди подают на сайте. Сначала те, что ждут проверки: самые давние первыми.
const VIEW: [string, string, string[]][] = [["", "На проверке", ["review"]], ["live", "На сайте", ["live"]], ["rejected", "Отклонённые", ["rejected"]], ["off", "Скрытые и проданные", ["hidden", "sold"]]];
export default async function Ads({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await need("local");
  const v = (await searchParams).v ?? "", [view, , sts] = VIEW.find(([k]) => k === v) ?? VIEW[0];
  const [rows, counts, [{ mb }]] = await Promise.all([
    sql`select a.id, a.mk, a.md, a.y, a.km, a.price, a.cur, a.name, a.rg, a.status, a.updated_at, a.expires_at < now() as old, u.blocked, (select p.id from ad_photos p where p.ad_id = a.id order by p.pos limit 1) as ph from ads a join users u on u.id = a.user_id
      where a.status in ${sql(sts)} order by ${view ? sql`a.updated_at desc` : sql`a.updated_at`} limit 300`,
    sql`select status, count(*)::int as n from ads group by status`, sql`select (coalesce(sum(bytes), 0) / 1e6)::int as mb from ad_photos`]);
  const of = (xs: string[]) => counts.filter((c) => xs.includes(c.status)).reduce((a, c) => a + c.n, 0), wait = of(["review"]), cap = Number(process.env.PHOTO_CAP_MB) || 300;
  return <><Live />
    <header className="a-hero"><h1 className="display">{wait ? `${n(wait)} ${pl(wait, "объявление ждёт", "объявления ждут", "объявлений ждут")} проверки` : "Объявления"}</h1>{wait > 0 && view !== "" && <Link className="btn" href="/ads/">Проверить</Link>}</header>
    {mb > cap * 0.8 && <p className="a-warn">Фото занимают {n(mb)} из {n(cap)} МБ. Когда место кончится, новые объявления подать не получится: пора переносить базу на сервер.</p>}
    <div className="chips scroll a-tabs">{VIEW.map(([k, l, s]) => <Link key={k} className={`chip ${view === k ? "on" : ""}`} href={`/ads/${k ? `?v=${k}` : ""}`}>{l}<span className="c">{n(of(s))}</span></Link>)}</div>
    {rows.length ? <section className="a-queue">{rows.map((a) => <Link key={a.id} href={`/ads/${a.id}/`}><Wait />
      <span className="ph">{a.ph ? <img src={`/pub/ph/${a.ph}/s/`} alt="" className="ok" loading="lazy" /> : <Glyph name="camera" s="md" />}</span>
      <span className="w"><b>{a.mk} {a.md} {a.y}</b><small>{n(a.km)} км, {a.name}, {a.rg}</small></span>
      <span className="m tnum">{n(a.price)} {a.cur === "usd" ? "$" : "сум"}</span>
      <span className={`s ${a.status === "review" ? "new" : ""}`}>{a.blocked ? "продавец заблокирован" : a.status === "review" ? waits(a.updated_at) : a.status === "live" && a.old ? "срок вышел" : AD[a.status]}</span></Link>)}</section>
      : <div className="a-nil"><Glyph name={view ? "doc" : "check"} s="xl" /><p className="title">{view ? "Здесь пока пусто" : "Всё проверено"}</p></div>}</>;
}
