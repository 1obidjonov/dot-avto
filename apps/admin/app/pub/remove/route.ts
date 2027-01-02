import { sql } from "../../../lib/db";
import { allow, cors, ipOf, siteOk } from "../../../lib/pub";

export const dynamic = "force-dynamic";
const say = (req: Request, body: object, status = 200) => Response.json(body, { status, headers: cors(req, { "cache-control": "no-store" }) });
const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
export const OPTIONS = (req: Request) => new Response(null, { status: 204, headers: cors(req) });
/** Просьба убрать объявление: форма /remove/ на сайте. Решает команда в разделе «Просьбы убрать». */
export async function POST(req: Request) {
  if (!siteOk(req)) return say(req, { error: "origin" }, 403);
  const b = await req.json().catch(() => ({})) as Record<string, unknown>, who = str(b.who, 10), note = str(b.note, 1000), contact = str(b.contact, 120);
  const id = b.id == null ? null : Number(b.id);
  if (b.site || (id !== null && (!Number.isSafeInteger(id) || id <= 0)) || !["seller", "photo", "channel", "other"].includes(who) || (id === null && !note)) return say(req, { error: "bad" }, 400);
  if (!allow(`remove:${ipOf(req)}`, 10, 3_600_000)) return say(req, { error: "slow" }, 429);
  await sql`insert into removals (car_id, who, note, contact) values (${id}, ${who}, ${note}, ${contact})`;
  return say(req, { ok: true });
}
