import { sql } from "../../../lib/db";
import { Fail, OPTIONS, card, fresh, leave, mine } from "../../../lib/user";

export const dynamic = "force-dynamic";
export { OPTIONS };
/** Кто вошёл. Спрашивает dot ID сразу: человек вернулся оттуда и ждёт новое имя или фото. */
export const GET = mine(async (u) => { const x = await fresh(u); if (!x) throw new Fail(401, "auth"); return { user: card(x) }; }, 20);
/** Удалить аккаунт dot.avto: личное, объявления, фото и все сеансы. Аккаунт dot остаётся. */
export const DELETE = mine(async (u) => { await leave(u); await sql`delete from users where id = ${u.id}`; return {}; });
