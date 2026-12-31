// Второй шаг — отдельным адресом, а не серверным действием: действие вместе с кукой перерисовало бы страницу и увело с резервных кодов.
import { current, secondStep } from "../../../lib/auth";

export async function POST(req: Request) {
  const from = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!from || new URL(from).host !== host) return Response.json({ error: "code" }, { status: 403 });
  const me = await current(), b = await req.json().catch(() => ({}));
  if (!me || me.open) return Response.json({ error: "code" }, { status: 401 });
  return Response.json(await secondStep(me, String(b?.code ?? "").slice(0, 20)));
}
