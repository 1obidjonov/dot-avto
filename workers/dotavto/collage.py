"""Коллажи: продавцы склеивают несколько снимков машины в одну картинку. Находим «швы» — полосы-разделители
или прямые разрезы через всю картинку — и режем её на отдельные кадры (гильотиной, рекурсивно).
Результат — прямоугольники в долях исходного размера: сами фото не храним, витрина вырезает кадр при показе."""
import io

import numpy as np
from PIL import Image

SIDE = 360        # длинная сторона рабочей копии
FLAT = 7.0        # СКО цвета вдоль линии, ниже которого линия — однотонная (рамка, разделитель)
EDGE = 28.0       # перепад между соседними линиями пикселей, который считаем краем
SEAM = 0.8        # доля длины линии, на которой есть край, чтобы считать её разрезом
MIN = 0.16        # кадр не уже этой доли картинки
Rect = tuple[int, int, int, int]  # x, y, w, h в пикселях рабочей копии


def _load(data: bytes) -> np.ndarray:
    im = Image.open(io.BytesIO(data)).convert("RGB")
    im.thumbnail((SIDE, SIDE))
    return np.asarray(im, dtype=np.float32)


def _flat(a: np.ndarray, axis: int) -> np.ndarray:
    """Однотонные линии: axis=0 — столбцы, axis=1 — строки."""
    return a.std(axis=axis).max(axis=-1) < FLAT


def _trim(a: np.ndarray, r: Rect) -> Rect:
    """Снять однотонную рамку по краям."""
    x, y, w, h = r
    sub = a[y:y + h, x:x + w]
    cols, rows = np.where(~_flat(sub, 0))[0], np.where(~_flat(sub, 1))[0]
    if not len(cols) or not len(rows):
        return x, y, 0, 0
    return x + cols[0], y + rows[0], cols[-1] - cols[0] + 1, rows[-1] - rows[0] + 1


def _cuts(a: np.ndarray, r: Rect, axis: int, lim: int) -> list[tuple[int, int]]:
    """Разрезы поперёк оси: [(начало, конец)] промежутков, которые выкидываем (у шва без рамки — нулевой ширины)."""
    x, y, w, h = r
    sub = a[y:y + h, x:x + w]
    if axis == 1:  # горизонтальные разрезы — те же столбцы у транспонированной картинки
        sub = sub.transpose(1, 0, 2)
    n = sub.shape[1]
    flat = _flat(sub, 0)
    edge = (np.abs(np.diff(sub, axis=1)).max(axis=-1) > EDGE).mean(axis=0)  # для границы между i и i+1
    lo, hi = int(n * MIN), int(n * (1 - MIN))
    out: list[tuple[int, int]] = []
    i = lo
    while i < hi:
        if flat[i]:  # полоса-разделитель
            j = i
            while j < n and flat[j]:
                j += 1
            if j < hi + int(n * 0.05):
                out.append((i, j))
            i = j
        elif edge[i - 1] >= SEAM and edge[i - 1] >= edge[max(i - 3, 0):i + 2].max() \
                and min(abs(i / n - q) for q in (1 / 2, 1 / 3, 2 / 3, 1 / 4, 3 / 4)) < 0.025:  # прямой шов без рамки — только на ровной доле
            out.append((i, i))
            i += 3
        else:
            i += 1
    # кадры не тоньше MIN от исходника
    keep, prev = [], 0
    for s, e in out:
        if s - prev >= lim and n - e >= lim:
            keep.append((s, e))
            prev = e
    return keep


def _split(a: np.ndarray, r: Rect, lim: tuple[int, int], depth: int = 0) -> list[Rect]:
    r = _trim(a, r)
    if not r[2] or not r[3]:
        return []
    if depth >= 3:
        return [r]
    x, y, w, h = r
    for axis in (0, 1):
        cuts = _cuts(a, r, axis, lim[axis])
        if not cuts:
            continue
        out, prev = [], 0
        n = w if axis == 0 else h
        for s, e in [*cuts, (n, n)]:
            part = (x + prev, y, s - prev, h) if axis == 0 else (x, y + prev, w, s - prev)
            out += _split(a, part, lim, depth + 1)
            prev = e
        return out
    return [r]


def _detail(a: np.ndarray, p: Rect) -> float:
    """Насколько кусок «живой»: средний перепад яркости. У неба, стены, пустого фона он маленький."""
    x, y, w, h = p
    g = a[y:y + h, x:x + w].mean(axis=-1)
    return float(np.abs(np.diff(g, axis=0)).mean() + np.abs(np.diff(g, axis=1)).mean())


def frames(data: bytes) -> dict | None:
    """Кадры коллажа -> {"ar": ширина/высота, "w": ширина исходника в px, "r": [[x, y, w, h], ...] в долях} или None.
    Сомневаемся — не режем: лучше целый коллаж, чем кадр с одним небом."""
    try:
        im = Image.open(io.BytesIO(data))
        W0 = im.width
        a = _load(data)
    except Exception:  # noqa: BLE001 — битая картинка
        return None
    H, W = a.shape[:2]
    parts = _split(a, (0, 0, W, H), (int(W * MIN), int(H * MIN)))
    if len(parts) < 2 or any(not 0.45 <= p[2] / p[3] <= 2.4 for p in parts):
        return None
    det = [_detail(a, p) for p in parts]
    if min(det) < 2.5 or min(det) < 0.4 * float(np.median(det)):
        return None  # в одном из кусков пусто — скорее всего, разрезали обычное фото по горизонту
    return {"ar": round(W / H, 4), "w": W0,
            "r": [[round(x / W, 4), round(y / H, 4), round(w / W, 4), round(h / H, 4)] for x, y, w, h in parts]}
