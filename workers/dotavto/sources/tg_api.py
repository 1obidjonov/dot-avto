"""Telegram через аккаунт (Telethon): поиск каналов и групп, сбор из групп.

Нужны TG_API_ID, TG_API_HASH, TG_SESSION (см. tools/tg_login.py). Отправителей сообщений не храним:
в посте используется только текст, дальше он идёт через тот же extract() и маскировку, что и веб-сбор.
"""
import os
import re
import time
from datetime import datetime, timedelta, timezone

from telethon.errors import FloodWaitError
from telethon.sessions import StringSession
from telethon.sync import TelegramClient
from telethon.tl.functions.channels import GetChannelRecommendationsRequest, GetFullChannelRequest
from telethon.tl.functions.contacts import SearchRequest
from telethon.tl.types import Channel, InputPeerChannel, MessageEntityStrike

from dotavto.sources.telegram import Post, extract, mask_contacts

QUERIES = [
    "avto bozor", "avtobozor", "mashina bozor", "moshina bozor", "moshinabozor", "mashinabozor", "авто бозор", "автобозор",
    "машина бозор", "мошина бозор", "мошина бозори", "авторынок узбекистан", "avto elon", "avtoelon", "mashina sotiladi",
    "машина сотилади", "moshina sotiladi", "avto savdo", "авто савдо", "moshina savdo", "avtosalon uz", "avto uz",
    "cobalt bozor", "nexia bozor", "gentra bozor", "spark bozor", "lacetti bozor", "damas bozor", "malibu bozor",
    "tracker bozor", "inomarka bozor", "toshkent avto", "tashkent avto", "samarqand avto", "andijon avto", "fargona avto",
    "namangan avto", "buxoro avto", "xorazm avto", "qashqadaryo avto", "surxondaryo avto", "jizzax avto", "navoiy avto",
    "sirdaryo avto", "nukus avto", "chirchiq avto", "termiz avto", "qarshi avto", "urganch avto", "avto bozor uz",
]


def client() -> TelegramClient:
    c = TelegramClient(StringSession(os.environ["TG_SESSION"]), int(os.environ["TG_API_ID"]), os.environ["TG_API_HASH"],
                       device_model="dot.avto", app_version="1.0", flood_sleep_threshold=120)
    c.connect()
    if not c.is_user_authorized():
        raise SystemExit("TG_SESSION недействительна: запустите tools/tg_login.py заново")
    return c


def to_post(msg, name: str) -> Post | None:
    if not msg or not msg.message:
        return None
    struck = any(isinstance(e, MessageEntityStrike) for e in msg.entities or [])
    reply = msg.reply_to.reply_to_msg_id if msg.reply_to and not getattr(msg.reply_to, "forum_topic", False) else None
    return Post(name, msg.id, msg.date, msg.message, [], None, reply, struck)


def _call(fn, *a, **kw):
    for _ in range(3):
        try:
            return fn(*a, **kw)
        except FloodWaitError as e:
            if e.seconds > 600:
                raise
            time.sleep(e.seconds + 1)
    return None


def score(c: TelegramClient, ent, sample: int = 60) -> dict | None:
    """Живость и доля объявлений о продаже авто по последним сообщениям."""
    msgs = [m for m in _call(c.get_messages, ent, limit=sample) or [] if m]
    if not msgs:
        return None
    now = datetime.now(timezone.utc)
    posts = [p for p in (to_post(m, ent.username or str(ent.id)) for m in msgs) if p]
    sales = sum(1 for p in posts if (d := extract(p)) and d.get("make") and d.get("price_amount"))
    full = _call(c, GetFullChannelRequest(ent))
    return {
        "username": ent.username, "title": mask_contacts(ent.title or ""), "group": bool(ent.megagroup),
        "members": full.full_chat.participants_count if full else None,
        "last": msgs[0].date.date().isoformat(), "days_idle": (now - msgs[0].date).days,
        "per_day": round(sum(m.date > now - timedelta(days=7) for m in msgs) / 7, 1),
        "sale_share": round(sales / len(msgs), 2),
    }


