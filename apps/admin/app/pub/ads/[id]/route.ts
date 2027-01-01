import { rows, toPublic, visible } from "../../../../lib/ads";
import { sql } from "../../../../lib/db";
import { cors } from "../../../../lib/pub";

export const dynamic = "force-dynamic";
/** Одно объявление целиком: текст и все фото. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id), [r] = Number.isInteger(id) && id >= 1e9 && id < 2e9 ? await rows(sql`a.id = ${id} and ${visible}`) : [];
  const h = cors(req, { "cache-control": "public, max-age=20, s-maxage=20, stale-while-revalidate=300" });
  return r ? Response.json(toPublic(r, true), { headers: h }) : Response.json({ error: "gone" }, { status: 404, headers: h });
}
