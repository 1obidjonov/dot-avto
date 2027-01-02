"""Паспорт машины: как менялась цена, продавали ли её раньше, сходится ли пробег, за сколько дней такие уходят.

Берём только уверенное: тот же номер продавца или то же фото. Остальные склейки (похожий текст, совпавшие цифры) в историю не идут:
чужая цена в истории машины хуже, чем пустая история.
"""
from collections import defaultdict
from datetime import datetime, timezone

from dotavto.photos import distance

DAY = 1440
STEP, STEP_USD = 0.01, 50   # мельче — округление и курс, а не решение продавца
FAR = 0.35                  # больше — опечатка, первый взнос или другая машина
GAP = 30 * DAY              # молчал дольше — это уже новая продажа
SHOW = 30 * DAY             # «подешевела» показываем месяц


def moved(a: float, b: float) -> bool:
    return abs(a - b) >= max(STEP_USD, STEP * max(a, b))


def chain(pts: list[tuple[int, float]], now_p: float) -> list[list[int]]:
    """(минута, цена) -> ступеньки цены. Последняя всегда равна нынешней цене, иначе истории нет."""
    pts = sorted((t, p) for t, p in pts if p and abs(p - now_p) <= FAR * max(p, now_p))
    out: list[list] = []
    for i, (t, p) in enumerate(pts):
        if i + 1 < len(pts) and pts[i + 1][0] - t < DAY and moved(p, pts[i + 1][1]):
            continue  # в один день в разных каналах стоят разные цены: это не снижение, верим последней
        if not out or moved(out[-1][1], p):
            out.append([t, p])
    if not out or moved(out[-1][1], now_p):
        return []
    out[-1][1] = now_p
    return [[t, round(p)] for t, p in out]


def drop(ch: list[list[int]], now: int) -> int | None:
    """На сколько подешевела: от последней вершины. Подняли и вернули назад — не скидка."""
    if len(ch) < 2 or now - ch[-1][0] > SHOW:
        return None
    cur, i = ch[-1][1], len(ch) - 1
    while i and ch[i - 1][1] > ch[i][1]:
        i -= 1
    return ch[i][1] - cur if i < len(ch) - 1 and all(p > cur for _, p in ch[:-1]) else None


def _photo(a, b) -> bool:
    return any(distance(x, y) <= 6 for x in a for y in b)


def passport(main: dict, rows: list[dict], now: int, now_p: float | None, now_km: int | None) -> dict:
    """main — нынешнее объявление, rows — все объявления этой машины, и снятые тоже: {t, p, km, ph, photos, src, off, edits}.
    -> hs ступеньки цены, dn снижение, bf прежняя продажа, kw другой пробег, fd с какого дня продаёт."""
    sure = [r for r in rows if r is main or r["ph"] and r["ph"] == main["ph"] or _photo(r["photos"], main["photos"])]
    own = [r for r in sure if r is main or (r["ph"] == main["ph"] if r["ph"] and main["ph"] else r["src"] == main["src"])]
    run, start = [], main["t"]
    for r in sorted(own, key=lambda r: -r["t"]):
        if start - r["t"] > GAP:
            break
        run.append(r)
        start = min(start, r["t"])
    out: dict = {"fd": start}
    if now_p:
        pts = []
        for r in run:
            first = r["edits"][0][1] if r["edits"] else r["p"]
            pts += [(r["t"], first), *((t, new) for t, _, new in r["edits"])]
        if len(ch := chain(pts, now_p)) > 1:
            out["hs"] = ch[-8:]
            if dn := drop(ch, now):
                out["dn"] = dn
    # эту машину уже продавали: то объявление давно снято, номер мог быть другим
    old = [r for r in sure if r not in run and (r in own or r["ph"] and main["ph"]) and r["off"] and start - r["t"] >= 14 * DAY]
    if old:
        r = max(old, key=lambda r: r["t"])
        out["bf"] = [r["t"], round(r["p"]) if r["p"] else None, r["km"]]
    if now_km:
        odd = [r for r in sure if r is not main and r["km"] and max(now_km * 1.1, now_km + 10_000) <= r["km"] <= now_km * 3]
        if odd:
            r = max(odd, key=lambda r: r["t"])
            out["kw"] = [r["t"], r["km"]]
    return out


def usual_days(cars: list[tuple[float, float, bool]], least: int = 20) -> tuple[int, int] | None:
    """За сколько дней уходит половина машин: (с какого дня видим, до какого, продана ли). Учитываем и тех, кто ещё висит
    (оценка Каплана — Мейера): если считать по одним проданным, срок выходит вдвое короче настоящего."""
    sold = sum(s for *_, s in cars)
    if sold < least:
        return None
    left, ends = 1.0, sorted({b for _, b, s in cars if s})
    for t in ends:
        risk = sum(a < t <= b for a, b, _ in cars)
        if risk < 10:
            continue  # слишком мало машин, чтобы судить по ним
        left *= 1 - sum(s and b == t for _, b, s in cars) / risk
        if left <= 0.5:
            return max(1, t), sold
    return None


