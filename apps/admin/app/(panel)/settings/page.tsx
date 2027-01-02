import { need } from "../../../lib/auth";
import { ping } from "../../../lib/alerts";
import { feed } from "../../../lib/feed";
import { sql } from "../../../lib/db";
import { load } from "../../../lib/settings";
import { loadSite } from "../../../lib/site";
import { Form, type Life } from "./form";

/** Общее для всей площадки. Условия ввоза и наценка живут в разделе «Из Китая». */
export default async function Settings() {
  await need("owner");
  const [{ s }, site, f, bot, [x]] = await Promise.all([load(), loadSite(), feed(), ping().catch(() => "no answer"), sql`select (select (coalesce(sum(bytes), 0) / 1e6)::int from ad_photos) as mb, (select pg_database_size(current_database()) / 1e6)::int as db`]);
  const of = new Map<string, number>(); for (const c of f.all) if (c.dead) of.set(`${c.mk}|${c.md}`, (of.get(`${c.mk}|${c.md}`) ?? 0) + 1);
  const life = Object.entries(f.life).map(([k, [usual, , far]]): Life => [k.replace("|", " "), usual, far, of.get(k) ?? 0]).sort((a, b) => b[3] - a[3] || a[1] - b[1]);
  return <Form v={{ chat: s.chat, old: site.old }} life={life} bot={bot} mb={x.mb} cap={Number(process.env.PHOTO_CAP_MB) || 300} db={x.db} />;
}
