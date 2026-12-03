"""Telegram: сбор публичных каналов через веб-превью t.me/s/<channel> (без аккаунта).

Страница отдаёт ~20 последних постов; листаем назад параметром ?before=<post_id>.
"""
import hashlib
import hmac
import os
import re
from dataclasses import dataclass, field
from datetime import datetime

import httpx
from selectolax.lexbor import LexborHTMLParser as HTMLParser

from dotavto import catalog
from dotavto.text import norm, to_int

PARSER_VERSION = 2
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"


# ---------- страница канала -> посты ----------

@dataclass
class Post:
    channel: str
    id: int
    date: datetime | None
    text: str
    photos: list[str] = field(default_factory=list)
    views: str | None = None


def parse_page(html: str, channel: str) -> list[Post]:
    tree = HTMLParser(html)
    posts = []
    for msg in tree.css("div.tgme_widget_message[data-post]"):
        pid = int(msg.attributes["data-post"].rsplit("/", 1)[1])
        tnode = msg.css_first(".tgme_widget_message_text")
        if tnode is None:
            continue
        # <br> -> перенос строки, остальное — текст
        raw = tnode.html or ""
        raw = re.sub(r"<br\s*/?>", "\n", raw)
        text = HTMLParser(raw).text(separator="").strip()
        t = msg.css_first("time[datetime]")
        date = datetime.fromisoformat(t.attributes["datetime"]) if t else None
        photos = re.findall(r"background-image:url\('([^']+)'\)",
                            " ".join(p.attributes.get("style", "") for p in msg.css(".tgme_widget_message_photo_wrap")))
        v = msg.css_first(".tgme_widget_message_views")
        posts.append(Post(channel, pid, date, text, photos, v.text() if v else None))
    return posts


def fetch_page(client: httpx.Client, channel: str, before: int | None = None) -> str:
    params = {"before": before} if before else None
    r = client.get(f"https://t.me/s/{channel}", params=params)
    r.raise_for_status()
    return r.text


def client() -> httpx.Client:
    return httpx.Client(headers={"User-Agent": UA}, timeout=30, follow_redirects=True)


# ---------- текст поста -> объявление ----------

PHONE_RE = re.compile(r"\+?998[\s\-()]*\d{2}[\s\-()]*\d{3}[\s\-()]*\d{2}[\s\-()]*\d{2}")
USER_RE = re.compile(r"@[A-Za-z][A-Za-z0-9_]{4,31}")
SELL_RE = re.compile(r"(sotila|сотила|сотил|продаж|продаю|продаётся|продается|sotuv|сотув|sotaman|сотаман)", re.I)
BUY_RE = re.compile(r"(olamiz|оламиз|olaman|оламан|куплю|kerak|керак|выкуп)", re.I)


def phone_hash(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)[-9:]
    key = os.environ.get("PHONE_HMAC_KEY", "dev-only-key").encode()
    return hmac.new(key, digits.encode(), hashlib.sha256).hexdigest()[:32]


def store_contacts() -> bool:
    """Контакты в открытом виде — только на UZ-сервере (STORE_CONTACTS=1). Вне UZ — маска и хеш."""
    return os.environ.get("STORE_CONTACTS") == "1"


def mask_contacts(text: str) -> str:
    text = PHONE_RE.sub("+998 ●● ●●● ●● ●●", text)
    return USER_RE.sub("@●●●", text)


def _field(text: str, keys: str) -> str | None:
    """Значение строки вида «<эмодзи> Ключ: значение»."""
    m = re.search(rf"(?im)^[^\w\n]*(?:{keys})\s*[:\-–]?\s*(.+)$", text)
    return m.group(1).strip() if m else None


def _year(text: str) -> int | None:
    v = _field(text, r"йили|yili|год|года|йил|yil")
    for src in filter(None, [v, text[:120]]):
        m = re.search(r"\b(19[89]\d|20[0-3]\d)\b", src)
        if m:
            return int(m.group(1))
    return None


def _mileage(text: str) -> int | None:
    v = _field(text, r"пробег|probeg|probek|пробек|юрган|yurgan")
    if not v:
        return None
    n = norm(v)
    n = re.sub(r"(?<=\d)[.,](?=\d{3}\b)", "", n)  # 42.000 / 42,000 -> 42000
    m = re.search(r"(\d[\d ,.]*)", n)
    if not m:
        return None
    try:
        num = float(m.group(1).replace(" ", "").rstrip("."))
    except ValueError:
        return None
    if re.search(r"\d\s*(ming|min|tis|tys|k)\b", n) or (num < 500 and "km" not in n):
        num *= 1000  # «45 минг», «45 мин», «45»
    return int(num) if 0 <= num < 2_000_000 else None


