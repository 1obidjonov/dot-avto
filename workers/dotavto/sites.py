"""OLX и A-bozor: только факты о машине и ссылка на исходное объявление.

Берём то, что сайт показывает любому гостю прямо в списке: марка, модель, год, пробег, цена, город, коробка, топливо, цвет, дата.
Фото, текст, имя и телефон продавца не читаем и нигде не сохраняем: за ними человек переходит на сам сайт.
Нагрузка: один запрос за раз с паузой, страницы машин не открываем, каждый раз дочитываем только новое.
Ходим туда, куда пускает robots.txt. Сайт ответил отказом (403, 429) — в этот раз больше не спрашиваем и ничего не обходим.
Avtoelon отвечает гостям только из Узбекистана, его подключим на своём сервере.

Всё лежит отдельно от базы Telegram: состояние в одном файле (кэш Actions), на сайт идёт data/sites.json.
"""
from __future__ import annotations

import argparse
import gzip
import json
import re
import time
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

import httpx

from dotavto import catalog, history
from dotavto.term import terms
from dotavto.text import norm

UA = "Mozilla/5.0 (compatible; AvtoFactsBot/1.0)"
FULL_DAYS = 3      # раз в столько дней раздел читаем целиком: так видно проданное и правки цены
KEEP_DAYS = 30     # не встречали дольше — убираем
PAUSE = 1.6
# номера на сайте: у каждой площадки свой кусок ниже миллиарда (с него начинаются объявления, поданные у нас)
BASE_ID = {"olx.uz": 100_000_000, "a-bozor.uz": 800_000_000}


class Stop(Exception):
    """Площадка попросила подождать или перестала отвечать."""


class Web:
    def __init__(self, pause: float = PAUSE):
        self.http = httpx.Client(headers={"User-Agent": UA, "Accept-Language": "ru"}, timeout=40, follow_redirects=True)
        self.pause, self.last, self.n, self.bad = pause, 0.0, 0, 0

    def get(self, url: str) -> str | None:
        for wait in (15, 0):
            time.sleep(max(0.0, self.last + self.pause - time.monotonic()))
            self.n += 1
            try:
                r = self.http.get(url)
                self.last = time.monotonic()
                if r.status_code == 200:
                    self.bad = 0
                    return r.text
                if r.status_code in (401, 403, 429, 451):
                    raise Stop(f"{r.status_code} {url}")
                if r.status_code < 500:
                    return None
            except httpx.HTTPError:
                self.last = time.monotonic()
            time.sleep(wait)
        self.bad += 1
        if self.bad >= 3:
            raise Stop(f"не отвечает: {url}")
        return None


# ---------- общее: слова площадки -> наши ----------

REGION = {"Ташкент (город)": "Ташкент", "Ташкентская область": "Ташкентская обл.", "Самаркандская область": "Самарканд", "Ферганская область": "Фергана",
          "Андижанская область": "Андижан", "Бухарская область": "Бухара", "Кашкадарьинская область": "Кашкадарья", "Наманганская область": "Наманган",
          "Джизакская область": "Джизак", "Сурхандарьинская область": "Сурхандарья", "Хорезмская область": "Хорезм", "Навоийская область": "Навои",
          "Сырдарьинская область": "Сырдарья", "Республика Каракалпакстан": "Каракалпакстан", "Каракалпакстан": "Каракалпакстан", "Ташкент": "Ташкент"}
COLOR = {"темно-серый": "серый", "перламутрово коричневый": "коричневый", "жёлто-зеленый": "зелёный", "жёлтый": "жёлтый", "голубой": "голубой",
         "асфальт": "мокрый асфальт", "черный": "чёрный", "желтый": "жёлтый", "зеленый": "зелёный", "другой": None}
BODY = {"Седан": "седан", "Кроссовер": "кроссовер", "Внедорожник": "кроссовер", "Хэтчбек": "хэтчбек", "Лифтбек": "хэтчбек", "Фастбек": "хэтчбек",
        "Минивэн": "минивэн", "Микровэн": "минивэн", "Микроавтобус": "минивэн", "Универсал": "универсал", "Пикап": "пикап", "Купе": "купе",
        "Фургон": "фургон", "Изотермический": "фургон"}
