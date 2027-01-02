// Таблицы аккаунтов, объявлений и админки. Сборка на Vercel запускает это сама, на своём сервере — руками перед запуском.
import { readFileSync } from "node:fs";
import { sql } from "../lib/db.ts";
import { runSync } from "../lib/sync.ts";

if (!process.env.DATABASE_URL) console.log("DATABASE_URL не задан: таблицы не создаём");
else {
  await sql.begin(async (t) => {
    await t`select pg_advisory_xact_lock(5005)`;
    // таблица или колонка из файла есть — файл уже применён
    for (const [table, file, col = ""] of [["admin_users", "005_admin"], ["users", "004_accounts"], ["ads", "006_ads"], ["admin_users", "007_names", "photo"], ["alerts_sent", "008_alerts"], ["checks", "009_checks"], ["removals", "010_removals"], ["car_edits", "011_control"]]) {
      const [r] = col ? await t`select exists(select 1 from pg_attribute where attrelid = to_regclass(${table}) and attname = ${col} and not attisdropped) as ok` : await t`select to_regclass(${table}) as ok`;
      if (r.ok) continue;
      await t.unsafe(readFileSync(new URL(`../../../db/migrations/${file}.sql`, import.meta.url), "utf8"));
      console.log("таблицы созданы:", file);
    }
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
