import { carName } from "@/lib/data";
import { SITE, feed } from "../../../../lib/feed";
import { factsOf, verdictOf } from "../../../../lib/og";
import { type Lang, num, say } from "../../../../lib/say";

export const dynamic = "force-dynamic";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Страница машины для Telegram, WhatsApp и соцсетей: из неё они берут картинку и подпись. Людей сайт сразу ведёт на обычную страницу. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id), L: Lang = new URL(req.url).searchParams.get("l") === "uz" ? "uz" : "ru", f = await feed(), c = Number.isSafeInteger(id) ? f.byId.get(id) : null;
  const to = `${SITE}/car/?id=${Number.isSafeInteger(id) ? id : 0}`;
  const title = c ? [[carName(c), c.y].filter(Boolean).join(" "), c.p ? `${num(c.p)} $` : ""].filter(Boolean).join(", ") : say(L, "Машину продали или сняли с продажи");
  const v = c && verdictOf(L, c, f), text = c ? [v ? v.text[0].toUpperCase() + v.text.slice(1) : "", factsOf(L, c).join(", ")].filter(Boolean).join(". ") : "dot.avto";
  const img = c ? `${SITE}/og/${id}.png${L === "uz" ? "?l=uz" : ""}` : `${SITE}/og.png`;
  const meta = [["og:type", "website"], ["og:site_name", "dot.avto"], ["og:title", title], ["og:description", text], ["og:url", `${SITE}/car/${id}`], ["og:image", img], ["og:image:width", "1200"], ["og:image:height", "630"]]
    .map(([k, x]) => `<meta property="${k}" content="${esc(x)}">`).join("");
  return new Response(`<!doctype html><html lang="${L}"><head><meta charset="utf-8"><title>${esc(title)}</title><meta name="description" content="${esc(text)}"><meta name="robots" content="noindex"><meta name="twitter:card" content="summary_large_image">${meta}</head><body><a href="${to}">${esc(title)}</a><script>location.replace(${JSON.stringify(to)})</script></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600, s-maxage=3600" } });
}
