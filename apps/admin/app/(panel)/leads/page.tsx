import { need } from "../../../lib/auth";
import { PHOTO } from "../../../lib/catalog";
import { sql } from "../../../lib/db";
import { load } from "../../../lib/settings";
import { siteUrl } from "../../../lib/pub";
import { Live } from "../../ui";
import { Board, type L } from "./board";

export default async function Leads() {
  await need("import");
  const [rows, { s }] = await Promise.all([
    sql`select l.id, l.name, l.car_id, l.car_title, l.price_usd, l.contact, l.message, l.status, l.created_at, l.updated_at, l.note is not null as noted, u.email, u.name as by, u.photo, i.photos[1] as ph from leads l left join admin_users u on u.id = l.assigned_to left join import_cars i on i.id = l.car_id
      where l.status in ('new', 'work') or l.updated_at > now() - interval '90 days' order by l.created_at desc limit 500`, load()]);
  const items: L[] = rows.map((l) => ({ id: l.id, name: l.name, car: l.car_title, price: l.price_usd, contact: l.contact, msg: l.message, status: l.status, at: +l.created_at, up: +l.updated_at, who: l.email && { email: l.email, name: l.by, photo: l.photo }, noted: l.noted, ph: l.ph ? PHOTO + l.ph : null }));
  return <><Live /><Board items={items} site={siteUrl("/import/", s.open)} /></>;
}
