import { sql } from "../../../../../lib/db";
import { canView, cors, viewKey } from "../../../../../lib/pub";
import { load } from "../../../../../lib/settings";

export const dynamic = "force-dynamic";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id), view = canView(viewKey(req));
  const [c] = (view || (await load()).s.open) && Number.isInteger(id) && id > 0 && id < 2e9 ? await sql`select photos from import_cars where id = ${id} and not hidden and gone_at is null` : [];
  return Response.json(c?.photos ?? [], { headers: cors(req, { "cache-control": view ? "private, no-store" : "public, max-age=600" }) });
}
