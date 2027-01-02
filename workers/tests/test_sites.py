import json
from collections import Counter

from dotavto import sites as s

CATS = {"108": {"path": "transport/legkovye-avtomobili", "children": [983, 1]}, "983": {"label": "chevrolet", "name": "Chevrolet"}, "1": {"label": "kia", "name": "Kia"}}


def ad(i=1, d="2027-01-02T11:00:00+05:00", usd=9000, title="Cobalt", terms="Простая продажа", reason="organic", **p):
    p = {"model": "Cobalt", "motor_year": "2021 ", "motor_mileage": "138 000 км", "transmission_type": "Автоматическая", "color": "Черный", "motor_engine_size": "1 500 см³",
         "fuel_type": "Газ/Бензин", "terms_of_sale": terms} | p
    return {"id": i, "title": title, "description": "SEKRET +998901234567", "category": {"id": 983}, "status": "active", "searchReason": reason, "createdTime": "2026-12-20T10:00:00+05:00",
            "lastRefreshTime": d, "price": {"regularPrice": {"value": round(usd * 12121.3), "currencyCode": "UZS"}}, "contact": {"name": "ISM"}, "user": {"name": "ISM"}, "photos": ["FOTO"],
            "location": {"cityName": "Ташкент", "cityNormalizedName": "tashkent", "regionName": "Ташкентская область ", "regionNormalizedName": "toshkent-oblast"},
            "params": [{"key": k, "value": v} for k, v in p.items()]}


def page(ads, total=None, pages=1):
    d = {"listing": {"listing": {"ads": ads, "totalElements": min(total or len(ads), 1000), "visibleElements": total or len(ads), "totalPages": pages}},
         "categories": {"list": CATS, "counts": {"983": 41000, "1": 5}}}
    return f'<script>window.__PRERENDERED_STATE__= {json.dumps(json.dumps(d))};</script>'


def test_olx_only_facts():
    o = s.Olx(12050, {})
    rows, total, last = o.read(page([ad(i, usd=5000 + 50 * i) for i in range(12)]))
    x = rows[4]["ok"]
    assert (x["mk"], x["md"], x["y"], x["km"], x["p"], x["cl"], x["e"], x["rg"]) == ("Chevrolet", "Cobalt", 2021, 138_000, 5200, "чёрный", 1.5, "Ташкент")
    assert "ct" not in x and abs(o.rate - 12121.3) < 0.1
    # ни имени, ни телефона, ни текста, ни фото
    assert not any(w in json.dumps(rows, ensure_ascii=False) for w in ("SEKRET", "ISM", "FOTO", "+998"))


def test_olx_not_a_price():
    o = s.Olx(12121.3, {})
    assert o.ad(ad(terms="Рассрочка, Аренда"), CATS)["ok"] is None
    assert o.ad(ad(title="Cobalt boshlang'ich 3000"), CATS)["ok"] is None
    assert o.ad(ad(terms="Простая продажа, Кредит"), CATS)["ok"]["kr"] == 1


def test_models():
    assert s.model("Chevrolet", "Lacetti / Gentra", "Gentra", 2020) == ("Chevrolet", "Gentra")
    assert s.model("Chevrolet", "Lacetti / Gentra", None, 2009) == ("Chevrolet", "Lacetti")
    assert s.model("Chevrolet", "Nexia", "Nexia 2", 2010) == ("Daewoo", "Nexia 1–2") == s.model("Chevrolet", "Nexia", None, 2008)
    assert s.model("Chevrolet", "Другая") == ("Chevrolet", s.OTHER)
    assert s.model("Hawtai", "X") is None


class Web:
    def __init__(self, pages):
        self.pages, self.n = pages, 0

    def get(self, url):
        self.n += 1
        return self.pages[self.n - 1] if self.n <= len(self.pages) else None


