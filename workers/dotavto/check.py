"""Живо ли объявление: смотрим каждый активный пост через публичный виджет t.me/<канал>/<id>?embed=1.

Сборщик видит только последние страницы каналов, а продавцы правят и удаляют старые посты («СОТИЛДИ», номер убран),
группы закрываются целиком. Здесь это ловится по всей витрине при каждом запуске (≈90 постов в секунду).
"""
from __future__ import annotations

import re
import time
from concurrent.futures import ThreadPoolExecutor

import httpx

from dotavto.photos import embed_photos
from dotavto.sources import telegram as tg

ERR_RE = re.compile(r'tgme_widget_message_error"[^>]*>(.*?)</div>', re.S)


def verdict(html: str, channel: str) -> tuple[str, int | None]:
    return read(html, channel)[:2]


def read(html: str, channel: str) -> tuple:
    """HTML виджета -> (итог, id проданного поста). Итог: ok | gone (пост удалён) | closed (канала больше нет) |
    sold | note (сообщение о сделке, а не объявление) | nophone | unknown (не разобрали — не трогаем)."""
    if m := ERR_RE.search(html):
        e = re.sub(r"<[^>]+>", "", m[1]).lower()
        return ("closed" if "username" in e and "not found" in e else "gone" if "not found" in e else "unknown"), None, None
    posts = tg.parse_page(html, channel)
    if not posts:
        return "unknown", None, None
    p = posts[0]
    if tg.SOLD_NOTE_RE.search(p.text) or tg.sold_target(p) is not None:
        return "note", p.reply_to, None
    if tg.SOLD_RE.search(p.text) or p.struck:
        return "sold", None, None
    # длинный текст виджет обрывает на «…» — номер может быть дальше
    if not tg.has_contact(p.text) and not p.text.rstrip().endswith("…"):
        return "nophone", None, None
    return "ok", None, None if p.text.rstrip().endswith("…") else p


def fetch(jobs: list[tuple[int, str, str]], workers: int = 16) -> dict[int, tuple]:
    """jobs: [(listing_id, канал, id поста)] -> {listing_id: (итог, id проданного, свежие ссылки на фото, сам пост целиком или None)}. Сбой сети — unknown: по нему ничего не снимаем."""
    with httpx.Client(headers={"User-Agent": tg.UA}, timeout=20, follow_redirects=True,
                      limits=httpx.Limits(max_connections=workers)) as http:
        def one(job):
            lid, ch, mid = job
            for pause in (1, 4, 0):
                try:
                    r = http.get(f"https://t.me/{ch}/{mid}", params={"embed": "1", "mode": "tme"})
                    if r.status_code == 200:
                        v, target, post = read(r.text, ch)
                        return lid, (v, target, embed_photos(r.text), post)
                except httpx.HTTPError:
                    pass
                time.sleep(pause)
            return lid, ("unknown", None, [], None)

        with ThreadPoolExecutor(workers) as ex:
            return dict(ex.map(one, jobs))
