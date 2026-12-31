// Сборка на Vercel: создаёт таблицы админки в пустой базе. На сервере в Узбекистане таблицы ставит dotavto.cli migrate.
import { readFileSync } from "node:fs";
import { sql } from "../lib/db.ts";

if (!process.env.DATABASE_URL) console.log("DATABASE_URL не задан: таблицы не создаём");
else {
  await sql.begin(async (t) => {
    await t`select pg_advisory_xact_lock(5005)`;
    const [r] = await t`select to_regclass('admin_users') as ok`;
    if (r.ok) return console.log("таблицы уже есть");
    await t.unsafe(readFileSync(new URL("../../../db/migrations/005_admin.sql", import.meta.url), "utf8"));
    console.log("таблицы созданы");
  });
}
await sql.end();
