import { need } from "../../../lib/auth";
import { cars } from "../../../lib/catalog";
import { load } from "../../../lib/settings";
import { Editor } from "./editor";

export default async function Price() {
  await need("owner");
  const [{ rates, markup }, all] = await Promise.all([load(), cars({ live: true })]);
  const items = all.filter((c) => !c.old).map((c) => ({ mk: c.mk, md: c.md, y: c.y, my: c.my, reg: c.reg, f: c.f, cc: c.cc, cost: c.cost, own: c.price_usd, mkt: c.mkt_med ?? null }));
  return <><div className="a-head"><h1>Наценка</h1></div><Editor items={items} rates={rates} now={markup} /></>;
}
