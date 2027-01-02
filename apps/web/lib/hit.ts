// Счёт посещений без слежки: на устройстве помним только, что сегодня уже посчитали, на сервер уходит «плюс один».
// Ни номера устройства, ни аккаунта, ни адреса страницы с фильтрами там нет (lib/legal.ts, «Посещения»).
import { API } from "./account";

type Hit = [k: string, id?: number];
const KEY = "dotavto.day", q: Hit[] = [];
let timer: ReturnType<typeof setTimeout> | undefined, armed = false;

/** Одно и то же за день считаем один раз: выходит число устройств, а не нажатий. */
function first(k: string): boolean {
  try {
    const d = new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10), was = JSON.parse(localStorage.getItem(KEY) ?? "null") as { d: string; k: string[] } | null;
    if (!was) q.push(["new"]);
    const s = was?.d === d ? was : { d, k: [] };
    if (s.k.includes(k)) return false;
    s.k.push(k); if (s.k.length > 400) s.k.splice(0, 200);
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch { return false; } // память закрыта — не считаем
}
function flush() {
  clearTimeout(timer); timer = undefined;
  if (q.length) navigator.sendBeacon?.(`${API}/pub/hit/`, new Blob([JSON.stringify(q.splice(0))], { type: "text/plain" }));
}
export function hit(k: string, id?: number) {
  if (!API || navigator.webdriver || !first(id ? `${k}${id}` : k)) return;
  q.push(id ? [k, id] : [k]);
  if (!armed) { armed = true; addEventListener("pagehide", flush); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); }); }
  timer ??= setTimeout(flush, 8000);
}

const PAGE: Record<string, string> = { "": "home", cars: "cars", market: "market", cena: "market", narxi: "market", price: "price", import: "import", sell: "sell" };
/** Открыли раздел. Машину считает её страница: по ней видно, что смотрят чаще. */
export function seen(path: string) { const p = PAGE[path.split("/")[1] ?? ""]; hit("day"); if (p) hit(`p:${p}`); }
/** Нажали «Позвонить», открыли Telegram продавца или исходное объявление. */
export function called(e: MouseEvent) {
  const a = (e.target as HTMLElement | null)?.closest?.("a"), p = location.pathname, id = Number(new URLSearchParams(location.search).get("id"));
  if (a && id > 0 && /^\/(import\/)?car\//.test(p) && /^tel:|^https:\/\/(t\.me|(www\.)?olx\.uz|a-bozor\.uz)\//.test(a.href) && !/t\.me\/share/.test(a.href)) hit("call", p.startsWith("/import") ? -id : id);
}
