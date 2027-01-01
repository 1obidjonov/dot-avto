import { sync } from "../../../lib/mine";
import { Fail, OPTIONS, card, json, mine } from "../../../lib/user";

export const dynamic = "force-dynamic";
export { OPTIONS };
export const POST = mine(async (u, req) => {
  const b = await json(req), r = await sync(u.id, b.cursor ?? null, b.ops ?? []);
  if (typeof r === "string") throw new Fail(400, r);
  return { ...r, user: card(u) };
});
