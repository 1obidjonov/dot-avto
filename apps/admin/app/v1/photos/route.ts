import { addPhoto } from "../../../lib/ads";
import { Fail, OPTIONS, mine } from "../../../lib/user";

export const dynamic = "force-dynamic";
export { OPTIONS };
/** Одно фото: big — до 1600 точек, small — для карточки. Сжимает и чистит от геометок сам сайт (apps/web/lib/shots.ts). */
export const POST = mine(async (u, req) => {
  if (u.blocked) throw new Fail(403, "blocked");
  const f = await req.formData().catch(() => null), big = f?.get("big"), small = f?.get("small");
  if (!(big instanceof Blob) || !(small instanceof Blob)) throw new Fail(400, "bad");
  const r = await addPhoto(u.id, new Uint8Array(await big.arrayBuffer()), new Uint8Array(await small.arrayBuffer()));
  if ("error" in r) throw new Fail(r.error === "full" ? 507 : 400, r.error);
  return r;
});