DRIVE = {"полный": "полный", "передний": "передний", "задний": "задний"}
# марка площадки -> марка справочника и слово перед моделью: «GAC Aion» «i60» — это GAC Aion I60
BRANDS = {"Lada (ВАЗ)": "Lada", "LiXiang": "Li Auto", "Li": "Li Auto", "Seres Aito": "Aito", "Nevo": "Changan Nevo", "Forthing": "Dongfeng Forthing",
          "Ciimo (Dongfeng-Honda)": "Honda", "Jetta": "Volkswagen Jetta"}
_RENAME = [(re.compile(a), b) for a, b in [(r"^(\w+)-Класс", r"\1-Class"), (r"^(\d) серии", r"\1 Series"), (r"^21(21|31) \(4x4\)", "Niva"), (r"^Aeolus ", ""),
                                           (r"^(Besturn|Bestune) ", ""), (r"\s*\((?:4x4|China|Eagle|[A-Z]\d+)\)", "")]]
# одна машина под разными марками: Nexia и Matiz у нас всегда Chevrolet
FAMILY = {"chevrolet", "daewoo", "ravon", "lada"}
OTHER = "другая модель"


def model(brand: str, name: str, gen: str | None = None, year: int | None = None) -> tuple[str, str] | None:
    """-> (марка, модель) так, как они написаны у нас. Марку не знаем — None."""
    gen = (gen or "").strip()
    if name in ("Lacetti / Gentra", "Lacetti") and "Gentra" in (gen, name.split(" / ")[-1]):
        # Gentra выпускают с 2013 года; поколение написано не у всех
        name = gen if gen in ("Gentra", "Lacetti") else "Gentra" if (year or 0) >= 2014 else "Lacetti"
    if name == "Nexia" and not gen and year:
        gen = "Nexia 3" if year >= 2016 else "Nexia 2"
    if brand == "FAW" and name.startswith(("Bestune", "Besturn")):
        brand = "Bestune"
    full, sub = BRANDS.get(brand, brand), ""
    make = catalog.brand(full)
    if not make:
        head, _, sub = full.partition(" ")
        make = catalog.brand(head)
    if not make:
        return None
    for a, b in _RENAME:
        name = a.sub(b, name)
    name = f"{sub} {name}".strip()
    # поколение уточняет модель: «Nexia» + «Nexia 3»
    for s in ([gen] if gen and norm(name).split(" ")[0] in norm(gen) else []) + [name]:
        r = catalog.match_model(f"{full} {s}")
        if r and (r[0] == make or {r[0], make} <= FAMILY):
            mk, known = catalog._models()[1][r[0]]
            return mk, known[r[1]]
    mk = catalog._models()[1][make][0]
    return mk, OTHER if not name or name.startswith("Друг") else catalog.clean_model(mk, name) or OTHER


def color(s: str | None) -> str | None:
    from dotavto.details import _color
    s = (s or "").strip().lower()
    return COLOR[s] if s in COLOR else (_color(s) or s or None)


def fact(brand, name, gen, year, km, price, **kw) -> dict | None:
    """Проверяем числа и собираем запись. Ничего, кроме полей ниже, дальше не идёт."""
    if not brand or not name or not price or not 300 <= price <= 500_000:
        return None
    if not (1950 <= (year or 0) <= date.today().year + 1):
        year = None
    got = model(brand, name, gen, year)
    if not got:
        return None
    if km is not None:
        if year and year <= 2022 and 0 < km < 1000:
            km *= 1000  # «200» у машины 2010 года — это тысячи
        if not 0 <= km <= 1_000_000 or km == 0 and year and year < date.today().year:
            km = None
    return {k: v for k, v in {"mk": got[0], "md": got[1], "y": year, "km": km, "p": price, **kw}.items() if v is not None}


