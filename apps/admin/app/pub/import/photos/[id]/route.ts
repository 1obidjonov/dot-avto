import { sql } from "../../../../../lib/db";
import { cors } from "../../../../../lib/pub";
import { load } from "../../../../../lib/settings";

export const dynamic = "force-dynamic";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const [c] = (await load()).s.open && Number.isInteger(id) && id > 0 && id < 2e9 ? await sql`select photos from import_cars where id = ${id} and not hidden and gone_at is null` : [];
  return Response.json(c?.photos ?? [], { headers: cors(req, { "cache-control": "public, max-age=600" }) });
}