def discover(c: TelegramClient, known: list[str]) -> list[dict]:
    """Поиск по ключевым словам + рекомендации Telegram к известным каналам. Только публичные (с username)."""
    found: dict[int, Channel] = {}
    for q in QUERIES:
        r = _call(c, SearchRequest(q=q, limit=50))
        for ch in (r.chats if r else []):
            if isinstance(ch, Channel) and ch.username:
                found[ch.id] = ch
        time.sleep(1)
    for name in known:
        try:
            r = _call(c, GetChannelRecommendationsRequest(channel=name))
        except Exception as e:  # noqa: BLE001 — канал мог исчезнуть
            print(f"  рекомендации {name}: {type(e).__name__}")
            continue
        for ch in (r.chats if r else []):
            if isinstance(ch, Channel) and ch.username:
                found[ch.id] = ch
        time.sleep(1)
    print(f"кандидатов: {len(found)}")
    out = []
    for ch in found.values():
        try:
            s = score(c, ch)
        except Exception as e:  # noqa: BLE001 — закрытый или удалённый чат
            print(f"  {ch.username}: {type(e).__name__}")
            continue
        if s:
            out.append(s)
        time.sleep(1)
    return sorted(out, key=lambda s: (-s["sale_share"], -(s["members"] or 0)))


def good(s: dict) -> bool:
    """Годится в сбор: живой, заметная доля объявлений о продаже."""
    return s["days_idle"] <= 14 and s["sale_share"] >= 0.3 and s["per_day"] >= 0.5


def peer(c: TelegramClient, name: str, saved: dict | None) -> tuple[InputPeerChannel, dict]:
    """Адрес группы. Поиск по имени Telegram строго ограничивает (сотни в сутки — и бан на часы),
    поэтому находим группу один раз и дальше берём сохранённый адрес."""
    if saved and saved.get("id") and saved.get("hash"):
        return InputPeerChannel(int(saved["id"]), int(saved["hash"])), saved
    p = _call(c.get_input_entity, name)
    if not isinstance(p, InputPeerChannel):
        raise ValueError(f"{name}: не группа")
    return p, {"id": p.channel_id, "hash": str(p.access_hash)}


def messages(c: TelegramClient, name: str, days: int = 90, limit: int = 1500, thumbs: int = 300, ent=None):
    """Сообщения за `days` дней, от новых к старым. -> (posts, полностью_ли_покрыт_период).
    Для объявлений с фото считаем хэш миниатюры (до `thumbs` штук за проход) — для склейки дублей."""
    from dotavto.photos import dhash
    since = datetime.now(timezone.utc) - timedelta(days=days)
    complete, msgs = True, []
    for i, m in enumerate(c.iter_messages(ent or name, limit=limit)):
        if m.date < since:
            break
        if i == limit - 1:
            complete = False
        msgs.append(m)
    posts = []
    for k, m in enumerate(msgs):
        if not (p := to_post(m, name)):
            continue
        media = _media(msgs, k)
        # ссылки на фото — через публичный виджет поста (шаг embeds): «embed:<id сообщения с фото>»
        p.photos = [f"embed:{x.id}" for x in media][:10]
        if thumbs and media and (d := extract(p)) and d.get("make") and d.get("price_amount"):
            try:
                ph = media[0].photo
                data = _call(c.download_media, media[0], bytes, thumb=-1 if len(ph.sizes) < 3 else 1)
                if data:
                    p.photo_hashes = [dhash(data)]
                    thumbs -= 1
            except Exception:  # noqa: BLE001 — без хэша склеим по телефону/тексту
                pass
        posts.append(p)
    return posts, complete


def _media(msgs: list, k: int) -> list:
    """Фото объявления в группе: само сообщение, его альбом, а если текст отправлен отдельно —
    фото того же автора, присланные в пределах трёх минут до или после (без своего длинного текста)."""
    m = msgs[k]
    near = msgs[max(0, k - 12):k + 13]
    out = [m] if m.photo else []
    if m.grouped_id:
        out += [x for x in near if x is not m and x.grouped_id == m.grouped_id and x.photo]
    if not out and m.sender_id:
        out = [x for x in near if x is not m and x.photo and x.sender_id == m.sender_id
               and abs((x.date - m.date).total_seconds()) <= 180 and len(x.message or "") < 40]
    return sorted(out, key=lambda x: x.id)


def norm_name(s: str) -> str:
    return re.sub(r"^(https?://)?t\.me/(s/)?|^@", "", s.strip()).strip("/")
