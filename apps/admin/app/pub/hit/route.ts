import { add, tidy } from "../../../lib/hits";
import { allow, cors, ipOf, siteOk } from "../../../lib/pub";

export const dynamic = "force-dynamic";
/** Посещения с сайта: [["day"], ["car", 123]]. Считаем «плюс один», кто пришёл — не записываем. */
export async function POST(req: Request) {
  const end = (status: number) => new Response(null, { status, headers: cors(req, { "cache-control": "no-store" }) });
  if (!siteOk(req)) return end(403);
  if (!allow(`hit:${ipOf(req)}`, 120, 600_000)) return end(429);
  const t = await req.text();
  const xs = t.length < 8000 ? tidy(t) : [];
  if (xs.length) await add(xs);
  return end(204);
}