def load(conn, ids: list[int], usd: float) -> dict[int, list[dict]]:
    """Все объявления этих машин. Суммы в сумах считаем по одному, сегодняшнему курсу: рост курса — не снижение цены."""
    rows = conn.execute("""
        SELECT l.vehicle_id, l.url, l.published_at, l.price_amount, l.price_currency, l.mileage_km, l.phone_hash, COALESCE(l.photo_hashes, '{}'),
               l.source_id, l.status, (SELECT jsonb_agg(jsonb_build_array(e.at, e.old->'price', e.new->'price') ORDER BY e.at) FROM listing_events e
                                       WHERE e.listing_id = l.id AND e.type = 'price_changed' AND e.new->>'by' = 'seller')
        FROM listings l WHERE l.vehicle_id = ANY(%s) AND l.published_at IS NOT NULL AND COALESCE(l.extra->>'removed_reason', '') <> 'not_listing'
        """, (ids,)).fetchall()
    out = defaultdict(list)
    for v, url, at, p, cur, km, ph, photos, src, st, ev in rows:
        k = 1 / usd if cur == "UZS" and usd else 1
        conv = lambda x, k=k: float(x) * k if x and 300 <= float(x) * k <= 500_000 else None  # noqa: E731
        out[v].append({"url": url, "t": int(at.timestamp() // 60), "p": conv(p), "km": km, "ph": ph, "photos": list(photos), "src": src, "off": st != "active",
                       "edits": [(int(datetime.fromisoformat(t).timestamp() // 60), conv(a), conv(b)) for t, a, b in ev or [] if conv(a) and conv(b)]})
    return out


def speed(conn) -> dict[str, list[int]]:
    """«марка|модель» -> [за сколько дней обычно уходит, по скольким проданным]. Машину видим не с первого дня: до этого она не в счёт."""
    from dotavto.catalog import clean_model
    rows = conn.execute("""
        SELECT mk.name, md.name, extract(epoch FROM min(l.first_seen_at) - min(l.published_at)) / 86400,
               extract(epoch FROM CASE WHEN bool_or(l.status = 'active') THEN now() ELSE max(l.removed_at) END - min(l.published_at)) / 86400,
               v.status = 'sold' AND bool_or(l.status = 'sold')
        FROM vehicles v JOIN listings l ON l.vehicle_id = v.id JOIN sources s ON s.id = l.source_id AND s.kind = 'telegram'
        JOIN catalog_makes mk ON mk.id = v.make_id JOIN catalog_models md ON md.id = v.model_id
        WHERE l.published_at > now() - interval '120 days' GROUP BY v.id, mk.name, md.name""").fetchall()
    by = defaultdict(list)
    for mk, md, a, b, s in rows:
        if b is not None and b > a:
            by[f"{mk}|{clean_model(mk, md)}"].append((max(0.0, float(a)), max(1, round(b)) if s else float(b), bool(s)))
    return {k: list(r) for k, v in sorted(by.items()) if "другая" not in k and (r := usual_days(v))}


def attach(conn, items: list[dict], usd: float) -> None:
    """Дописываем паспорт машинам экспорта."""
    now, rows = int(datetime.now(timezone.utc).timestamp() // 60), load(conn, [i["id"] for i in items], usd)
    phone: dict[int, str] = {}
    for it in items:
        xs = rows.get(it["id"], [])
        main = next((r for r in xs if r["url"] == it["url"]), None)
        if not main:
            continue
        got = passport(main, xs, now, None if it["x"].get("rs") else it["p"], it["km"])
        it["fd"] = datetime.fromtimestamp(got.pop("fd") * 60, timezone.utc).isoformat()
        it.update(got)
        if main["ph"]:
            phone[it["id"]] = main["ph"]
    sellers(items, phone)


def sellers(items: list[dict], phone: dict[int, str]) -> None:
    """Сколько машин продают с одного номера: sl — всего, so — остальные, свежие первыми. Сам номер и его код в файлы не идут."""
    by = defaultdict(list)
    for it in sorted(items, key=lambda i: i["d"] or "", reverse=True):
        if it["id"] in phone:
            by[phone[it["id"]]].append(it["id"])
    for it in items:
        if it["id"] in phone:
            ids = by[phone[it["id"]]]
            it["sl"], it["so"] = len(ids), [i for i in ids if i != it["id"]][:12]
