import { need } from "../../lib/auth";
import { sql } from "../../lib/db";
import { load } from "../../lib/settings";
import { siteUrl } from "../../lib/pub";
import { Shell } from "../shell";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // «Обновить машины» работает в фоне после ответа
export default async function Panel({ children }: { children: React.ReactNode }) {
  const me = await need();
  const [[{ n }], { s }] = await Promise.all([sql`select count(*)::int as n from leads where status = 'new'`, load()]);
  return <Shell me={{ email: me.email, role: me.role }} fresh={n} open={s.open} site={siteUrl("/import/", s.open)}>{children}</Shell>;
}
