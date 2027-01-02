import { sha } from "../../../lib/crypto.ts";
import { sql } from "../../../lib/db";
import { allow, cors, ipOf, siteOk } from "../../../lib/pub";
import { marks } from "../../../lib/sold";

export const dynamic = "force-dynamic";
const say = (req: Request, body: object, status = 200, cache = "no-store") => Response.json(body, { status, headers: { ...cors(req, { "cache-control": cache }), "access-control-allow-methods": "GET, POST, DELETE" } });
export const OPTIONS = (req: Request) => new Response(null, { status: 204, headers: { ...cors(req), "access-control-allow-methods": "GET, POST, DELETE" } });
/** Решения команды: что убрать, что исправить. Кэш короткий: убранная машина не должна всплывать у вернувшегося человека. */
export async function GET(req: Request) { return say(req, await marks(), 200, "public, max-age=30, s-maxage=30, stale-while-revalidate=60"); }

/** Кто отметил: аккаунт, а без входа — адрес. Храним только хеш с солью: по нему не узнать ни того, ни другого. */
async function who(req: Request) {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, ""), [s] = tok ? await sql`select user_id from user_sessions where token_hash = ${sha(tok)} and expires_at > now()` : [];
  return sha(`sold:${process.env.ADMIN_KEY ?? ""}:${s ? `u${s.user_id}` : ipOf(req)}`);
}
async function change(req: Request, f: (id: number, w: string) => Promise<unknown>) {
  if (!siteOk(req)) return say(req, { error: "origin" }, 403);
  const { id } = await req.json().catch(() => ({})) as { id?: unknown };
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) return say(req, { error: "bad" }, 400);
  if (!allow(`sold:${ipOf(req)}`, 30, 3_600_000)) return say(req, { error: "slow" }, 429);
  await f(id, await who(req));
  return say(req, { ok: true });
}
export const POST = (req: Request) => change(req, (id, w) => sql`insert into car_reports (car_id, who) values (${id}, ${w}) on conflict (car_id, who) do update set at = now()`);
export const DELETE = (req: Request) => change(req, (id, w) => sql`delete from car_reports where car_id = ${id} and who = ${w}`);
