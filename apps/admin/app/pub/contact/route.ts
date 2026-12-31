import { contact, postOk } from "../../../lib/contact";
import { allow, cors, siteOk } from "../../../lib/pub";

export const dynamic = "force-dynamic";
/** Контакты продавца для страницы машины: ?p=канал/пост,канал/пост (до трёх постов одной машины, свежие первыми). */
export async function GET(req: Request) {
  const no = (status: number, error: string) => Response.json({ error }, { status, headers: cors(req, { "cache-control": "no-store" }) });
  if (!siteOk(req)) return no(403, "origin");
  const posts = (new URL(req.url).searchParams.get("p") ?? "").split(",");
  if (posts.length > 3 || !posts.every(postOk)) return no(400, "bad");
  // от выкачивания базы номеров: человек столько машин за десять минут не откроет
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",").pop()!.trim() || "?";
  if (!allow(`contact:${ip}`, 60, 600_000)) return no(429, "slow");
  const c = await contact(posts);
  return c ? Response.json(c, { headers: cors(req, { "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" }) }) : no(502, "telegram");
}