def test_walk_removes_what_is_gone():
    o, ads = s.Olx(12121.3, {}), {}
    o.match = lambda key: s.Olx.match(key)
    s.walk(o, Web([page([ad(1), ad(2), ad(3)])]), ads, "chevrolet", 0, Counter(), 1e12)
    assert set(ads) == {"1", "2", "3"}
    for x in ads.values():
        x["z"] -= 60
    s.walk(o, Web([page([ad(1), ad(3)])]), ads, "chevrolet", 0, Counter(), 1e12)
    assert set(ads) == {"1", "3"}
    # короткий проход трогает только то, что новее последней увиденной
    for x in ads.values():
        x["z"] -= 60
    ads["1"]["d"] -= 9999
    s.walk(o, Web([page([ad(4)], 41_000)]), ads, "chevrolet", s.mins("2027-01-02T12:00:00+05:00"), Counter(), 1e12)
    assert set(ads) == {"1", "3", "4"}


def test_price_history():
    o, ads = s.Olx(12121.3, {}), {}
    o.match = lambda key: s.Olx.match(key)
    o.price = lambda sums: None  # курс площадки здесь ни при чём
    for usd in (9000, 9010, 8500):
        s.walk(o, Web([page([ad(1, usd=usd)])]), ads, "chevrolet", 0, Counter(), 1e12)
    assert [p for _, p in ads["1"]["h"]] == [9000, 8500]
    x = s.build({"ads": {"olx.uz": ads}}, [])
    assert x["items"][0]["dn"] == 500 and [p for _, p in x["hist"][100_000_001]] == [9000, 8500] and "h" not in x["items"][0]


def test_rate_is_not_a_new_price():
    ads, html = {}, page([ad(1)])
    for rate in (12700.0, 12303.85):
        o = s.Olx(rate, {})
        o.price = lambda sums: None
        s.walk(o, Web([html]), ads, "chevrolet", 0, Counter(), 1e12)
    assert all(len(x.get("h", [])) < 2 for x in ads.values()) and not s.build({"ads": {"olx.uz": ads}}, [])["hist"]


def test_twins_keep_our_card():
    st = {"ads": {"olx.uz": {"7": {"mk": "Chevrolet", "md": "Cobalt", "y": 2021, "km": 138_123, "p": 9000, "d": 100, "fd": 90, "b": "седан", "w": [], "z": 1},
                             "8": {"mk": "Chevrolet", "md": "Cobalt", "y": 2021, "km": 50_000, "p": 9000, "d": 100, "fd": 90, "w": [], "z": 1}}, "a-bozor.uz": {}}}
    x = s.build(st, [{"id": 5, "src": "kanal", "mk": "Chevrolet", "md": "Cobalt", "y": 2021, "km": 138_123, "p": 9100}])
    assert [r["id"] for r in x["items"]] == [100_000_008] and dict(x["also"]) == {5: [[100_000_007, 9000, 100]]} and x["body"] == {"Chevrolet|Cobalt": "седан"}


def test_abozor():
    o = {"id": 5, "is_top": False, "status": "active", "currency": "usd", "price": 3950, "owner": {"full_name": "ISM"}, "region": {"name": "Кашкадарьинская область"}, "created_at": "2027-01-01T10:00:00+05:00",
         "core_car": {"brand": {"name": "Chevrolet"}, "car_model": {"name": "Nexia"}, "generation": {"name": "Nexia 2"}, "year": 2010, "mileage": 200, "fuel_type": {"name": "Бензин-Метан"},
                      "transmission": {"name": "Механика"}, "body_type": {"name": "Седан"}, "color": {"name": "Темно-серый"}, "description": "SEKRET"}}
    t = json.dumps({"state": {"data": {"count": 81, "next": None, "results": [o]}}}, ensure_ascii=False, separators=(",", ":"))
    rows, total, last = s.Abozor(12121.3, {}).read(f"<script>self.__next_f.push([1,{json.dumps(t)}])</script>")
    x = rows[0]["ok"]
    assert (total, last) == (81, 3) and (x["mk"], x["km"], x["rg"], x["f"], x["gs"], x["cl"]) == ("Daewoo", 200_000, "Кашкадарья", "methane_petrol", "метан", "серый")
    assert "SEKRET" not in json.dumps(rows) and "ISM" not in json.dumps(rows)
