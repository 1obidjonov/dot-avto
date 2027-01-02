// Настройки всей площадки: какие источники выключены и что делать с забытыми объявлениями. Хранятся в app_settings, меняет владелец.
import { sql } from "./db.ts";

export type Site = { /** выключенные источники: канал или сайт */ off: string[]; /** забытые объявления площадок (висят в разы дольше, чем модель обычно продаётся): последними или убрать */ old: "last" | "hide" };
export const OLD: Record<Site["old"], string> = { last: "Показывать последними", hide: "Убирать" };
export const SITE0: Site = { off: [], old: "hide" };
export async function loadSite(): Promise<Site> { const [r] = await sql`select value from app_settings where key = 'site'`; return { ...SITE0, ...r?.value }; }
export const saveSite = (v: Site) => sql`insert into app_settings (key, value) values ('site', ${sql.json(v)}) on conflict (key) do update set value = excluded.value, updated_at = now()`;