mins = lambda iso: int(datetime.fromisoformat(iso).timestamp() // 60)  # noqa: E731


# ---------- OLX ----------

class Olx:
    code, root, pages = "olx.uz", "https://www.olx.uz/transport/legkovye-avtomobili/", 25
    _STATE = re.compile(r'__PRERENDERED_STATE__\s*=\s*("(?:[^"\\]|\\.)*")')
    FUEL = {"Бензин": "petrol", "Газ/Бензин": "gas_petrol", "Газ": "gas_petrol", "Электро": "electric", "Электричество": "electric", "Гибрид": "hybrid",
            "Гибридный": "hybrid", "Дизель": "diesel"}

    def __init__(self, usd: float, st: dict):
        self.usd, self.rate, self.st = usd, st.get("rate") or usd, st

    def price(self, page: list[float]) -> None:
        """Сайт показывает суммы в сумах по своему курсу. Находим его: при верном курсе почти все цены — круглые доллары."""
        score = lambda r: sum(abs(v / r / 50 - round(v / r / 50)) < 0.002 for v in page)  # noqa: E731
        if len(page) < 10 or score(self.rate) >= 0.5 * len(page):
            return
        # курс площадки уже знаем — ищем рядом с ним: чужой курс на одной странице выглядел бы как общее снижение цен
        base, wide = (self.st["rate"], 200_000) if self.st.get("rate") else (self.usd, 50_000)
        best = max((base * (1 + (i - 3000) / wide) for i in range(6000)), key=score)
        if score(best) >= 0.5 * len(page):
            # уточняем: шаг перебора грубее точности курса
            self.rate = max((best * (1 + i / 1e6) for i in range(-25, 26)), key=lambda r: -sum(min(abs(v / r / 50 - round(v / r / 50)), 0.01) for v in page))
            self.st["rate"] = self.rate

    def read(self, html: str) -> tuple[list[dict], int, int] | None:
        """-> (объявления, сколько всего, сколько страниц)"""
        m = self._STATE.search(html)
        if not m:
            return None
        d = json.loads(json.loads(m[1]))
        cats, L = d["categories"]["list"], d["listing"]["listing"]
        # номера соседних марок: по ним собираем разделы
        top = next((c for c in cats.values() if c.get("path") == "transport/legkovye-avtomobili"), None)
        if top:
            n = d["categories"]["counts"]
            self.st["brands"] = {cats[str(k)]["label"]: int(n.get(str(k)) or 0) for k in top["children"] if str(k) in cats} or self.st.get("brands", {})
        sums = [v for a in L["ads"] if (v := ((a.get("price") or {}).get("regularPrice") or {}).get("value"))]
        self.price(sums)
        n = L.get("visibleElements") or L["totalElements"]  # показывает не больше 1000, но честно пишет, сколько всего
        return [self.ad(a, cats) for a in L["ads"]], n, -(-n // 40) if n > 1000 else L["totalPages"]

    def ad(self, a: dict, cats: dict) -> dict:
        p = {x["key"]: str(x.get("value") or "").strip() for x in a.get("params") or []}
        cat, loc = cats.get(str(a["category"]["id"])) or {}, a.get("location") or {}
        rp = (a.get("price") or {}).get("regularPrice") or {}
        terms = {x.strip() for x in p.get("terms_of_sale", "").split(",")} - {""}
        row = {"id": a["id"], "w": [cat.get("label"), loc.get("regionNormalizedName"), loc.get("cityNormalizedName")], "top": a.get("searchReason") == "promoted",
               "d": mins(a["lastRefreshTime"]), "ok": None}
        # аренда и «только рассрочка» — это не цена машины
        if a.get("status") != "active" or not rp.get("value") or terms and "Простая продажа" not in terms or re.search(r"взнос|boshlang|аренд|arenda|ijara", a["title"], re.I):
            return row
        v = rp["value"]
        usd = v if rp.get("currencyCode") == "USD" else v / self.rate
        num = lambda k: int(x) if (x := re.sub(r"\D", "", p.get(k, ""))) else None  # noqa: E731
        cc = num("motor_engine_size")
        drv, fuel = p.get("drive_type", "").lower(), p.get("fuel_type")
        row["raw"] = v
        reg = "Ташкент" if loc.get("cityName") == "Ташкент" else REGION.get((loc.get("regionName") or "").strip())  # город у OLX внутри области; у трёх областей пробел на конце
        row["ok"] = fact(cat.get("name"), p.get("model") or "Другая", p.get("generation_by_model"), num("motor_year"), num("motor_mileage"), round(usd / 10) * 10,
                         f=self.FUEL.get(fuel or ""), tr="manual" if p.get("transmission_type", "").startswith("Механ") else "automatic" if p.get("transmission_type") else None,
                         e=round(cc / 1000, 1) if cc and 600 <= cc <= 8000 and fuel not in ("Электро", "Электричество") else None, cl=color(p.get("color")), dr=DRIVE.get(drv), b=BODY.get(p.get("car_body", "")),
                         rg=reg, ct=loc.get("cityName") if loc.get("cityName") and loc.get("cityName") != reg else None,
                         kr=1 if terms & {"Кредит", "Рассрочка", "Лизинг"} else None, ob=1 if "Возможен обмен" in terms else None,
                         d=row["d"], fd=mins(a["createdTime"]))
        return row

    def sections(self) -> list[str]:
        """Марки; большая марка — по областям, а где и область не помещается в 25 страниц — ещё и по городам."""
        b = self.st.get("brands") or {}
        regs = Counter(w[1] for w in self.st.get("places", []) if w[1])
        out = []
        for label, n in b.items():
            if not n:
                continue
            if n <= 950 or not regs:
                out.append(label)
                continue
            for r in regs:
                out.append(f"{label}/{r}")
                if f"{label}/{r}" in self.st.get("full", []):
                    out += [f"{label}/{w[2]}" for w in self.st["places"] if w[1] == r and w[2]]
        return out

    def url(self, key: str, page: int) -> str:
        return f"{self.root}{key + '/' if key else ''}{f'?page={page}' if page > 1 else ''}"

    @staticmethod
    def match(key: str):
        label, _, place = key.partition("/")
        return lambda w: (not key or w[0] == label) and (not place or place in w[1:])


# ---------- A-bozor ----------

class Abozor:
    code, root, pages, pause = "a-bozor.uz", "https://a-bozor.uz", 250, 4.0  # после 300 страниц с обычной паузой ответили «слишком часто»
    _CHUNK = re.compile(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', re.S)
    FUEL = {"Бензин": "petrol", "Бензин-Метан": "methane_petrol", "Бензин-Пропан": "gas_petrol", "Газ": "gas_petrol", "Электр": "electric",
            "Электро": "electric", "Гибрид": "hybrid", "Дизель": "diesel", "Дизель-Метан": "diesel"}
    GAS = {"Бензин-Метан": "метан", "Бензин-Пропан": "пропан", "Дизель-Метан": "метан"}
    TRANS = {"Автомат": "automatic", "Вариатор": "automatic", "Робот": "automatic", "Типтроник": "automatic", "Механика": "manual"}

    def __init__(self, usd: float, st: dict):
        self.usd, self.st = usd, st

    def read(self, html: str) -> tuple[list[dict], int, int] | None:
        flat = "".join(json.loads(f'"{x}"') for x in self._CHUNK.findall(html))
        dec, out = json.JSONDecoder(), {}
        for m in re.finditer(r'\{"id":\d+,"is_top"', flat):
            try:
                o, _ = dec.raw_decode(flat, m.start())
                out[o["id"]] = self.ad(o)
            except (ValueError, KeyError):
                continue
        n = re.search(r'"data":\{"count":(\d+),', flat)
        if not n:
            return None
        return list(out.values()), int(n[1]), -(-int(n[1]) // 40)

    def ad(self, o: dict) -> dict:
        c = o.get("core_car") or {}
        nm = lambda x: ((x or {}).get("name") or "").strip() or None  # noqa: E731
        brand, mdl, fuel, pos = nm(c.get("brand")), nm(c.get("car_model")), nm(c.get("fuel_type")), nm(c.get("position"))
        row = {"id": o["id"], "w": [brand, mdl], "top": bool(o.get("is_top")), "d": mins(o["created_at"]), "ok": None}
        price = o.get("price")
        if o.get("status") != "active" or o.get("cip_price") or not price:
            return row  # cip_price — цена до таможни: рядом с рыночными она вводит в заблуждение
        row["raw"] = price
        if (o.get("currency") or "usd") == "uzs" or price > 1_000_000:
            price = price / self.usd
        row["ok"] = fact(brand, mdl, nm(c.get("generation")), c.get("year"), c.get("mileage"), round(price / 10) * 10,
                         f=self.FUEL.get(fuel or ""), gs=self.GAS.get(fuel or ""), tr=self.TRANS.get(nm(c.get("transmission")) or ""), cl=color(nm(c.get("color"))),
                         dr=DRIVE.get((nm(c.get("drive_unit")) or "").lower()), b=BODY.get(nm(c.get("body_type")) or ""), rg=REGION.get(nm(o.get("region")) or ""),
                         ps=int(pos[0]) if pos and re.match(r"[1-4](\s|$)", pos) else None,
                         kr=1 if o.get("is_abozor_nasiya") or o.get("per_month_price") else None, d=row["d"], fd=row["d"])
        return row

    def sections(self) -> list[str]:
        """Все новые сразу, остальное — по маркам; Chevrolet длиннее 250 страниц, он по моделям."""
        b, m = self.st.get("brand") or [], self.st.get("model") or []
        big = set(self.st.get("full", []))
        return [""] + [x for k in b for x in ([y for y in m if y.startswith(f"{k}/")] if k in big else [k])]

    def prepare(self, web: Web) -> None:
        if time.time() - self.st.get("map_at", 0) < 7 * 86400:
            return
        for k, f, depth in (("brand", "brand", 1), ("model", "brand-model", 2)):
            us = re.findall(r"<loc>[^<]*/filter/autos/([^<?]+)</loc>", web.get(f"{self.root}/sitemap/{f}.xml") or "")
            if got := list(dict.fromkeys(u.strip("/") for u in us if u.strip("/").count("/") == depth - 1)):
                self.st[k] = got
        self.st["map_at"] = int(time.time())

    def url(self, key: str, page: int) -> str:
        return f"{self.root}/ru/filter/autos{'/' + key if key else ''}?page={page}"

    def match(self, key: str, seen: list[dict] = ()):
        if not key:
            return lambda w: True
        n = key.count("/") + 1
        names = Counter(tuple(r["w"][:n]) for r in seen).most_common(1)
        return lambda w: bool(names) and tuple(w[:n]) == names[0][0]


# ---------- обход ----------

def walk(site, web: Web, ads: dict, key: str, since: int, c: Counter, end: float) -> bool | None:
    """Раздел от свежих к старым, пока не дойдём до виденного. True — прочитали до конца, None — страница не открылась или вышло время."""
    start, seen, low, page, total = int(time.time() // 60), {}, 1 << 40, 1, 0
    while True:
        if time.time() > end:
            return None
        html = web.get(site.url(key, page))
        got = site.read(html) if html else None
        if got is None:
            return None
        rows, total, last = got
        if site.code == "a-bozor.uz" and not since and last > 50 and key and "/" not in key:
            site.st.setdefault("full", []).append(key)  # большая марка: сразу по моделям, чтобы остановка на полпути не стоила всего прочитанного
            return None
        for r in rows:
            seen[r["id"]] = r
        own = [r["d"] for r in rows if not r["top"]]
        if own:
            low = min(low, min(own))
        if page >= min(last, site.pages) or not rows or since and (not own or max(own) < since):
            break
        page += 1
    done = page >= last
    if last > site.pages and key and key not in site.st.setdefault("full", []):
        site.st["full"].append(key)  # не помещается: дальше пойдём мельче
    ok = (site.match(key, list(seen.values())) if site.code == "a-bozor.uz" else site.match(key))
    for i, r in seen.items():
        k = str(i)
        if not r["ok"]:
            c["skip"] += 1
            ads.pop(k, None)
            continue
        c["new" if k not in ads else "same"] += 1
        # A-bozor говорит только, когда объявление подняли: первой датой остаётся та, с которой мы его увидели
        was, new = ads.get(k), r["ok"]
        # v — сумма, как её написал сайт: курс пересчёта меняется, и без неё смена курса выглядела бы как новая цена у всех сразу
        known = was and "v" in was
        h, v = (was.get("h") or [[was["fd"], was["p"]]], was["v"]) if known else ([], r["raw"])
        if h and history.moved(h[-1][1], new["p"]) and history.moved(v, r["raw"]):
            h, v = [*h, [start, new["p"]]][-12:], r["raw"]
        ads[k] = new | {"fd": min(new["fd"], (was or new)["fd"]), "w": r["w"], "z": start, "v": v} | ({"h": h} if len(h) > 1 or h and h[0][1] != new["p"] else {})
    # было у нас, должно было встретиться и не встретилось — сняли
    if not done or len(seen) >= 0.8 * total:
        for k in [k for k, x in ads.items() if x["z"] < start and ok(x["w"]) and (done or x["d"] > low)]:
            del ads[k]
            c["off"] += 1
    return done


def collect(site, ads: dict, st: dict, minutes: float) -> Counter:
    web, c, t0 = Web(getattr(site, "pause", PAUSE)), Counter(), time.time()
    at = st.setdefault("at", {})      # раздел -> [когда смотрели, когда читали целиком]
    now = int(t0 // 60)
    try:
        if hasattr(site, "prepare"):
            site.prepare(web)
        if site.code == "olx.uz" and not st.get("places"):
            for key in ("", "chevrolet"):  # первый запуск: узнаём марки и области
                for page in range(1, 9):
                    got = site.read(web.get(site.url(key, page)) or "")
                    st["places"] = [list(x) for x in {tuple(w) for w in st.get("places", [])} | {(None, *r["w"][1:]) for r in (got or [[]])[0]}]
        skip = set()
        while time.time() - t0 < minutes * 60:
            todo = [k for k in site.sections() if k not in skip and now - at.get(k, [0, 0])[0] > 120]
            if not todo:
                break
            key = min(todo, key=lambda k: at.get(k, [0, 0])[0])
            last, full = at.get(key, [0, 0])
            whole = now - full > FULL_DAYS * 1440 and key != ""
            if not whole and site.code == "a-bozor.uz" and key:
                skip.add(key)  # новое приходит общим списком, по маркам — только полный обход
                continue
            r = walk(site, web, ads, key, 0 if whole else max(now - 1440, last - 30), c, t0 + minutes * 60)
            skip.add(key)
            if r is not None:
                at[key] = [now, now if whole else full]
                c["sections"] += 1
    except Stop as e:
        print(f"  {site.code}: остановились — {e}")
        c["stop"] += 1
    if site.code == "olx.uz":
        st["places"] = [list(x) for x in {tuple(w) for w in st.get("places", [])} | {(None, *x["w"][1:]) for x in ads.values() if x["w"][1]}]
    for k in [k for k, x in ads.items() if now - x["z"] > KEEP_DAYS * 1440 or now - x["d"] > 45 * 1440]:
        del ads[k]
        c["old"] += 1
    c["req"] = web.n
    print(f"{site.code}: машин {len(ads)}, {dict(c)}, {time.time() - t0:.0f} с")
    return c


# ---------- на сайт ----------

def unpack(d: dict) -> list[dict]:
    cols = {k: (v if isinstance(v, list) else [v["v"][i] for i in v["i"]]) for k, v in d["cols"].items()}
    return [{k: v[i] for k, v in cols.items()} for i in range(d["n"])]


def twin(c: dict) -> tuple | None:
    """Одна машина на двух площадках: тот же неровный пробег. Ровный бывает у многих, тогда должны сойтись ещё цена, цвет и место."""
    km = c.get("km")
    if not km or not c.get("y") or c["md"] == OTHER or not c.get("p"):
        return None
    k = (c["mk"], c["md"], c["y"], km)
    return k if km % 1000 else (*k, round(c["p"] / 50), c["cl"], c["rg"], c.get("ct")) if c.get("cl") and c.get("rg") else None


def build(state: dict, feed: list[dict], days: dict | None = None) -> dict:
    """Лента площадок без машин, которые уже есть у нас из Telegram: к тем добавляем ссылку."""
    slug = {"andizhanskaya-oblast": "Андижан", "namanganskaya-oblast": "Наманган", "dzhizakskaya-oblast": "Джизак"}  # собранное до правки с пробелом
    rows = [{k: v for k, v in x.items() if k not in ("w", "z", "v")} | {"rg": x.get("rg") or slug.get((x.get("w") or [None, None])[1])} | {"id": BASE_ID[s] + int(i), "src": s} for s in BASE_ID for i, x in state["ads"].get(s, {}).items()]
    # история, записанная до того, как стали сверять сумму сайта: 2 января обход начался с чужим курсом, и цены «выросли» на 4%
    for r, x in zip(rows, (x for s in BASE_ID for x in state["ads"].get(s, {}).values())):
        if "v" not in x and (h := r.pop("h", None)):
            r["p"] = h[0][1]
    bodies: dict = defaultdict(Counter)
    hist, now = {}, int(time.time() // 60)
    for r in rows:
        if len(ch := history.chain(r.pop("h", []), r["p"])) > 1:
            hist[r["id"]], r["dn"] = ch[-8:], history.drop(ch, now)
    for r in rows:
        if b := r.pop("b", None):
            bodies[f"{r['mk']}|{r['md']}"][b] += 3 if r["src"] == "a-bozor.uz" else 1  # на OLX кузов часто выбирают наугад
    home = {t: c for c in feed if not c.get("rs") and (t := twin(c))}
    also, keep = defaultdict(list), []
    for r in sorted(rows, key=lambda r: -r["d"]):
        t = twin(r)
        h = home.get(t) if t else None
        if h and h["id"] != r["id"] and h["src"] != r["src"] and abs(h["p"] - r["p"]) <= 0.15 * max(h["p"], r["p"]):
            also[h["id"]].append([r["id"], r["p"], r["d"]])
            continue
        if t:
            home[t] = r
        keep.append(r)
    keep.sort(key=lambda r: r["id"])  # порядок не меняется от раза к разу: в истории репозитория хранится только разница
    return {"items": keep, "life": terms(rows, days or {}, now), "also": also, "hist": {r["id"]: hist[r["id"]] for r in keep if r["id"] in hist}, "body": {k: v.most_common(1)[0][0] for k, v in sorted(bodies.items())}}


def write(out: Path, x: dict) -> None:
    from dotavto.cli import _pack
    items = [{k: r.get(k) for k in ("id", "src", "mk", "md", "y", "km", "p", "f", "tr", "e", "rg", "ct", "cl", "dr", "gs", "ps", "kr", "ob", "dn")}
             | {k: datetime.fromtimestamp(r[k] * 60).astimezone().isoformat() for k in ("d", "fd")} for r in x["items"]]
    from datetime import timezone
    d = {"updated": datetime.now(timezone.utc).isoformat(timespec="minutes"), **_pack(items), "also": dict(sorted(x["also"].items())), "body": x["body"], "hist": x["hist"], "life": x["life"]}
    (out / "public/data/sites.json").write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
    print(f"на сайт: {len(items)} машин, ещё {len(x['also'])} нашлись у нас; {(out / 'public/data/sites.json').stat().st_size // 1024} КБ")


def rate() -> float:
    return float(httpx.get("https://cbu.uz/ru/arkhiv-kursov-valyut/json/USD/", timeout=30, follow_redirects=True).json()[0]["Rate"])


def main() -> None:
    from concurrent.futures import ThreadPoolExecutor
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--state", default="../state/sites.json.gz")
    p.add_argument("--out", default="../apps/web")
    p.add_argument("--minutes", type=float, default=40)
    a = p.parse_args()
    f = Path(a.state)
    state = json.loads(gzip.decompress(f.read_bytes())) if f.exists() else {"ads": {}, "st": {}}
    usd = rate()
    sites = [cls(usd, state["st"].setdefault(cls.code, {})) for cls in (Olx, Abozor)]
    with ThreadPoolExecutor(2) as ex:  # площадки разные, друг другу не мешают; на каждую — один запрос за раз
        list(ex.map(lambda s: collect(s, state["ads"].setdefault(s.code, {}), s.st, a.minutes), sites))
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(gzip.compress(json.dumps(state, ensure_ascii=False, separators=(",", ":")).encode()))
    from dotavto.cli import removed_ids
    off, out = removed_ids(), Path(a.out)
    feed = json.loads((out / "public/data/listings.json").read_text())
    x = build(state, unpack(feed), feed.get("days"))
    x["items"] = [r for r in x["items"] if r["id"] not in off]
    write(out, x)


if __name__ == "__main__":
    main()
