import { rows, toPublic, visible } from "../../../lib/ads";
import { sql } from "../../../lib/db";
import { cors } from "../../../lib/pub";

export const dynamic = "force-dynamic";
/** Объявления, поданные у нас: сайт подмешивает их в общую ленту. */
export async function GET(req: Request) {
  const items = (await rows(sql`${visible} order by a.bumped_at desc limit 2000`)).map((r) => toPublic(r));
  return Response.json(items, { headers: cors(req, { "cache-control": "public, max-age=20, s-maxage=20, stale-while-revalidate=86400" }) });
}
