import { need } from "../../../../lib/auth";
import { PHOTO, cars } from "../../../../lib/catalog";
import { iName } from "@/lib/import/names.ts";
import { Live } from "../../../ui";
import { List, type Row } from "./list";

export default async function Cars({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await need("import");
  const [sp, all] = await Promise.all([searchParams, cars()]);
  const rows: Row[] = all.map((c) => ({ id: c.id, mk: c.mk, t: iName(c), tr: c.tr ?? "", y: c.y, km: c.km, f: c.f, cost: c.cost, e: c.p - c.cost, p: c.k.total, d: c.diff, ph: c.photos[0] ?? "", seen: +c.first_seen, src: c.src_id,
    hid: c.hidden, pin: c.pinned, own: c.price_usd != null, ban: c.ban, gone: !!c.gone_at }));
  return <><Live /><List rows={rows} photo={PHOTO} start={{ v: sp.v ?? "", s: sp.s ?? "", q: sp.q ?? "", f: sp.f ?? "", mk: sp.mk ?? "" }} /></>;
}
