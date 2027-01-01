// Уведомления: сохранённый поиск нашёл новую машину, машина из избранного подешевела.
// Подбираем здесь, отправляет общий бот: Telegram человека знает только dot ID (там же привязка и выключатель).
import { type Car, carName } from "@/lib/data";
import { EMPTY, type F, type FKey, fromQuery, isImpQ, matcher, sorter } from "@/lib/filters";
import { parseQuery } from "@/lib/search";
import { sql } from "./db";
import { type Feed, SITE, feed } from "./feed";
import { type Brief, type Letter, cheaper, found } from "./letters";
import type { Lang } from "./say";

const BOT = (process.env.DOT_BOT_URL || "https://dot-id.vercel.app").replace(/\/$/, ""), KEY = process.env.AVTO_KEY ?? "";
export const alertsOn = () => KEY.length >= 32;
type State = { linked: boolean; on: boolean; link?: string | null };
export async function bot<T = State>(body: object): Promise<T | null> {
  if (!alertsOn()) return null;
  try {
    const r = await fetch(`${BOT}/api/tg/avto`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (!r.ok && r.status !== 404) console.warn("dot bot", r.status); // 401 — ключи AVTO_KEY в проектах разошлись
    return r.ok ? await r.json() : null;
  } catch (e) { console.warn("dot bot", (e as Error).message); return null; }
}

/** Связь с ботом dot: «ok», если ключ подошёл (человека с таким id нет, это и есть ожидаемый ответ). */
export const ping = async () => {
  if (!alertsOn()) return "no key";
  const r = await fetch(`${BOT}/api/tg/avto`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` }, body: '{"do":"state","uid":"ping"}', signal: AbortSignal.timeout(10_000), cache: "no-store" }).catch(() => null);
  return !r ? "no answer" : r.status === 404 && (await r.json().catch(() => null))?.error === "user" ? "ok" : String(r.status);
};

const DAYS = 3, PER_DAY = 12; // старше трёх дней — уже не новость; больше двенадцати сообщений в день не шлём
const brief = (c: Car, f: Feed, was?: number): Brief => ({ id: c.id, name: carName(c), y: c.y, p: c.p, km: c.km, tr: c.tr, place: c.ct ?? c.rg, diff: f.market(c)?.diff ?? null, was });
/** Фильтры поиска вместе с тем, что человек написал словами. */
export function wants(q: string, f: Feed) {
  const a = fromQuery(q), eff = { ...a } as Record<string, string | boolean>;
  for (const [k, v] of Object.entries(parseQuery(a.q, f.dict).filters)) if (eff[k] === EMPTY[k as FKey]) eff[k] = v as string | boolean;
  return matcher(eff as F, f.market);
}

/** Ночью не пишем: с 22 до 8 по Ташкенту. Найденное уйдёт утром. */
const awake = (d = new Date()) => { const h = (d.getUTCHours() + 5) % 24; return h >= 8 && h < 22; };

export async function runAlerts(opt: { any?: boolean } = {}) {
  if (!alertsOn() || (!opt.any && !awake())) return { skip: true };
  // одновременно работает один запуск, и не чаще раза в две минуты
  const [go] = await sql`insert into app_settings (key, value) values ('alerts', '{}') on conflict (key) do update set updated_at = now() where app_settings.updated_at < now() - interval '2 minutes' returning key`;
  if (!go) return { skip: true };
  const users = await sql<{ id: number; dot_id: string; lang: Lang; alerts_at: Date; today: number }[]>`select u.id, u.dot_id, u.lang, u.alerts_at, (select count(distinct date_trunc('minute', s.at))::int from alerts_sent s where s.user_id = u.id and s.at > now() - interval '1 day') as today
    from users u where u.alerts_at is not null and not u.blocked and exists (select 1 from user_items i where i.user_id = u.id and i.kind in ('fav', 'search') and i.value is not null)`;
  if (!users.length) return { users: 0, sent: 0 };
  const f = await feed(0), edge = Date.now() - DAYS * 864e5;
  const fresh = f.items.filter((c) => c.fd && Date.parse(c.fd) > edge && c.p);
  let sent = 0;
  for (const u of users) {
    if (u.today >= PER_DAY) continue;
    const [items, was] = await Promise.all([
      sql<{ kind: string; value: { q?: string; name?: string; id?: number; p?: number | null; at?: number } }[]>`select kind, value from user_items where user_id = ${u.id} and kind in ('fav', 'search') and value is not null order by t desc`,
      sql<{ car_id: number; price: number | null }[]>`select car_id, price from alerts_sent where user_id = ${u.id}`]);
    const told = new Map(was.map((x) => [Number(x.car_id), x.price])), out: { l: Letter; cars: Car[] }[] = [], took = new Set<number>();
    const down = items.flatMap(({ kind, value: v }) => {
      if (kind !== "fav" || typeof v.id !== "number" || v.id < 0) return [];
      const c = f.byId.get(v.id), before = told.get(v.id) ?? v.p;
      return c?.p && before && c.p <= before - Math.max(50, before * 0.005) ? [{ c, before }] : [];
    });
    if (down.length) { down.forEach((x) => took.add(x.c.id)); out.push({ l: cheaper(u.lang, SITE, down.map((x) => brief(x.c, f, x.before))), cars: down.map((x) => x.c) }); }
    for (const { kind, value: v } of items) {
      if (kind !== "search" || typeof v.q !== "string" || isImpQ(v.q)) continue;
      const since = Math.max(u.alerts_at.getTime(), v.at ?? 0), ok = wants(v.q, f);
      const cars = fresh.filter((c) => Date.parse(c.fd!) > since && !told.has(c.id) && !took.has(c.id) && ok(c)).sort(sorter("deal", f.market));
      if (!cars.length) continue;
      cars.forEach((c) => took.add(c.id));
      out.push({ l: found(u.lang, SITE, v.name || v.q, v.q, cars.map((c) => brief(c, f))), cars });
    }
    for (const { l, cars } of out.slice(0, PER_DAY - u.today)) {
      const r = await bot<{ sent: boolean }>({ do: "send", uid: u.dot_id, ...l });
      if (!r?.sent) break; // бота отключили или dot не ответил: скажем в следующий раз
      sent++;
      await sql`insert into alerts_sent ${sql(cars.map((c) => ({ user_id: u.id, car_id: c.id, price: c.p == null ? null : Math.round(c.p), at: new Date() })))} on conflict (user_id, car_id) do update set price = excluded.price, at = excluded.at`;
    }
  }
  await sql`delete from alerts_sent where at < now() - interval '90 days'`;
  return { users: users.length, sent };
}
