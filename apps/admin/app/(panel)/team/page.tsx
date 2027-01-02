import { need } from "../../../lib/auth";
import { sql } from "../../../lib/db";
import { People } from "./people";

export default async function Team() {
  const me = await need("owner");
  const rows = await sql`select u.*, (select count(*)::int from leads l where l.assigned_to = u.id and l.status = 'work') as work, (select count(*)::int from leads l where l.assigned_to = u.id and l.status = 'won') as won from admin_users u order by role desc, blocked, id`;
  return <People me={me.id} list={rows.map((u) => ({ id: u.id, email: u.email, name: u.name, photo: u.photo, role: u.role, blocked: u.blocked, areas: u.areas, app: u.totp_on, seen: u.last_seen_at ? +u.last_seen_at : null, work: u.work, won: u.won }))} />;
}
