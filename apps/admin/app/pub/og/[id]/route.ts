import { feed } from "../../../../lib/feed";
import { carImage } from "../../../../lib/og";

export const dynamic = "force-dynamic";
/** Картинка к ссылке: /pub/og/<id>/?l=uz. Сайт отдаёт её со своего адреса (apps/web/vercel.json). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id), f = await feed(), c = Number.isSafeInteger(id) ? f.byId.get(id) : null;
  return c ? carImage(c, f, new URL(req.url).searchParams.get("l") === "uz" ? "uz" : "ru") : new Response(null, { status: 404 });
}
