// Контакты продавца из исходного объявления: пост Telegram или страница A-bozor. Ничего не храним: пост читается по запросу страницы машины,
// ответ живёт в кэше Vercel. Продавец убрал номер или удалил пост — у нас он тоже пропадёт.

// те же правила, что в workers/dotavto/sources/telegram.py (PHONE_RE, SOLD_RE)
const PHONE = /(?<![\d+])(?:\+?\s?998[\s\-()]*\(?\d{2}\)?|\(?(?:20|33|50|55|61|62|66|69|70|71|73|75|77|78|79|87|88|9\d)\)?)[\s\-.]*\d{3}[\s\-.]*\d{2}[\s\-.]*\d{2}(?!\d)/g;
const USER = /(?<![\w./])@([A-Za-z]\w{4,31})/g;
const SOLD = /sotildi|сотилди|sotilib\s*bo|сотилиб\s*бў|сотилибди|sotilibdi|sotilgan|сотилган|продано|продана|sold\b|(?:baraka|барака)\s+(?:b\W?[ou]\W?(?:ldi|pti)|б\W?[оуўё]\W?(?:лди|пти))/i;
// строки самого канала: «подать объявление», «админ не отвечает», ссылки на соседние каналы
const AD = /(?:t|telegram)\.me|https?:|kanal|канал|obuna|обуна|подпис|guruh|гуруҳ|группа|reklama|реклама|admin|админ|e.?lon|эълон|qo.?shiling|қўшилинг/i;
const EMOJI = /[\p{Extended_Pictographic}\uFE0F\u200B-\u200D\u20E3]/gu;

export type Contact = { state: "ok" | "sold" | "gone" | "none"; phones: { n: string; note?: string }[]; tg?: string };
// служебные слова рядом с номером; остаток строки — имя или пометка («после 18:00», «от хозяина»)
const WORDS = /(?<![\p{L}])(?:tell?|telefon|тел|тил|телефон|nomer\w*|номер\w*|raqam\w*|рақам\w*|murojaat|мурожаат|uchun|учун|aloqa|алоқа|алока|bog.?lanish|боғланиш|contact)(?![\p{L}])/giu;

const text = (html: string) => html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/** Виджет поста -> контакты. null — ответ не разобрали. */
export function parse(html: string, channel: string): Contact | null {
  const err = html.match(/tgme_widget_message_error"[^>]*>([\s\S]*?)<\/div>/);
  if (err) return /not found/i.test(err[1]) ? { state: "gone", phones: [] } : null;
  const m = html.match(/class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/);
  if (!m) return null;
  const raw = text(m[1]);
  if (SOLD.test(raw) || /<(?:s|del|strike)>/.test(m[1])) return { state: "sold", phones: [] };
  const phones: { n: string; note?: string }[] = [], users = new Set<string>();
  for (const l of raw.split("\n")) {
    const nums = (l.match(PHONE) ?? []).map((p) => "+998" + p.replace(/\D/g, "").slice(-9));
    if (!AD.test(l)) for (const [, u] of l.matchAll(USER)) if (u.toLowerCase() !== channel.toLowerCase()) users.add(u);
    // весь пост одной строкой — это описание, оно уже есть на странице
    const rest = l.length > 90 ? "" : l.replace(PHONE, " ").replace(USER, " ").replace(EMOJI, " ").replace(WORDS, " ").replace(/\s+/g, " ").replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "");
    const note = nums.length && /\p{L}{3}/u.test(rest) && !AD.test(rest) ? rest : undefined;
    for (const n of nums) if (!phones.some((x) => x.n === n)) phones.push({ n, note });
  }
  // несколько ников подряд — подпись канала, а не продавец
  const tg = users.size === 1 ? [...users][0] : undefined;
  return phones.length || tg ? { state: "ok", phones: phones.slice(0, 4), tg } : { state: "none", phones: [] };
}

