// Язык интерфейса: русский (исходный) и узбекский (латиница).
// Русский текст остаётся в коде как ключ: t("Каталог") -> «Katalog» в узбекском. Нет перевода — показываем русский.
// Язык хранится на устройстве; при смене весь интерфейс перерисовывается (Shell ставит key={lang}).
import * as React from "react"; // целиком: словарь нужен и серверу, где хуков нет
import { UZ, UZ_RULES } from "./uz";

export type Lang = "ru" | "uz";
export const LANG_KEY = "dotavto.lang";
let lang: Lang = "ru";
const subs = new Set<() => void>();

export const getLang = () => lang;
export function setLang(l: Lang, save = true) {
  lang = l;
  if (typeof document !== "undefined") {
    document.documentElement.lang = l === "uz" ? "uz" : "ru";
    document.documentElement.classList.add("l-ok");
  }
  if (save) try { localStorage.setItem(LANG_KEY, l); } catch { /* приватный режим */ }
  subs.forEach((f) => f());
}
/** Язык из памяти устройства — один раз при запуске. */
export function initLang() {
  let l: Lang = "ru";
  try { if (localStorage.getItem(LANG_KEY) === "uz") l = "uz"; } catch { /* нет доступа */ }
  setLang(l, false);
}
export const useLang = () => React.useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => lang, () => "ru" as Lang);

/** Перевод строки. Параметры — {n}, {name}: t("В продаже {n} дней", { n: 5 }). */
export function t(s: string, p?: Record<string, string | number>): string {
  let r = s;
  if (lang === "uz") {
    const hit = UZ[s];
    if (hit != null) r = hit;
    else for (const [re, to] of UZ_RULES) if (re.test(s)) { r = s.replace(re, to); break; }
  }
  return p ? r.replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? "")) : r;
}
/** То же для значений из объявлений (регион, цвет, краска): пустое остаётся пустым. */
export const tv = <T extends string | null | undefined>(s: T): T => (s ? (t(s) as T) : s);

/** Подставляет перевод при каждом чтении: TRANS.automatic -> «автомат» или «avtomat». */
export const translated = (o: Record<string, string>): Record<string, string> =>
  new Proxy(o, { get: (obj, k) => (typeof k === "string" && k in obj ? t(obj[k]) : undefined) });

/** Примеры для строки поиска — на языке интерфейса (парсер понимает оба). */
const EX_RU = ["кобальт 2020 автомат до 12к", "gentra 4 позиция краска чистая", "малибу 2 ташкент", "нексия 3 газ до 8000$", "tracker 2023 кредит", "spark arzon", "byd song plus электро"];
const EX_UZ = ["cobalt 2020 avtomat 12k gaça", "gentra 4 pozitsiya kraska toza", "malibu 2 toşkent", "nexia 3 gaz 8000$ gaça", "tracker 2023 kredit", "spark arzon", "byd song plus elektro"];
export const searchExamples = () => (lang === "uz" ? EX_UZ : EX_RU);
