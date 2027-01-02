import { need } from "../../lib/auth";
import { sql } from "../../lib/db";
import { load } from "../../lib/settings";
import { siteUrl } from "../../lib/pub";
import { asked, waiting } from "../../lib/sold";
import { Shell } from "../shell";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // «Обновить машины» работает в фоне после ответа
export default async function Panel({ children }: { children: React.ReactNode }) {
  const me = await need();
  const [[{ n, ads }], { s }, sold, asks] = await Promise.all([sql`select (select count(*)::int from leads where status = 'new') as n, (select count(*)::int from ads where status = 'review') as ads`, load(), waiting().catch(() => 0), asked().catch(() => 0)]);
  return <Shell me={{ email: me.email, role: me.role, name: me.name, photo: me.photo }} fresh={n} ads={ads} sold={sold} asks={asks} open={s.open} site={siteUrl("/import/", s.open)}>{children}</Shell>;
}
