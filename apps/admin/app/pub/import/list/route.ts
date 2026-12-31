import { publicList } from "../../../../lib/catalog";
import { cors } from "../../../../lib/pub";

export const dynamic = "force-dynamic";
let hot: { at: number; body: string | null } | null = null;
let busy: Promise<string | null> | null = null;
export async function GET(req: Request) {
  if (!hot || Date.now() - hot.at > 30_000) {
    busy ??= publicList().then((d) => (d ? JSON.stringify(d) : null)).finally(() => { busy = null; });
    hot = { at: Date.now(), body: await busy };
  }
  const h = cors(req, { "content-type": "application/json", "cache-control": "public, max-age=30" });
  return hot.body ? new Response(hot.body, { headers: h }) : new Response('{"error":"closed"}', { status: 404, headers: h });
}
