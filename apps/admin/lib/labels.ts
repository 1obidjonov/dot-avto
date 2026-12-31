export const FUEL: Record<string, string> = { ev: "электро", phev: "гибрид с розеткой", erev: "электро с генератором", hybrid: "гибрид", petrol: "бензин", diesel: "дизель" };
export const LEAD: Record<string, string> = { new: "Новая", work: "В работе", won: "Купил", lost: "Отказ" };
export const CONTACT: Record<string, string> = { call: "звонок", telegram: "Telegram", whatsapp: "WhatsApp" };
export const ROLE: Record<string, string> = { owner: "Владелец", manager: "Менеджер" };
export const ACT: Record<string, string> = {
  login: "Вошёл", login_denied: "Отказ во входе: почты нет в списке", "2fa_on": "Подключил приложение с кодами", code_fail: "Неверный код",
  markup: "Изменил наценку", settings: "Изменил настройки", open: "Открыл раздел «Из Китая»", close: "Закрыл раздел «Из Китая»",
  car: "Изменил машину", lead_new: "Новая заявка с сайта", lead: "Изменил заявку", lead_del: "Удалил заявку", sync: "Запустил обновление машин",
  member_add: "Добавил сотрудника", member_block: "Заблокировал сотрудника", member_unblock: "Разблокировал сотрудника", member_reset: "Сбросил коды сотрудника",
};
export const n = (v: number) => Math.round(v).toLocaleString("ru-RU").replace(/[\u00a0\u202f]/g, " ");
export const usd = (v: number) => `${n(v)} $`;
export const when = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
