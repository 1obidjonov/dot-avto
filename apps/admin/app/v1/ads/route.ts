import { after } from "next/server";
import { put, rows, toMine } from "../../../lib/ads";
import { log, sql } from "../../../lib/db";
import { notify } from "../../../lib/notify";
import { load } from "../../../lib/settings";
import { Fail, OPTIONS, json, mine } from "../../../lib/user";

export const dynamic = "force-dynamic";
export { OPTIONS };
/** Мои объявления, новые первыми. */
export const GET = mine(async (u) => ({ ads: (await rows(sql`a.user_id = ${u.id} order by a.created_at desc limit 200`)).map(toMine), blocked: u.blocked }));
/** Подать объявление: сначала его смотрит команда. */
export const POST = mine(async (u, req) => {
  if (u.blocked) throw new Fail(403, "blocked");
  const r = await put(u.id, await json(req));
  if ("error" in r) throw new Fail(400, r.error, { fields: r.fields });
  const { ad } = r;
  after(async () => { await log(null, "ad_new", `ad:${ad.id}`); await notify((await load()).s.chat, `Новое объявление на проверку\n${ad.mk} ${ad.md} ${ad.y}`, `/ads/${ad.id}/`); });
  return r;
}, 10);
