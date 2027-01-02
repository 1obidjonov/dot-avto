import { banOf } from "@/lib/import/types.ts";
import { need } from "../../../../lib/auth";
import { cars } from "../../../../lib/catalog";
import { load } from "../../../../lib/settings";
import { Form } from "./form";

export default async function Settings() {
  await need("owner");
  const [{ s, fx, rates }, all] = await Promise.all([load(), cars({ live: true })]), { open: _, chat: _c, ...v } = s;
  const now = new Date(), byAge = Array.from({ length: 16 }, (_, a) => (a ? all.filter((c) => banOf(c, { ...rates, maxAge: a }, now) === "age").length : 0));
  return <Form key={JSON.stringify(v)} s={v} fx={fx && { usdUzs: fx.usdUzs, usdCny: fx.usdCny }} byAge={byAge} other={{ euro: all.filter((c) => c.ban === "euro").length, cargo: all.filter((c) => c.ban === "cargo").length }} />;
}
