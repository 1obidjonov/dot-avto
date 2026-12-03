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
    def one(job):
        lid, urls = job
        out = []
        with httpx.Client(timeout=15, follow_redirects=True) as http:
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
