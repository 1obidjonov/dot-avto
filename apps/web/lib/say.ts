// Строки на языке человека вне страницы: в сообщениях и на картинках. Словарь общий с сайтом.
import { UZ, UZ_RULES } from "./uz";
export type Lang = "ru" | "uz";
export function say(lang: Lang, s: string, p?: Record<string, string | number>) {
  let r = s;
  if (lang === "uz") { const hit = UZ[s]; if (hit != null) r = hit; else for (const [re, to] of UZ_RULES) if (re.test(s)) { r = s.replace(re, to); break; } }
  return p ? r.replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? "")) : r;
}
export const num = (n: number) => new Intl.NumberFormat("ru-RU").format(Math.round(n)).replace(/\s/g, "\u00a0");
const plural = (n: number, one: string, few: string, many: string) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
export const many = (lang: Lang, n: number, one: string, few: string, lots: string) => say(lang, lang === "uz" ? one : plural(n, one, few, lots));
