"""Склейка дублей: одна машина, выставленная в нескольких каналах и группах, — одна карточка (vehicle).

Признаки одной машины (любой из четырёх, при совместимых характеристиках):
  1. телефон: тот же phone_hash + тот же пробег (±5%) и цена в пределах 10% (без пробега — та же цена до 3% и тот же год; новые машины — нет);
  2. фото: перцептивный хэш любой пары фото на расстоянии ≤ 6 бит (баннеры каналов отсеиваются);
  3. текст: та же модель и год, цена в пределах 3%, тот же пробег или регион и похожий текст (Жаккар ≥ 0.6).
  4. продавец: на сайте тот же аккаунт, тот же цвет, пробег ±5% и цена в пределах 10% — выложил машину ещё раз с другими фото.
Несовместимы: разные марки/модели/годы, пробег отличается > 20%, цена > 35%,
у обоих есть фото и все пары явно разные (так не склеиваются одинаковые машины одного перекупщика).
"""
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from itertools import chain, combinations, product

from dotavto.photos import distance
from dotavto.text import norm

PHOTO_SAME, PHOTO_DIFF = 6, 14


@dataclass
class L:
    id: int
    make: int | None
    model: int | None
    other: bool            # «другая модель»: марка известна, модели нет
    year: int | None
    price: float | None
    km: int | None
    region: str | None
    phone: str | None
    photos: list[int] = field(default_factory=list)
    words: frozenset = frozenset()
    seller: str | None = None  # аккаунт продавца на сайте + цвет


_PROMO = re.compile(r"t\.me|@|obuna|kanal|канал|подпис|👇|guruh|группа|reklama|реклама", re.I)


def words(text: str) -> frozenset:
    from dotavto.details import seller_text  # без рекламы каналов и контактов — сравниваем только слова о машине
    lines = [ln for ln in seller_text(text).splitlines() if not _PROMO.search(ln)]
    return frozenset(w for w in norm(" ".join(lines)).split() if len(w) >= 3 and not w.isdigit() or len(w) >= 4)


def _rel(a, b) -> float:
    return abs(a - b) / max(a, b) if a and b else 0.0


def _photo_rel(a: L, b: L) -> int | None:
    """Минимальное расстояние между фото или None, если у кого-то фото нет."""
    if not a.photos or not b.photos:
        return None
    return min(distance(x, y) for x in a.photos for y in b.photos)


def compatible(a: L, b: L, pd: int | None) -> bool:
    if a.make is None or a.make != b.make:
        return False
    if a.model != b.model and not (a.other or b.other):
        return False
    if a.year and b.year and a.year != b.year:
        return False
    if _rel(a.price, b.price) > 0.35:
        return False
    strong_photo = pd is not None and pd <= PHOTO_SAME
    if not strong_photo and a.km and b.km and _rel(a.km, b.km) > 0.2:
        return False
    if pd is not None and pd > PHOTO_DIFF:
        return False  # у обоих фото, и они точно разные
    return True


def _phone_ok(a: L, b: L) -> bool:
    """Один телефон — ещё не одна машина: у перекупщиков и салонов на номере десятки похожих машин.
    Нужен тот же пробег (±5%) и цена в пределах 10%; без пробега у одного из двух — цена в пределах 3%.
    Новые машины (0 км) по телефону не склеиваем: у салона они одинаковые."""
    if a.km == 0 or b.km == 0:
        return False
    if a.km and b.km:
        return bool(a.year and b.year or a.price and b.price) and _rel(a.km, b.km) <= 0.05 and _rel(a.price, b.price) <= 0.10
    # «#Легковой MATIZ» с номером перекупщика — это любой его Matiz: чего не написали, то не совпало.
    return bool(a.year and a.year == b.year and a.price and b.price) and _rel(a.price, b.price) <= 0.03


def _exact(a: L, b: L) -> bool:
    """Всё совпадает точно: модель, год, пробег до километра, цена ±1%, регион."""
    return bool(a.model == b.model and a.year and a.year == b.year and a.km and a.km == b.km and a.price and b.price
                and _rel(a.price, b.price) <= 0.01 and a.region and a.region == b.region)


def same(a: L, b: L) -> str | None:
    pd = _photo_rel(a, b)
    if a.seller and a.seller == b.seller and a.year and a.km and b.km and compatible(a, b, None) and _phone_ok(a, b):
        return "seller"
    # точное совпадение всех цифр — одна машина, даже если каналы по-разному обрезали фото (отпечатки разошлись)
    if _exact(a, b) and compatible(a, b, None):
        j = len(a.words & b.words) / max(1, len(a.words | b.words))
        if j >= (0.25 if a.km % 50000 else 0.45):
            return "text"
    if not compatible(a, b, pd):
        return None
    if pd is not None and pd <= PHOTO_SAME:
        return "photo"
    if a.phone and a.phone == b.phone and _phone_ok(a, b):
        return "phone"
    if (a.model == b.model and a.year and a.year == b.year and a.price and b.price and _rel(a.price, b.price) <= 0.03
            and ((a.km and a.km == b.km) or (a.region and a.region == b.region))):
        j = len(a.words & b.words) / max(1, len(a.words | b.words))
        if j >= 0.6:
            return "text"
    return None


