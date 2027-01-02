import { timingSafeEqual } from "node:crypto";
import { type Ask, check } from "../../../lib/check";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const out = (b: object, status = 200) => Response.json(b, { status, headers: { "cache-control": "no-store" } });
const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);
/** Бот dot присылает сюда объявление, которое ему переслали. Ключ общий с уведомлениями (AVTO_KEY). Ответ: { text, rows } или { none: true }. */
export async function POST(req: Request) {
  const key = Buffer.from(process.env.AVTO_KEY ?? ""), got = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer /, ""));
  if (key.length < 32 || key.length !== got.length || !timingSafeEqual(key, got)) return out({ error: "auth" }, 401);
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!b || typeof b.who !== "string" || !b.who) return out({ error: "bad" }, 400);
  const ask: Ask = { who: b.who.slice(0, 64), lang: b.lang === "uz" ? "uz" : "ru", text: str(b.text, 6000), post: str(b.post, 50), video: b.video === true,
    photos: Array.isArray(b.photos) ? b.photos.filter((x): x is string => typeof x === "string" && x.length < 4_200_000).slice(0, 4) : undefined };
  const r = await check(ask);
  return out(r ?? { none: true });
}
