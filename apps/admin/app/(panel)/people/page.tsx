import { need } from "../../../lib/auth";
import { sql } from "../../../lib/db";
import { n, pl } from "../../../lib/labels";
import { Live } from "../../ui";
import { People } from "./list";

/** Люди с аккаунтом на сайте. Что у них в избранном, не показываем: только счёт и общий спрос. */
export default async function Page() {
  await need("owner");
  const [rows, [sum], favs, finds] = await Promise.all([
    sql`select u.id::int, u.name, u.nick, u.email, u.photo, u.blocked, u.alerts_at is not null as alerts, u.created_at, u.last_seen_at, (select count(*)::int from ads a where a.user_id = u.id) as ads,
      (select count(*)::int from user_items i where i.user_id = u.id and i.kind = 'fav' and i.value is not null) as fav, (select count(*)::int from user_items i where i.user_id = u.id and i.kind = 'search' and i.value is not null) as find from users u order by u.last_seen_at desc limit 1000`,
    sql`select count(*)::int as n, count(*) filter (where created_at > now() - interval '7 days')::int as week, count(*) filter (where last_seen_at > now() - interval '7 days')::int as live, count(*) filter (where alerts_at is not null)::int as alerts from users`,
    sql<{ k: string; n: number }[]>`select value->>'name' as k, count(distinct user_id)::int as n from user_items where kind = 'fav' and value->>'name' is not null group by 1 order by 2 desc, 1 limit 8`,
    sql<{ k: string; n: number }[]>`select value->>'name' as k, count(distinct user_id)::int as n from user_items where kind = 'search' and value->>'name' is not null group by 1 order by 2 desc, 1 limit 8`]);
  const box = (t: string, xs: { k: string; n: number }[]) => xs.length > 0 && <section className="a-box"><h2 className="h2">{t}</h2><dl className="a-kv">{xs.map((x) => <div key={x.k}><dt>{x.k}</dt><dd>{n(x.n)} <small>{pl(x.n, "человек", "человека", "человек")}</small></dd></div>)}</dl></section>;
  return <><Live />
    <header className="a-hero"><h1 className="display">{n(sum.n)} {pl(sum.n, "человек", "человека", "человек")} с аккаунтом</h1></header>
    <dl className="a-kv two"><div><dt>Заходили за неделю</dt><dd>{n(sum.live)}</dd></div><div><dt>Новых за неделю</dt><dd>{n(sum.week)}</dd></div><div><dt>Включили уведомления</dt><dd>{n(sum.alerts)}</dd></div><div><dt>Подали объявление</dt><dd>{n(rows.filter((u) => u.ads).length)}</dd></div></dl>
    <People list={rows.map((u) => ({ id: u.id, name: u.name, nick: u.nick, email: u.email, photo: u.photo, blocked: u.blocked, alerts: u.alerts, seen: +u.last_seen_at, made: +u.created_at, ads: u.ads, fav: u.fav, find: u.find }))} />
    {(favs.length > 0 || finds.length > 0) && <div className="a-checks">{box("Что сохраняют", favs)}{box("За чем следят", finds)}</div>}</>;
}
