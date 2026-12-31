// Сборка на Vercel: создаёт таблицы админки в пустой базе. На сервере в Узбекистане таблицы ставит dotavto.cli migrate.
import { readFileSync } from "node:fs";
import { sql } from "../lib/db.ts";
import { runSync } from "../lib/sync.ts";

if (!process.env.DATABASE_URL) console.log("DATABASE_URL не задан: таблицы не создаём");
else {
  await sql.begin(async (t) => {
    await t`select pg_advisory_xact_lock(5005)`;
    const [r] = await t`select to_regclass('admin_users') as ok`;
    if (r.ok) return console.log("таблицы уже есть");
    await t.unsafe(readFileSync(new URL("../../../db/migrations/005_admin.sql", import.meta.url), "utf8"));
    console.log("таблицы созданы");
  });
  // первая загрузка: каталог и наценка, с которой владелец начинает; дальше всё меняется в админке
  const [{ n }] = await sql`select count(*)::int as n from import_cars where photos <> '{}'`;
  if (!n) {
    await sql`insert into app_settings (key, value) values ('markup', ${sql.json({ default: 15, rules: [] })}) on conflict (key) do nothing`;
    const r = await runSync(console.log).catch((e) => ({ error: (e as Error).message }));
    console.log("первая загрузка машин:", JSON.stringify(r));
  }
}
await sql.end();
