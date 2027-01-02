export const FUEL: Record<string, string> = { ev: "электро", phev: "гибрид с розеткой", erev: "электро с генератором", hybrid: "гибрид", petrol: "бензин", diesel: "дизель" };
export const LEAD: Record<string, string> = { new: "Новые", work: "В работе", won: "Продано", lost: "Отказ" };
export const LEAD1: Record<string, string> = { new: "Новая", work: "В работе", won: "Продано", lost: "Отказ" };
export const AD: Record<string, string> = { review: "На проверке", live: "На сайте", rejected: "Отклонено", hidden: "Скрыто продавцом", sold: "Продана" };
export const CONTACT: Record<string, string> = { call: "Звонок", telegram: "Telegram", whatsapp: "WhatsApp" };
export const ROLE: Record<string, string> = { owner: "Владелец", manager: "Менеджер" };
export const BAN: Record<string, string> = { age: "Слишком старая для ввоза", euro: "Ниже Евро-4", cargo: "Не легковая: другая пошлина" };
export const ACT: Record<string, string> = {
  removal_ok: "Убрали по просьбе", removal_no: "Отказали в просьбе убрать", removal_back: "Просьбу вернули в очередь",
  ad_new: "Новое объявление", ad_ok: "Объявление опубликовано", car_sold: "Машину убрали как проданную", car_ok: "Отметки «продана» сняты", car_back: "Машину вернули на сайт", car_hide: "Машину скрыли", car_fix: "Машину исправили", car_unfix: "Правку машины сняли", ad_no: "Объявление отклонено", ad_del: "Продавец удалил объявление", user_block: "Продавец заблокирован", user_unblock: "Продавец разблокирован",
  login: "Вход", login_denied: "Чужой пытался войти", "2fa_on": "Подключено приложение с кодами", code_fail: "Неверный код",
  markup: "Наценка", settings: "Условия ввоза", site: "Настройки", src_on: "Источник включили", src_off: "Источник выключили", user_del: "Данные человека удалены", open: "Раздел «Из Китая» открыт", close: "Раздел «Из Китая» закрыт",
  car: "Машина из Китая", lead_new: "Новая заявка с сайта", lead: "Заявка", lead_del: "Заявка удалена", sync: "Обновление машин из Китая",
  member_add: "Новый сотрудник", member_block: "Доступ закрыт", member_unblock: "Доступ возвращён", member_reset: "Коды сброшены", member_areas: "Сменили доступ к разделам",
};
export const n = (v: number) => Math.round(v).toLocaleString("ru-RU").replace(/[\u00a0\u202f]/g, " ");
export const usd = (v: number) => `${n(v)} $`;
export const pct = (d: number) => `${d > 0 ? "+" : "−"}${Math.abs(Math.round(d * 100))}%`;
const TZ = "Asia/Tashkent";
export const when = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleString("ru-RU", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
export const day = (d: Date | string) => new Date(d).toLocaleDateString("ru-RU", { timeZone: TZ, day: "numeric", month: "long", weekday: "long" });
export const hm = (d: Date | string) => new Date(d).toLocaleTimeString("ru-RU", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
export const pl = (v: number, a: string, b: string, c: string) => { const x = Math.abs(v) % 100, y = x % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
/** Сколько прошло: «5 мин», «3 ч», «2 дня». */
export const since = (d: Date | string | number, now = Date.now()) => { const m = Math.max(0, Math.round((now - +new Date(d)) / 6e4)); return m < 1 ? "только что" : m < 60 ? `${m} мин` : m < 1440 ? `${Math.floor(m / 60)} ч` : `${Math.floor(m / 1440)} ${pl(Math.floor(m / 1440), "день", "дня", "дней")}`; };
export const waits = (d: Date | string) => { const s = since(d); return s === "только что" ? s : `ждёт ${s}`; };
/** Как зовём человека: имя из dot ID, а пока его нет — почта целиком. Из почты имя не делаем. */
export const nameOf = (u?: { name?: string | null; email?: string | null } | null) => u?.name || u?.email || "";
/** Как на сайте: «ниже рынка» — от 10%. */
export const LOW = -0.1;
/** +998901234567 → +998 90 123 45 67 */
export const telFmt = (v: string) => v.replace(/^(\+998)(\d\d)(\d{3})(\d\d)(\d\d)$/, "$1 $2 $3 $4 $5");
