import { bot } from "../../../lib/alerts";
import { sql } from "../../../lib/db";
import { Fail, OPTIONS, json, mine } from "../../../lib/user";

export const dynamic = "force-dynamic";
export { OPTIONS };
/** Уведомления в Telegram: подключён ли бот и включены ли. Нет привязки — ссылка, которая её сделает. */
const state = async (id: number) => {
  const [u] = await sql`select dot_id, alerts_at is not null as on from users where id = ${id}`, s = await bot({ do: "state", uid: u.dot_id });
  if (!s) throw new Fail(502, "dot");
  return { on: u.on && s.linked && s.on, linked: s.linked, link: s.link ?? null, want: u.on as boolean };
};
export const GET = mine((u) => state(u.id), 30);
/** { on, lang } — включить или выключить. Включаем с этой минуты: старые машины не присылаем. */
export const POST = mine(async (u, req) => {
  const b = await json(req), lang = b.lang === "uz" ? "uz" : "ru";
  const [x] = b.on ? await sql`update users set alerts_at = coalesce(alerts_at, now()), lang = ${lang} where id = ${u.id} returning dot_id` : await sql`update users set alerts_at = null, lang = ${lang} where id = ${u.id} returning dot_id`;
  if (b.on) await bot({ do: "on", uid: x.dot_id });
  return state(u.id);
}, 20);
