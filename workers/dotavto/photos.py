"""Перцептивные хэши фото (dHash, 64 бита): одна и та же фотография в разных каналах даёт близкий хэш,
даже если её пережали или чуть обрезали. Сами фото не храним."""
import io
from concurrent.futures import ThreadPoolExecutor

import httpx
from PIL import Image


def dhash(data: bytes) -> int:
    """64-битный dHash -> знаковое int64 (для bigint в Postgres)."""
    im = Image.open(io.BytesIO(data)).convert("L").resize((9, 8), Image.Resampling.LANCZOS)
    px = list(im.getdata())
    v = 0
    for r in range(8):
        for c in range(8):
            v = (v << 1) | (px[r * 9 + c] > px[r * 9 + c + 1])
    return v - (1 << 64) if v >= 1 << 63 else v


def distance(a: int, b: int) -> int:
    return ((a ^ b) & ((1 << 64) - 1)).bit_count()


def fetch_hashes(jobs: list[tuple[int, list[str]]], per_listing: int = 2, workers: int = 16) -> dict[int, list[int]]:
    """jobs: [(listing_id, [url, ...])] -> {listing_id: [hash, ...]}. Ошибки загрузки пропускаем."""
    with httpx.Client(timeout=15, follow_redirects=True, limits=httpx.Limits(max_connections=workers, max_keepalive_connections=workers)) as http:
        def one(job):
            lid, urls = job
            out = []
            for u in urls[:per_listing]:
                try:
                    r = http.get(u)
                    if r.status_code == 200:
                        out.append(dhash(r.content))
                except Exception:  # noqa: BLE001 — протухшая ссылка CDN и т.п.
                    pass
            return lid, out
        with ThreadPoolExecutor(workers) as ex:
            return dict(ex.map(one, jobs))


def frame_hashes(data: bytes, f: dict | None) -> list[int]:
    """Хэш всей картинки и каждого кадра коллажа: одно фото у одного продавца отдельно, у другого — в коллаже."""
    out = [dhash(data)]
    if f:
        im = Image.open(io.BytesIO(data)).convert("RGB")
        W, H = im.size
        for x, y, w, h in f["r"]:
            b = io.BytesIO()
            im.crop((int(x * W), int(y * H), int((x + w) * W), int((y + h) * H))).save(b, "PNG")
            out.append(dhash(b.getvalue()))
    return out


def fetch_frames(jobs: list[tuple[int, list[str]]], per_listing: int = 6, workers: int = 16) -> dict[int, tuple[list[dict | None], list[int]]]:
    """jobs: [(listing_id, [url, ...])] -> {listing_id: ([кадры коллажа или None для каждого фото], [хэши фото и кадров])}."""
    from dotavto.collage import frames

    def one(job):
        lid, urls = job
        fr: list[dict | None] = []
        hs: list[int] = []
        got = False
        with httpx.Client(timeout=15, follow_redirects=True) as http:
            for u in urls[:per_listing]:
                try:
                    r = http.get(u)
                    got |= r.status_code == 200
                    f = frames(r.content) if r.status_code == 200 else None
                    fr.append(f)
                    if r.status_code == 200:
                        hs += frame_hashes(r.content, f)
                except Exception:  # noqa: BLE001
                    fr.append(None)
        return lid, (fr, hs) if got else None
    with ThreadPoolExecutor(workers) as ex:
        return {k: v for k, v in ex.map(one, jobs) if v}  # ни одно фото не открылось — попробуем в следующий раз


EMBED_RE = r"tgme_widget_message_{}[^>]*?background-image:url\('([^']+)'\)"


def embed_photos(html: str) -> list[str]:
    """Ссылки на фото из виджета поста; обложка видео — только если фото нет. То же правило у сайта: apps/admin/lib/contact.ts."""
    import re
    got = re.findall(EMBED_RE.format("photo_wrap"), html) or re.findall(EMBED_RE.format("(?:round)?video_thumb"), html)
    return list(dict.fromkeys(got))[:10]


def fetch_embeds(jobs: list[tuple[int, str, list[str]]], workers: int = 8) -> dict[int, list[str]]:
    """Фото постов групп через публичный виджет Telegram. jobs: [(listing_id, канал, [id сообщений с фото])] -> {id: [url, ...]}."""
    def one(job):
        lid, ch, mids = job
        urls: list[str] = []
        with httpx.Client(timeout=15, follow_redirects=True) as http:
            for mid in mids:
                try:
                    r = http.get(f"https://t.me/{ch}/{mid}", params={"embed": "1", "mode": "tme"})
                    if r.status_code == 200:
                        urls += embed_photos(r.text)
                except Exception:  # noqa: BLE001
                    pass
                if len(set(urls)) >= len(mids):  # виджет альбома уже отдал все фото
                    break
        return lid, list(dict.fromkeys(urls))[:10]
    with ThreadPoolExecutor(workers) as ex:
        return dict(ex.map(one, jobs))
