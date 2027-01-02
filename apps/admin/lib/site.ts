// Настройки всей площадки: какие источники выключены и что делать с давними объявлениями. Хранятся в app_settings, меняет владелец.
import { sql } from "./db.ts";

export type Site = { /** выключенные источники: канал или сайт */ off: string[]; /** объявления площадок старше трёх месяцев: последними или совсем скрыть */ old: "last" | "hide" };
export const OLD: Record<Site["old"], string> = { last: "Показывать последними", hide: "Скрыть" };
export const SITE0: Site = { off: [], old: "last" };
export async function loadSite(): Promise<Site> { const [r] = await sql`select value from app_settings where key = 'site'`; return { ...SITE0, ...r?.value }; }
export const saveSite = (v: Site) => sql`insert into app_settings (key, value) values ('site', ${sql.json(v)}) on conflict (key) do update set value = excluded.value, updated_at = now()`;
