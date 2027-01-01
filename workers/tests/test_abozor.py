import json

from dotavto.sources import abozor as ab


def car(**kw):
    core = {"brand": {"name": "Chevrolet"}, "car_model": {"name": "Nexia"}, "generation": {"name": "Nexia 2"}, "position": {"name": "DOHC"}, "year": 2010,
            "mileage": 200, "used_car": True, "fuel_type": {"name": "Бензин-Метан"}, "transmission": {"name": "Механика"}, "drive_unit": {"name": "передний"},
            "body_type": {"name": "Седан"}, "color": {"name": "Темно-серый"}, "description": "holati yaxshi\n+998 90 000 00 01",
            "photos": [{"url": "https://x/1.webp", "thumbnail": "https://x/1_t.jpg"}, {"url": "https://x/default_car.jpg"}]} | kw.pop("core", {})
    return {"id": 5, "is_top": False, "status": "active", "currency": "usd", "price": 3950, "owner": {"id": 77, "full_name": "—"}, "region": {"name": "Кашкадарьинская область"},
            "created_at": "2027-01-01T10:00:00+05:00", "core_car": core} | kw


def page(objs, count):
    s = json.dumps({"state": {"data": {"count": count, "next": None, "results": objs}}}, ensure_ascii=False, separators=(",", ":"))
    return f"<script>self.__next_f.push([1,{json.dumps(s)}])</script>"


def test_page():
    got, n = ab.parse_page(page([car(), car(id=6)], 81))
    assert list(got) == [5, 6] and n == 81


def test_state():
    assert ab.state(page([car()], 1), 5) == "active"
    assert ab.state(page([car(id=6), car(id=7)], 2), 5) == "expired"  # показывает только похожие
    assert ab.state("<html></html>", 5) is None


def test_extract():
    d = ab.extract(car())
    assert (d["make"], d["model"], d["year"], d["price_amount"], d["price_currency"]) == ("chevrolet", "nexia", 2010, 3950, "USD")
    assert d["mileage_km"] == 200_000 and d["region"] == "Кашкадарья" and d["fuel"] == "methane_petrol"
    assert "000 00 01" not in d["description"] and d["phone_hash"] and d["contacts"] is None
    assert d["photos"] == ["https://x/1.webp"] and d["extra"]["th"] == ["https://x/1_t.jpg"]
    assert d["extra"]["own"] == 77 and "full_name" not in str(d)
    assert d["extra"]["x"] == {"cl": "серый", "body": "седан", "gas": "метан", "drive": "передний", "pos": "DOHC"}


def test_model_names():
    assert ab._model("Chevrolet", "Lacetti", "Gentra")[:2] == ("chevrolet", "gentra")
    assert ab._model("Chevrolet", "Lacetti", "Lacetti 1")[:2] == ("chevrolet", "lacetti")
    assert ab._model("Daewoo", "Matiz")[:2] == ("chevrolet", "matiz")
    assert ab._model("Mercedes-Benz", "E-Класс AMG")[:2] == ("mercedes-benz", "e-class")
    assert ab._model("BMW", "5 серии")[:2] == ("bmw", "5-series")
    assert ab._model("Dongfeng", "Aeolus E70") == ("dongfeng", "e70", "E70")  # E70 — ещё и кузов BMW X5
    assert ab._model("GAC Aion", "V") == ("gac", "aion-v", "Aion V")
    assert ab._model("Jeep", "Grand Cherokee")[0] == "jeep"
    assert ab._model("Руссо-Балт", "C24")[0] is None


def test_skips_and_currency():
    assert ab.extract(car(cip_price=17500)) is None
    assert ab.extract(car(status="sold")) is None
    assert ab.extract(car(price=95_000_000))["price_currency"] == "UZS"
