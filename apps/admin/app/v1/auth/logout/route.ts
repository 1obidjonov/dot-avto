import { OPTIONS, leave, mine } from "../../../../lib/user";

export const dynamic = "force-dynamic";
export { OPTIONS };
export const POST = mine(async (u) => { await leave(u); return {}; });
