import { contact, postOk } from "../../../lib/contact";
import { sql } from "../../../lib/db";
import { allow, cors, ipOf, siteOk } from "../../../lib/pub";

export const dynamic = "force-dynamic";
/** Контакты продавца для страницы машины: ?p=канал/пост,канал/пост (до трёх постов одной машины, свежие первыми) или ?ad=<номер> — объявление, поданное у нас. */
export async function GET(req: Request) {
  const no = (status: number, error: string) => Response.json({ error }, { status, headers: cors(req, { "cache-control": "no-store" }) });
  if (!siteOk(req)) return no(403, "origin");
  const ad = new URL(req.url).searchParams.get("ad");
  if (ad) {
    if (!/^1\d{9}$/.test(ad)) return no(400, "bad");
    if (!allow(`contact:${ipOf(req)}`, 60, 600_000)) return no(429, "slow");
    const [r] = await sql`select a.status, a.name, a.phone, a.tg, a.expires_at > now() and not u.blocked as live from ads a join users u on u.id = a.user_id where a.id = ${Number(ad)}`;
    const c = r?.status === "sold" ? { state: "sold", phones: [] } : r?.status === "live" && r.live ? { state: "ok", phones: [{ n: r.phone, note: r.name }], tg: r.tg ?? undefined } : { state: "gone", phones: [] };
    return Response.json(c, { headers: cors(req, { "cache-control": "public, max-age=30, s-maxage=30" }) });
  }
  const posts = (new URL(req.url).searchParams.get("p") ?? "").split(",");
  if (posts.length > 3 || !posts.every(postOk)) return no(400, "bad");
  // от выкачивания базы номеров: человек столько машин за десять минут не откроет
  const ip = ipOf(req);
  if (!allow(`contact:${ip}`, 60, 600_000)) return no(429, "slow");
  const c = await contact(posts);
  return c ? Response.json(c, { headers: cors(req, { "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" }) }) : no(502, "telegram");
}
