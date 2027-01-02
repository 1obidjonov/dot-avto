import { iName } from "@/lib/import/names.ts";
import { need } from "../../../../lib/auth";
import { PHOTO, cars, onSale } from "../../../../lib/catalog";
import { load } from "../../../../lib/settings";
import { Editor } from "./editor";

export default async function Price() {
  await need("owner");
  const [{ rates, markup, ready }, all] = await Promise.all([load(), cars({ live: true })]);
  const items = all.filter(onSale).map((c) => ({ id: c.id, t: `${iName(c)} ${c.y}`, ph: PHOTO + c.photos[0], mk: c.mk, y: c.y, my: c.my, reg: c.reg, f: c.f, cc: c.cc, cost: c.cost, own: c.price_usd, mkt: c.mkt_med && (c.mkt_n ?? 0) >= 8 ? c.mkt_med : null }));
  return <Editor key={JSON.stringify(markup)} items={items} rates={rates} now={markup} ready={ready} />;
}
