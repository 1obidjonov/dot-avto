import { sql } from "../../../lib/db";
import { OPTIONS, leave, mine } from "../../../lib/user";

export const dynamic = "force-dynamic";
export { OPTIONS };
/** Удалить аккаунт dot.avto: личное, объявления, фото и все сеансы. Аккаунт dot остаётся. */
export const DELETE = mine(async (u) => { await leave(u); await sql`delete from users where id = ${u.id}`; return {}; });
