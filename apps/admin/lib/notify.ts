/** Сообщение команде в Telegram: что случилось и ссылка в админку. Имени и телефона в нём нет — они остаются в админке. */
export async function notify(chat: string, text: string, path: string) {
  const tok = process.env.TG_BOT_TOKEN;
  if (!tok || !chat) return;
  await fetch(`https://api.telegram.org/bot${tok}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ chat_id: chat, text: `${text}\n${(process.env.ADMIN_URL ?? "").replace(/\/$/, "")}${path}`, link_preview_options: { is_disabled: true } }) }).catch(() => {});
}
