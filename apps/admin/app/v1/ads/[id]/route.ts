import { act, put } from "../../../../lib/ads";
import { log, sql } from "../../../../lib/db";
import { Fail, OPTIONS, json, mine } from "../../../../lib/user";

export const dynamic = "force-dynamic";
export { OPTIONS };
type P = { id: string };
const num = (p: P) => { const n = Number(p.id); if (!Number.isInteger(n) || n < 1e9 || n >= 2e9) throw new Fail(404, "gone"); return n; };
/** {act: "sold" | "hide" | "show" | "renew"} — действие; иначе — объявление целиком после правки. */
export const PATCH = mine<P>(async (u, req, p) => {
  if (u.blocked) throw new Fail(403, "blocked");
  const id = num(p), b = await json(req);
  if (b.act !== undefined) { const ad = await act(u.id, id, b.act); if (!ad) throw new Fail(409, "state"); return { ad }; }
  const r = await put(u.id, b, id);
  if ("error" in r) throw new Fail(r.error === "gone" ? 404 : 400, r.error, { fields: r.fields });
  return r;
});
export const DELETE = mine<P>(async (u, _req, p) => {
  const id = num(p), r = await sql`delete from ads where id = ${id} and user_id = ${u.id}`;
  if (r.count) await log(null, "ad_del", `ad:${id}`);
  return {};
});
