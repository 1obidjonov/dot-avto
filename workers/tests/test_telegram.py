from pathlib import Path

from dotavto.sources import telegram as tg

FX = Path(__file__).parent / "fixtures"


def _posts(name):
    return tg.parse_page((FX / f"{name}.html").read_text(), name)


def test_parse_page_finds_posts():
    posts = _posts("moshinabozor")
    assert len(posts) >= 15
    assert all(p.id > 0 and p.text for p in posts)
    assert any(p.photos for p in posts)


def test_extract_template_post():
    post = tg.Post("x", 1, None, "#Tico сотилади❗️\n\n📅 Йили: 2002\n👣 Пробег: 387,000 км\n💎 Краска: 10/15%\n"
                   "⛽️ Бензин + Пропан\n💰 1,700$ келишамиз\n☎️ Тел: +998977699192\n🏠 #Фаргона Олтиарик")
    d = tg.extract(post)
    assert (d["make"], d["model"], d["year"], d["mileage_km"]) == ("daewoo", "tico", 2002, 387000)
    assert (d["price_amount"], d["price_currency"]) == (1700, "USD")
    assert d["fuel"] == "gas_petrol"
    assert (d["region"], d["city"]) == ("Фергана", "Олтиарык")
    assert "977699192" not in d["description"] and d["phone_hash"]


def test_extract_skips_buy_posts():
    post = tg.Post("x", 2, None, "🚘 Тайёр банки бор машина оламиз ❗️\n✅ Ҳолати ўрта бўлса ҳам бўлади\n📞 Тел:+998900000000")
    assert tg.extract(post) is None


def test_extract_gentra():
    post = tg.Post("x", 3, None, "❗️Gentra 2023 A/T Сотилади\n\n📆 йили: 2023\n👣 пробег: 71000 км\n💰 нархи: 12700$\n🚩 Фаргона")
    d = tg.extract(post)
    assert (d["model"], d["year"], d["mileage_km"], d["price_amount"], d["transmission"]) == ("gentra", 2023, 71000, 12700, "automatic")


def test_fixture_fill_rate():
    sells = [d for n in ("moshinabozor", "avtobozor") for p in _posts(n) if (d := tg.extract(p))]
    assert len(sells) >= 20
    with_model = sum(d["model"] is not None for d in sells) / len(sells)
    with_price = sum(d["price_amount"] is not None for d in sells) / len(sells)
    print(f"\nsells={len(sells)} model={with_model:.0%} price={with_price:.0%}")
    assert with_model >= 0.8 and with_price >= 0.8
