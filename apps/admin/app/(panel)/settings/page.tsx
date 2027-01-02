import { need } from "../../../lib/auth";
import { ping } from "../../../lib/alerts";
import { feed } from "../../../lib/feed";
import { sql } from "../../../lib/db";
import { load } from "../../../lib/settings";
import { loadSite } from "../../../lib/site";
import { Form } from "./form";

/** Общее для всей площадки. Условия ввоза и наценка живут в разделе «Из Китая». */
export default async function Settings() {
  await need("owner");
  const [{ s }, site, f, bot, [x]] = await Promise.all([load(), loadSite(), feed(), ping().catch(() => "no answer"), sql`select (select (coalesce(sum(bytes), 0) / 1e6)::int from ad_photos) as mb, (select pg_database_size(current_database()) / 1e6)::int as db`]);
  return <Form v={{ chat: s.chat, old: site.old }} n={f.all.filter((c) => c.old).length} bot={bot} mb={x.mb} cap={Number(process.env.PHOTO_CAP_MB) || 300} db={x.db} />;
}
