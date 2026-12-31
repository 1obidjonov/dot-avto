import { after } from "next/server";
import { cars } from "../../../../lib/catalog";
import { log, sql, TEST } from "../../../../lib/db";
import { allow, cors, siteOk } from "../../../../lib/pub";
import { load } from "../../../../lib/settings";

export const dynamic = "force-dynamic";
export const OPTIONS = (req: Request) => new Response(null, { status: 204, headers: cors(req) });

/** О заявке в Telegram: только машина и ссылка. Имя и телефон остаются на сервере в Узбекистане. */
async function notify(id: number, title: string, chat: string) {
  const tok = process.env.TG_BOT_TOKEN;
  if (!tok || !chat) return;
  await fetch(`https://api.telegram.org/bot${tok}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ chat_id: chat, text: `Новая заявка № ${id}\n${title}\n${(process.env.ADMIN_URL ?? "").replace(/\/$/, "")}/leads/${id}/`, link_preview_options: { is_disabled: true } }) }).catch(() => {});
}
export async function POST(req: Request) {
  const no = (status: number, error: string) => Response.json({ error }, { status, headers: cors(req) });
  if (!siteOk(req)) return no(403, "origin");
  // адрес берём последним: его дописывает наш nginx, а начало заголовка может прислать кто угодно
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",").pop()!.trim() || "?";
  if (!allow(`lead:${ip}`, 5, 3600_000) || !allow("lead", 200, 3600_000)) return no(429, "slow");
  const raw = await req.text();
  if (raw.length > 4000) return no(400, "bad");
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); if (!b || typeof b !== "object") throw 0; } catch { return no(400, "bad"); }
  const s = (k: string, n: number) => (typeof b[k] === "string" ? (b[k] as string).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");
  if (s("site", 9)) return Response.json({}, { headers: cors(req) }); // поле-ловушка: заполняют только боты
  const { s: set } = await load();
  if (!set.open) return no(404, "closed");
  const name = s("name", 80), phone = s("phone", 24), digits = phone.replace(/\D/g, ""), contact = ["telegram", "whatsapp"].includes(String(b.contact)) ? String(b.contact) : "call", id = Number(b.car);
  if (name.length < 2 || digits.length < 9 || digits.length > 15 || !/^[+\d\s()-]+$/.test(phone)) return no(400, "bad");
  const car = Number.isInteger(id) && id > 0 && id < 2e9 ? (await cars({ id }))[0] : undefined;
  if (!car) return no(400, "bad");
  const title = `${car.mk} ${car.md} ${car.y}`;
  // вне Узбекистана персональные данные не храним: заявка приходит обезличенной
  const who = TEST ? { name: "Клиент (скрыто)", phone: "+998 ** *** ** **", message: null } : { name, phone, message: s("message", 500) || null };
  const [l] = await sql`insert into leads (car_id, car_title, price_usd, name, phone, contact, message, lang) values (${car.id}, ${title}, ${Math.round(car.k.total)}, ${who.name}, ${who.phone}, ${contact}, ${who.message}, ${b.lang === "uz" ? "uz" : "ru"}) returning id`;
  await log(null, "lead_new", `lead:${l.id}`);
  after(() => notify(l.id, title, set.chat));
  return Response.json({}, { headers: cors(req) });
}
