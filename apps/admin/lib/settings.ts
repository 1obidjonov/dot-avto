// Настройки раздела «Из Китая» и наценка. Хранятся в app_settings, меняет владелец.
import type { Rates } from "../../web/lib/import/types.ts";
import { sql } from "./db.ts";
import type { Markup } from "./markup.ts";

export type ImportSettings = {
  open: boolean; delivery: number; days: [number, number]; brv: number;
  utilFree: number;      // до какой цены электромобили и гибриды освобождены от утилизационного сбора, $; 0 — не освобождены
  erevAsEv: boolean;
  maxAge: number;        // машины с двигателем старше стольких лет на день прибытия не показываем
  usdUzs: number; usdCny: number;  // свой курс; 0 — курс ЦБ
  tg: string; phone: string; chat: string;
};
export type Fx = { usdUzs: number; usdCny: number; at: string };
export const DEFAULTS: ImportSettings = { open: false, delivery: 2100, days: [30, 45], brv: 440_000, utilFree: 0, erevAsEv: false, maxAge: 7, usdUzs: 0, usdCny: 0, tg: "", phone: "", chat: "" };

export async function load() {
  const rows = await sql`select key, value from app_settings`;
  const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const s: ImportSettings = { ...DEFAULTS, ...v.import };
  const fx: Fx | null = v.fx ?? null, markup: Markup | null = v.markup ?? null;
  const usdUzs = s.usdUzs || fx?.usdUzs || 0, usdCny = s.usdCny || fx?.usdCny || 0;
  const rates: Rates = { usdUzs, brvUzs: s.brv, delivery: s.delivery, days: s.days, erevAsEv: s.erevAsEv, utilFree: s.utilFree, maxAge: s.maxAge };
  return { s, fx, markup, rates, usdCny, ready: usdUzs > 0 && usdCny > 0 };
}
export async function save(key: "import" | "markup" | "fx", value: object) {
  await sql`insert into app_settings (key, value) values (${key}, ${sql.json(value as never)}) on conflict (key) do update set value = excluded.value, updated_at = now()`;
}