def _price(text: str):
    """-> (amount, currency, note)."""
    v = _field(text, r"нархи|narxi|нарх|narx|цена|price") or ""
    cands = [v] if v else []
    cands += [ln for ln in text.splitlines() if "$" in ln or "у.е" in ln.lower() or "y.e" in ln.lower()]
    for line in cands:
        n = line.lower()
        m = re.search(r"(\d[\d\s,.]*)\s*(\$|у\.?е|y\.?e|usd|долл)", n) or re.search(r"\$\s*(\d[\d\s,.]*)", n)
        if m:
            raw = m.group(1).strip().replace(" ", "")
            raw = re.sub(r"[.,](?=\d{3}\b)", "", raw)  # 8,000 / 12.500 -> тысячи
            try:
                amt = float(raw.replace(",", "."))
            except ValueError:
                continue
            if amt < 300:  # «12.5k$», «8 минг $» и т.п.
                amt *= 1000
            note = re.sub(r"[\d\s,.$]+|у\.?е\.?|y\.?e\.?|usd", " ", n).strip(" :-") or None
            return amt, "USD", note
        m = re.search(r"(\d[\d\s,.]*)\s*(млн|mln|million)", n)
        if m:
            raw = m.group(1).strip().replace(" ", "")
            if re.fullmatch(r"\d{1,3}([.,]\d{3})+", raw):  # «150.000.000 млн» — уже в сумах
                return float(re.sub(r"\D", "", raw)), "UZS", None
            try:
                return float(raw.replace(",", ".")) * 1_000_000, "UZS", None
            except ValueError:
                continue
    return None, None, None


def _fuel(text: str) -> str | None:
    n = norm(_field(text, r"ёқилғи|yoqilgi|yoqilg.i|топливо|ёкилги") or text)
    gas = bool(re.search(r"propan|metan|gaz", n))
    if "elektr" in n or "electro" in n:
        return "electric"
    if "gibrid" in n or "hybrid" in n:
        return "hybrid"
    if "dizel" in n or "diesel" in n:
        return "diesel"
    if "metan" in n:
        return "methane_petrol"
    if gas and "benzin" in n:
        return "gas_petrol"
    if "benzin" in n:
        return "petrol"
    return None


def _transmission(text: str) -> str | None:
    n = norm(text)
    if re.search(r"\b(a/t|at|avtomat|automatic)\b", n):
        return "automatic"
    if re.search(r"\b(m/t|mt|mexanika|mehanika|mekhanika)\b", n):
        return "manual"
    return None


def _engine(text: str) -> float | None:
    v = _field(text, r"мотор|motor|двигатель|объем|объём|hajmi|ҳажми")
    if v:
        m = re.search(r"(\d[.,]\d)", v)
        if m:
            return float(m.group(1).replace(",", "."))
    return None


def _location(text: str):
    line = _field(text, r"манзил|manzil|адрес|город|шахар|shahar") or ""
    for ln in text.splitlines():
        if re.match(r"^\s*(🏠|🚩|📍|🏙|🌆)", ln):
            line = line or ln
    tags = " ".join(re.findall(r"#(\w+)", text))
    for src in (line, tags, text[-300:]):
        if src:
            r = catalog.match_region(src)
            if r:
                return r
    return None, None


def extract(post: Post) -> dict | None:
    """Объявление о ПРОДАЖЕ -> dict для listings; иначе None."""
    text = post.text
    if len(text) < 30:
        return None
    head = "\n".join(text.splitlines()[:2])
    if BUY_RE.search(head) and not SELL_RE.search(head):
        return None
    tags = " ".join(re.findall(r"#(\w+)", text))
    mm = catalog.match_model(head) or catalog.match_model(tags) or catalog.match_model(text[:300])
    amount, cur, note = _price(text)
    year = _year(text)
    if not mm and amount is None:
        return None
    region, city = _location(text)
    phones = PHONE_RE.findall(text)
    filled = sum(x is not None for x in (mm, amount, year))
    title = catalog.display_name(*mm) if mm else head.strip()[:80]
    if mm and year:
        title = f"{title} {year}"
    return {
        "external_id": str(post.id),
        "url": f"https://t.me/{post.channel}/{post.id}",
        "published_at": post.date,
        "title": title,
        "description": text if store_contacts() else mask_contacts(text),
        "contacts": {"phones": phones, "users": USER_RE.findall(text)} if store_contacts() and phones else None,
        "price_amount": amount,
        "price_currency": cur,
        "price_note": note,
        "make": mm[0] if mm else None,
        "model": mm[1] if mm else None,
        "raw_model": head.strip()[:120],
        "year": year,
        "mileage_km": _mileage(text),
        "engine_l": _engine(text),
        "fuel": _fuel(text),
        "transmission": _transmission(text),
        "paint": _field(text, r"краска|kraska|бўёқ|boyoq"),
        "region": region,
        "city": city,
        "phone_hash": phone_hash(phones[0]) if phones else None,
        "photos": post.photos,
        "parser_version": PARSER_VERSION,
        "parse_confidence": round(filled / 3, 2),
    }
