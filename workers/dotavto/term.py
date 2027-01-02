"""Сколько объявление модели живёт на площадке и когда оно уже забыто.

Площадка сама поднимает объявления, которые хозяин забыл снять, поэтому среди висящих смешаны живые и забытые. Забытые лежат ровным слоем:
им всё равно, сто дней или тысяча. Живые убывают: за каждый срок их становится вдвое меньше. Этот срок и ищем, по каждой модели отдельно.
Смотрим с 31-го дня: до этого объявления гаснут сами, продана машина или нет. Поэтому «обычно уходит» меньше месяца не бывает.
"""
import math
from collections import defaultdict

FROM, TO = 31, 1095        # возраст объявлений, по которому судим, дней
LEAST = 30                 # меньше объявлений — не судим
GRID = [5 * 1.08 ** i for i in range(62)]
FAR, FAR_TG = 10, 5        # забыто: висит в 10 раз дольше срока; срок из Telegram завышен (о продажах узнаём поздно), ему хватает пяти
YEAR = 365                 # раньше года не забыто ничего: проверить срок вторым источником можно не у всех моделей
LAST = (90, 180)           # не раньше и не позже этого — в конец каталога и вон из цен рынка: цена устарела


def half(ages: list[float]) -> tuple[float, float] | None:
    """(срок, его осторожная верхняя граница), дней. None — данных мало или по ним не понять."""
    xs = [a - FROM for a in ages if FROM <= a < TO]
    if len(xs) < LEAST:
        return None
    span, fits = TO - FROM, []
    for t in GRID:
        r = math.log(2) / t
        e = [r * span / (1 - math.exp(-r * span)) * math.exp(-r * a) for a in xs]  # во сколько раз вероятнее живое, чем забытое
        w = 0.5
        for _ in range(60):
            w, was = sum(w * v / (w * v + 1 - w) for v in e) / len(e), w
            if abs(w - was) < 1e-4:
                break
        fits.append((sum(math.log(w * v + 1 - w) for v in e), t))
    top, t = max(fits)
    hi = max(x for score, x in fits if score > top - 1.92)  # 95%
    return (t, hi) if hi <= 2 * t and hi < GRID[-1] else None


def terms(rows: list[dict], tg: dict[str, list[int]], now: int) -> dict[str, list[int]]:
    """«марка|модель» -> [обычно уходит за, с какого дня в конец каталога, с какого дня забыто]. Чего не знаем, того здесь нет: такие не убираем."""
    by = defaultdict(list)
    for r in rows:
        if r["src"] == "olx.uz" and r.get("fd") and "другая" not in r["md"].lower():
            by[f"{r['mk']}|{r['md']}"].append((now - r["fd"]) / 1440)
    out = {}
    for k, ages in sorted(by.items()):
        if h := half(ages):
            slow = tg.get(k, [0])[0]
            out[k] = [round(max(h[1], slow, FROM - 1)), round(min(max(2 * h[1], LAST[0]), LAST[1])), round(max(FAR * h[1], FAR_TG * slow, YEAR))]
    return out
