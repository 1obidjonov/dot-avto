import { photos, postOk } from "../../../lib/contact";
import { allow, cors, siteOk } from "../../../lib/pub";

export const dynamic = "force-dynamic";
/** Свежие ссылки на фото одного поста: ?p=канал/пост. Сайт спрашивает, только когда ссылка в его данных уже умерла. */
export async function GET(req: Request) {
  const no = (status: number, error: string) => Response.json({ error }, { status, headers: cors(req, { "cache-control": "no-store" }) });
  if (!siteOk(req)) return no(403, "origin");
  const p = new URL(req.url).searchParams.get("p") ?? "";
  if (!postOk(p) || p.includes(".")) return no(400, "bad");
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",").pop()!.trim() || "?";
  if (!allow(`photos:${ip}`, 900, 600_000)) return no(429, "slow");
  const a = await photos(p);
  return a ? Response.json(a, { headers: cors(req, { "cache-control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=3600" }) }) : no(502, "telegram");
}
