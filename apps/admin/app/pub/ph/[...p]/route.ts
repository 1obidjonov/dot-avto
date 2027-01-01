import { photo } from "../../../../lib/ads";

export const dynamic = "force-dynamic";
/** Фото объявления: /pub/ph/<id>/ — крупное, /pub/ph/<id>/s/ — для карточки. Сутки живёт в кэше, базу почти не трогает. */
export async function GET(_req: Request, { params }: { params: Promise<{ p: string[] }> }) {
  const [id, s, more] = (await params).p;
  const x = /^[\w-]{22}$/.test(id) && !more && (!s || s === "s") ? await photo(id, s === "s") : null;
  return x ? new Response(new Uint8Array(x.b), { headers: { "content-type": x.type, "cache-control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400" } }) : new Response(null, { status: 404 });
}
