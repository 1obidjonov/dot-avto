import { postOk, round } from "../../../lib/contact";
import { allow, cors, ipOf, siteOk } from "../../../lib/pub";

export const dynamic = "force-dynamic";
/** Свежая ссылка на круглое видео поста: ?p=канал/пост. Само видео браузер берёт у Telegram напрямую. */
export async function GET(req: Request) {
  const no = (status: number, error: string) => Response.json({ error }, { status, headers: cors(req, { "cache-control": "no-store" }) });
  if (!siteOk(req)) return no(403, "origin");
  const p = new URL(req.url).searchParams.get("p") ?? "";
  if (!postOk(p) || p.includes(".")) return no(400, "bad");
  if (!allow(`round:${ipOf(req)}`, 300, 600_000)) return no(429, "slow");
  const r = await round(p);
  if (r === undefined) return no(502, "telegram");
  return r ? Response.json(r, { headers: cors(req, { "cache-control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=3600" }) }) : no(404, "gone");
}