def banners(items: list[L]) -> set[int]:
    """Хэши, которые встречаются у разных машин (логотипы, заставки каналов) — фото не машины."""
    seen: dict[int, set] = defaultdict(set)
    for it in items:
        for h in it.photos:
            seen[h >> 40].add((it.make, it.model, it.year))  # верхние 24 бита как грубое ведро
    bad_buckets = {k for k, v in seen.items() if len(v) >= 4}
    return {h for it in items for h in it.photos if h >> 40 in bad_buckets}


def cluster(items: list[L]) -> tuple[list[list[int]], Counter]:
    """-> (кластеры как списки индексов, счётчик причин склейки)."""
    bad = banners(items)
    for it in items:
        it.photos = [h for h in it.photos if h not in bad]
    parent = list(range(len(items)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    why, years = Counter(), [it.year for it in items]  # год группы: пост без года не мостик между машинами разных лет
    # кандидаты: та же марка; внутри марки — блоки по году (год None сравниваем со всеми годами марки)
    by_make: dict[int, list[int]] = defaultdict(list)
    for i, it in enumerate(items):
        if it.make is not None:
            by_make[it.make].append(i)
    for idx in by_make.values():
        by_year: dict = defaultdict(list)
        for i in idx:
            by_year[items[i].year].append(i)
        nulls = by_year.pop(None, [])
        groups = [g + nulls for g in by_year.values()] or [nulls]
        for g in groups:
            # разные модели одной марки не склеиваются — сравниваем внутри модели; «другую модель» — со всеми
            by_model: dict = defaultdict(list)
            for i in g:
                by_model[None if items[i].other else items[i].model].append(i)
            other = by_model.pop(None, [])
            for h in [*by_model.values(), other]:
                for i, j in chain(combinations(h, 2), product(h, () if h is other else other)):
                    a, b = find(i), find(j)
                    if a == b or years[a] and years[b] and years[a] != years[b]:
                        continue
                    r = same(items[i], items[j])
                    if r:
                        parent[a] = b
                        years[b] = years[b] or years[a]
                        why[r] += 1
    out: dict[int, list[int]] = defaultdict(list)
    for i in range(len(items)):
        out[find(i)].append(i)
    return list(out.values()), why


def assign(conn, days: int = 180) -> dict:
    """Пересчитать кластеры за `days` дней и записать vehicle_id. Номер машины стабилен между запусками:
    кластер получает прежний vehicle_id большинства своих объявлений."""
    rows = conn.execute("""
        SELECT l.id, l.make_id, l.model_id, md.slug = 'other', l.year, l.price_usd, l.mileage_km, l.region, l.phone_hash,
               COALESCE(l.photo_hashes, '{}'), l.description, l.vehicle_id, l.status, l.published_at, l.removed_at,
               CASE WHEN l.extra->>'own' IS NOT NULL THEN l.source_id || ':' || (l.extra->>'own') || ':' || COALESCE(l.extra->'x'->>'cl', '') END,
               l.extra->>'say'
        FROM listings l LEFT JOIN catalog_models md ON md.id = l.model_id
        WHERE l.status IN ('active', 'sold') AND l.model_id IS NOT NULL AND l.published_at > now() - make_interval(days => %s)
        ORDER BY l.id""", (days,)).fetchall()
    from dotavto.rounds import heard, on_topic
    hs = [heard(r[16], r[4]) if r[16] and on_topic(r[16]) else {} for r in rows]  # год, цену и пробег могли назвать только в видео
    items = [L(r[0], r[1], r[2], bool(r[3]), r[4] or h.get("y"), float(r[5] or h.get("p") or 0) or None, r[6] if r[6] is not None else h.get("km"), r[7], r[8], list(r[9]),
               words(r[10]), r[15]) for r, h in zip(rows, hs)]
    clusters, why = cluster(items)
    clusters.sort(key=len, reverse=True)  # большие кластеры первыми забирают прежние номера
    taken, stats = set(), Counter()
    for cl in clusters:
        prev = Counter(rows[i][11] for i in cl if rows[i][11] is not None and rows[i][11] not in taken)
        members = [rows[i] for i in cl]
        active = [m for m in members if m[12] == "active"]
        sold_at = max((m[14] or m[13] for m in members if m[12] == "sold"), default=None)
        # продана, если нет активного объявления, выставленного после продажи
        status = "active" if active and (sold_at is None or max(m[13] for m in active) > sold_at) else "sold"
        prices = [float(m[5]) for m in (active or members) if m[5]]
        best = min(prices) if prices else None
        ref = members[0]
        if prev:
            vid = prev.most_common(1)[0][0]
            conn.execute("UPDATE vehicles SET make_id=%s, model_id=%s, year=%s, best_price_usd=%s, listings_count=%s, "
                         "status=%s, updated_at=now() WHERE id=%s", (ref[1], ref[2], ref[4], best, len(cl), status, vid))
        else:
            vid = conn.execute("INSERT INTO vehicles (make_id, model_id, year, best_price_usd, listings_count, status) "
                               "VALUES (%s,%s,%s,%s,%s,%s) RETURNING id", (ref[1], ref[2], ref[4], best, len(cl), status)).fetchone()[0]
            stats["new"] += 1
        taken.add(vid)
        ids = [m[0] for m in members if m[11] != vid]
        if ids:
            conn.execute("UPDATE listings SET vehicle_id=%s WHERE id = ANY(%s)", (vid, ids))
        stats["multi"] += len(cl) > 1
        stats["max"] = max(stats["max"], len(cl))
    stats.update({f"by_{k}": v for k, v in why.items()})
    stats["listings"], stats["vehicles"] = len(items), len(clusters)
    return dict(stats)

