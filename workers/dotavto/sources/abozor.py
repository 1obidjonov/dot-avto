"""A-bozor (a-bozor.uz): каталог частных объявлений. Страница каталога отдаёт 40 машин сразу со всеми полями.

Листать каталог `/ru/filter/...?page=N` сайт роботам разрешает (robots.txt), внутренний `/api/` — нет, туда не ходим.
Каталог обрывается на 250-й странице, поэтому полный обход идёт по маркам, а большая марка — по моделям.
Телефон продавца на сайте закрыт звёздочками; берём только тот, что продавец сам написал в описании, — и тот маской и хэшем.
"""
from __future__ import annotations

import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime

import httpx

from dotavto import catalog
from dotavto.sources import telegram as tg
from dotavto.text import norm

CODE = "a-bozor.uz"
BASE = "https://a-bozor.uz"
PARSER_VERSION = 1
SIZE, MAX_PAGE = 40, 250
WORKERS = 4

_CHUNK = re.compile(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', re.S)


def client() -> httpx.Client:
    return httpx.Client(headers={"User-Agent": tg.UA}, timeout=40, limits=httpx.Limits(max_connections=WORKERS))


def parse_page(html: str) -> tuple[dict[int, dict], int]:
    """Страница каталога или машины -> ({id: объявление}, сколько всего в этом разделе)."""
    flat = "".join(json.loads(f'"{x}"') for x in _CHUNK.findall(html))
    dec, out = json.JSONDecoder(), {}
    for m in re.finditer(r'\{"id":\d+,"is_top"', flat):
        try:
            o, _ = dec.raw_decode(flat, m.start())
            out[o["id"]] = o
        except (ValueError, KeyError):
            continue
    n = re.search(r'"data":\{"count":(\d+),', flat)
    return out, int(n[1]) if n else len(out)


def _get(http: httpx.Client, url: str, **kw) -> httpx.Response | None:
    for pause in (2, 6, 0):
        try:
            r = http.get(url, **kw)
            if r.status_code < 500 and r.status_code != 429:
                return r
        except httpx.HTTPError:
            pass
        time.sleep(pause)
    return None


def listing_page(http: httpx.Client, path: str, page: int) -> tuple[dict[int, dict], int] | None:
    r = _get(http, f"{BASE}/ru/filter/autos{path}?page={page}")
    return parse_page(r.text) if r is not None and r.status_code == 200 else None


def _locs(http: httpx.Client, url: str) -> list[str]:
    r = _get(http, url)
    return re.findall(r"<loc>([^<]+)</loc>", r.text) if r is not None and r.status_code == 200 else []


def live_ids(http: httpx.Client) -> set[int]:
    """Карта сайта: id всех открытых страниц. Пусто — карта не открылась целиком, по ней судить нельзя."""
    parts = [u for u in _locs(http, f"{BASE}/sitemap.xml") if "/auto/sitemap" in u]
    with ThreadPoolExecutor(WORKERS) as ex:
        got = list(ex.map(lambda u: _locs(http, u), parts))
    if not parts or not all(got):
        return set()
    return {int(m[1]) for us in got for u in us if "/ru/" not in u and (m := re.search(r"-(\d+)$", u))}


def recent(http: httpx.Client, seen: dict[str, datetime], limit: int = MAX_PAGE):
    """Новые и поднятые объявления, свежие первыми; две страницы подряд без изменений — дальше уже виденное."""
    idle = 0
    for n in range(1, limit + 1):
        got = listing_page(http, "", n)
        if not got or not got[0]:
            return
        yield list(got[0].values())
        fresh = [o for o in got[0].values() if seen.get(str(o["id"])) != datetime.fromisoformat(o["created_at"])]
        idle = 0 if fresh else idle + 1
        if idle >= 2:
            return


def everything(http: httpx.Client):
    """Полный обход: по маркам, у больших марок — по моделям."""
    def slugs(name: str, depth: int) -> list[str]:
        us = [u.split("/filter/autos", 1)[1] for u in _locs(http, f"{BASE}/sitemap/{name}.xml") if "/ru/" not in u and "/filter/autos/" in u]
        return list(dict.fromkeys(u for u in us if u.count("/") == depth))

    with ThreadPoolExecutor(WORKERS) as ex:
        def walk(paths: list[str]):
            first = list(ex.map(lambda p: (p, listing_page(http, p, 1)), paths))
            big = []
            rest = []
            for p, got in first:
                if not got or not got[0]:
                    continue
                yield list(got[0].values())
                pages = -(-got[1] // SIZE)
                if pages > MAX_PAGE and p.count("/") == 1:
                    big.append(p)  # целиком не листается — пойдём по моделям
                    continue
                rest += [(p, n) for n in range(2, min(pages, MAX_PAGE) + 1)]
            for got in ex.map(lambda a: listing_page(http, *a), rest):
                if got:
                    yield list(got[0].values())
            if big:
                models = slugs("brand-model", 2)
                yield from walk([m for m in models if any(m.startswith(f"{b}/") for b in big)])
        yield from walk(slugs("brand", 1))


def state(html: str, i: int) -> str | None:
    """Страница машины: active | expired (из каталога убрана, страница осталась) | None — не разобрали."""
    got = parse_page(html)[0]
    if i in got:
        return "active" if got[i].get("status") == "active" else "expired"
    return "expired" if got else None  # рядом видны похожие машины, а самой нет


def states(http: httpx.Client, ids: list[int]) -> dict[int, str]:
    """{id: active | expired | gone}. Не открылось или не разобрали — в ответе нет."""
    def one(i):
        r = _get(http, f"{BASE}/ru/auto/x-{i}", follow_redirects=True)
        if r is None:
            return i, None
        return i, "gone" if r.status_code in (404, 410) else state(r.text, i) if r.status_code == 200 else None
    with ThreadPoolExecutor(WORKERS) as ex:
        return {i: v for i, v in ex.map(one, ids) if v}


# ---------- объявление сайта -> наше ----------

FUEL = {"Бензин": "petrol", "Бензин-Метан": "methane_petrol", "Бензин-Пропан": "gas_petrol", "Газ": "gas_petrol", "Электр": "electric",
        "Электро": "electric", "Гибрид": "hybrid", "Дизель": "diesel", "Дизель-Метан": "diesel"}
GAS = {"Бензин-Метан": "метан", "Бензин-Пропан": "пропан", "Дизель-Метан": "метан"}
TRANS = {"Автомат": "automatic", "Вариатор": "automatic", "Робот": "automatic", "Типтроник": "automatic", "Механика": "manual"}
BODY = {"Седан": "седан", "Кроссовер": "кроссовер", "Внедорожник": "кроссовер", "Хэтчбек": "хэтчбек", "Лифтбек": "хэтчбек", "Фастбек": "хэтчбек",
        "Минивэн": "минивэн", "Микровэн": "минивэн", "Микроавтобус": "минивэн", "Универсал": "универсал", "Пикап": "пикап", "Купе": "купе",
        "Фургон": "фургон", "Изотермический": "фургон"}
DRIVE = {"полный": "полный", "передний": "передний", "задний": "задний"}
REGION = {"Ташкент (город)": "Ташкент", "Ташкентская область": "Ташкентская обл.", "Самаркандская область": "Самарканд", "Ферганская область": "Фергана",
          "Андижанская область": "Андижан", "Бухарская область": "Бухара", "Кашкадарьинская область": "Кашкадарья", "Наманганская область": "Наманган",
          "Джизакская область": "Джизак", "Сурхандарьинская область": "Сурхандарья", "Хорезмская область": "Хорезм", "Навоийская область": "Навои",
          "Сырдарьинская область": "Сырдарья", "Республика Каракалпакстан": "Каракалпакстан"}
COLOR = {"темно-серый": "серый", "перламутрово коричневый": "коричневый", "жёлто-зеленый": "зелёный", "жёлтый": "жёлтый", "голубой": "голубой"}
MAX_USD = 1_000_000  # «$» больше миллиона — это сумы, валюту выбрали не ту


def _name(x: dict | None) -> str | None:
    return ((x or {}).get("name") or "").strip() or None


# марка сайта -> марка справочника и слово перед моделью: «GAC Aion» «i60» — это GAC Aion I60
BRANDS = {"Lada (ВАЗ)": "Lada", "GAC Aion": "GAC Aion", "LiXiang": "Li Auto", "Seres Aito": "Aito", "Nevo": "Changan Nevo", "Forthing": "Dongfeng Forthing",
          "Ciimo (Dongfeng-Honda)": "Honda", "Jetta": "Volkswagen Jetta"}
_RENAME = [(re.compile(a), b) for a, b in [(r"^(\w+)-Класс", r"\1-Class"), (r"^(\d) серии", r"\1 Series"), (r"^21(21|31) \(4x4\)", "Niva"), (r"^Aeolus ", ""), 
                                           (r"^(Besturn|Bestune) ", ""), (r"\s*\((?:4x4|China|Eagle|[A-Z]\d+)\)", "")]]
# одна машина под разными марками: Nexia и Matiz у нас всегда Chevrolet
FAMILY = {"chevrolet", "daewoo", "ravon", "lada"}


def _model(brand: str, model: str, gen: str | None = None) -> tuple[str | None, str | None, str | None]:
    """-> (марка, модель, название не из справочника). Марка нам не известна — (None, None, None)."""
    if model == "Lacetti" and gen == "Gentra":
        model = "Gentra"  # на сайте Gentra — поколение Lacetti
    if brand == "FAW" and model.startswith(("Bestune", "Besturn")):
        brand = "Bestune"
    full, sub = BRANDS.get(brand, brand), ""
    make = catalog.brand(full)
    if not make:
        head, _, sub = full.partition(" ")
        make = catalog.brand(head)
    if not make:
        return None, None, None
    for a, b in _RENAME:
        model = a.sub(b, model)
    model = f"{sub} {model}".strip()
    r = catalog.match_model(f"{full} {model}")
    if r and (r[0] == make or {r[0], make} <= FAMILY):
        return r[0], r[1], None
    return make, re.sub(r"[^a-z0-9.]+", "-", norm(model)).strip("-") or "other", model


def extract(o: dict) -> dict | None:
    c = o.get("core_car") or {}
    brand, model = _name(c.get("brand")), _name(c.get("car_model"))
    year, price = c.get("year"), o.get("price")
    if not brand or not model or o.get("status") != "active" or o.get("cip_price"):
        return None  # cip_price — цена до таможни: рядом с рыночными она вводит в заблуждение
    make, slug, name = _model(brand, model, _name(c.get("generation")))
    if not make:
        return None
    if not (1950 <= (year or 0) <= date.today().year + 1):
        year = None
    km = c.get("mileage")
    if km is not None:
        if year and year <= 2022 and 0 < km < 1000:
            km *= 1000  # «200» у машины 2010 года — это тысячи
        if not 0 <= km <= 1_000_000 or km == 0 and c.get("used_car"):
            km = None
    cur = (o.get("currency") or "usd").upper()
    if cur == "USD" and price and price > MAX_USD:
        cur = "UZS"
    text = (c.get("description") or "").strip()
    phones = tg.PHONE_RE.findall(text)
    photos = [p for p in c.get("photos") or [] if p.get("url") and "default_car" not in p["url"]][:10]
    fuel, trim = _name(c.get("fuel_type")), _name(c.get("position"))
    from dotavto.details import _color
    color = (_name(c.get("color")) or "").lower()
    if trim and norm(trim) == norm(model):
        trim = None
    x = {"cl": COLOR.get(color) or _color(color) or color, "body": BODY.get(_name(c.get("body_type")) or ""), "gas": GAS.get(fuel or ""),
         "drive": DRIVE.get((_name(c.get("drive_unit")) or "").lower()), "pos": trim,
         "posn": int(trim[0]) if trim and re.match(r"[1-5](\s|$)", trim) else None,
         "kredit": 1 if o.get("is_abozor_nasiya") or o.get("per_month_price") or o.get("is_available_for_rent_to_own") else None}
    title = catalog.display_name(make, slug, name)
    return {
        "external_id": str(o["id"]),
        "url": f"{BASE}/ru/auto/x-{o['id']}",
        "published_at": datetime.fromisoformat(o["created_at"]),
        "title": f"{title} {year}" if year else title,
        "description": text if tg.store_contacts() else tg.mask_contacts(text),
        "contacts": {"phones": phones} if tg.store_contacts() and phones else None,
        "price_amount": price or None, "price_currency": cur if price else None, "price_note": None,
        "make": make, "model": slug, "model_name": name, "raw_model": f"{brand} {model}"[:120],
        "year": year, "mileage_km": km, "engine_l": None,
        "fuel": FUEL.get(fuel or ""), "transmission": TRANS.get(_name(c.get("transmission")) or ""), "paint": None,
        "region": REGION.get(_name(o.get("region")) or ""), "city": None, "phone_hash": tg.phone_hash(phones[0]) if phones else None,
        "photos": [p["url"] for p in photos],
        "parser_version": PARSER_VERSION, "parse_confidence": 1.0,
        "extra": {"own": (o.get("owner") or {}).get("id"), "x": {k: v for k, v in x.items() if v}, "th": [p.get("thumbnail") or p["url"] for p in photos[:1]]},
    }
