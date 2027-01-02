import { need } from "../../lib/auth";
import { sql } from "../../lib/db";
import { load } from "../../lib/settings";
import { siteUrl } from "../../lib/pub";
import { asked, waiting } from "../../lib/sold";
import { type Counts, Shell } from "../shell";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // «Обновить машины» работает в фоне после ответа
export default async function Panel({ children }: { children: React.ReactNode }) {
  const me = await need(), local = me.areas.includes("local"), china = me.areas.includes("import");
  const [[x], { s }, sold, asks] = await Promise.all([sql`select (select count(*)::int from leads where status = 'new') as leads, (select count(*)::int from ads where status = 'review') as ads`, load(), waiting().catch(() => 0), asked().catch(() => 0)]);
  const counts: Counts = { ads: local ? x.ads : 0, sold: local ? sold : 0, asks: local ? asks : 0, leads: china ? x.leads : 0 };
  return <Shell me={{ email: me.email, role: me.role, areas: me.areas, name: me.name, photo: me.photo }} counts={counts} open={s.open} site={siteUrl(local ? "/" : "/import/", local || s.open)}>{children}</Shell>;
}
