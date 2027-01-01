import { OPTIONS, enter, json, open } from "../../../../lib/user";

export const dynamic = "force-dynamic";
export { OPTIONS };
/** Код от dot ID и verifier -> сеанс сайта. */
export const POST = open(async (req) => { const b = await json(req); return enter(b.code, b.verifier); });