/** Страница A-bozor -> контакты. Свой номер сайт прячет, берём только тот, что продавец сам написал в описании. */
export function parseAbozor(html: string, id: string): Contact | null {
  const flat = [...html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g)].map((m) => { try { return JSON.parse(`"${m[1]}"`) as string; } catch { return ""; } }).join("");
  const from = flat.indexOf(`{"id":${id},"is_top"`), at = from < 0 ? -1 : flat.indexOf('"description":', from);
  if (at < 0) return null;
  const m = flat.slice(at + 14).match(/^"(?:[^"\\]|\\.)*"/), text = m ? (JSON.parse(m[0]) as string) : "";
  const nums = [...new Set((text.match(PHONE) ?? []).map((p) => "+998" + p.replace(/\D/g, "").slice(-9)))];
  return nums.length ? { state: "ok", phones: nums.slice(0, 4).map((n) => ({ n })) } : { state: "none", phones: [] };
}

/** «канал/123» — публичный пост Telegram, «a-bozor.uz/123» — объявление A-bozor; никаких других адресов. */
export const postOk = (p: string) => /^(?:[A-Za-z]\w{3,31}|a-bozor\.uz)\/\d{1,10}$/.test(p);
async function abozor(id: string): Promise<Contact | null> {
  try {
    const r = await fetch(`https://a-bozor.uz/ru/auto/x-${id}`, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(7000), cache: "no-store" });
    return r.status === 404 ? { state: "gone", phones: [] } : r.ok ? parseAbozor(await r.text(), id) : null;
  } catch { return null; }
}

async function post(p: string): Promise<string | null> {
  try {
    const r = await fetch(`https://t.me/${p}?embed=1&mode=tme`, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(6000), cache: "no-store" });
    return r.ok ? await r.text() : null;
  } catch { return null; }
}
const one = async (p: string) => { if (p.startsWith("a-bozor.uz/")) return abozor(p.split("/")[1]); const h = await post(p); return h == null ? null : parse(h, p.split("/")[0]); };

/** Текст открытого поста: человек прислал боту ссылку, а в нашей базе такого поста нет. */
export async function postText(p: string): Promise<string | null> {
  const h = postOk(p) && !p.startsWith("a-bozor") ? await post(p) : null, m = h?.match(/class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/);
  return m ? text(m[1]) : null;
}
/** Машина бывает в нескольких каналах: берём первый пост с контактом. Хоть где-то написали «продано» — продана. */
export async function contact(posts: string[]): Promise<Contact | null> {
  const all = await Promise.all(posts.map(one)), got = all.filter((x) => x != null);
  const ok = got.find((x) => x.phones.length) ?? got.find((x) => x.state === "ok");
  // свежий пост первым: если он говорит «продано», старые копии с номером уже не в счёт
  if (got[0]?.state === "sold") return got[0];
  if (ok) return ok;
  return got.find((x) => x.state === "sold") ?? (got.length === posts.length ? got.find((x) => x.state === "none") ?? got[0] ?? null : null);
}

/** Свежие ссылки на фото поста: ссылки Telegram живут около суток. Правило то же, что в workers/dotavto/photos.py (embed_photos). */
export function parsePhotos(html: string): string[] {
  const get = (k: string) => [...html.matchAll(new RegExp(`tgme_widget_message_${k}[^>]*?background-image:url\\('([^']+)'\\)`, "g"))].map((m) => m[1]);
  const wrap = get("photo_wrap");
  return [...new Set(wrap.length ? wrap : get("(?:round)?video_thumb"))].slice(0, 10);
}
/** Круглое видео поста: файл и обложка. Ссылка живёт около суток, поэтому спрашиваем её в момент показа. */
export function parseRound(html: string): { src: string; th?: string } | null {
  const v = html.match(/<video[^>]*tgme_widget_message_roundvideo[^>]*?\ssrc="(https:\/\/[^"]+)"/);
  return v ? { src: v[1].replace(/&amp;/g, "&"), th: parsePhotos(html)[0] } : null;
}
export async function round(p: string) { const h = await post(p); return h == null ? undefined : parseRound(h); }
export async function photos(p: string): Promise<string[] | null> { const h = await post(p); return h == null ? null : parsePhotos(h); }
