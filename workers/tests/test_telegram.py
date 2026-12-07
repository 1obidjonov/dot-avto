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


def test_contacts_only_with_flag(monkeypatch):
    post = tg.Post("x", 4, None, "#Cobalt сотилади\nЙили: 2020\n💰 9000$\n☎️ +998901234567")
    assert tg.extract(post)["contacts"] is None
    monkeypatch.setenv("STORE_CONTACTS", "1")
    d = tg.extract(post)
    assert d["contacts"]["phones"] == ["+998901234567"] and "901234567" in d["description"]


def test_mileage_thousand_separator():
    for raw, km in (("42.000 км", 42000), ("45 минг", 45000), ("117 000 км", 117000), ("1,400 км", 1400)):
        assert tg._mileage(f"Пробег: {raw}") == km, raw


def test_price_uzs_with_separators():
    assert tg._price("Нархи: 150.000.000 млн сўм")[:2] == (150_000_000, "UZS")
    assert tg._price("Нархи: 95 млн")[:2] == (95_000_000, "UZS")


def _x(text):
    return tg.extract(tg.Post("x", 9, None, text))


def test_template_model_field_and_make_fallback():
    d = _x("🚘Moshina modeli: #Lada Xray\n🔢Pozitsiya: Avtomat\n📶Yil: 2017\n🆙Probeg: 150.000 km\n💲Narxi: 8,500$")
    assert (d["make"], d["model"], d["mileage_km"]) == ("lada", "xray", 150000)
    d = _x("🚘Moshina modeli: #Geely Farizon 6\n📶Yil: 2024\n💲Narxi: 18,000$")
    assert (d["make"], d["model"], d["model_name"]) == ("geely", "farizon", None)
    d = _x("🚘Moshina modeli: #Hongqi\n🔢Pozitsiya: Full\n📶Yil: 2023\n💲Narxi: 30,000$")
    assert (d["make"], d["model"], d["title"]) == ("hongqi", "other", "Hongqi 2023")


def test_sold_rental_and_new_car():
    assert _x("Лассети сотилди ❗️\nЙили: 2012\n💰 7.000$")["status"] == "sold"
    assert _x("🚘 Kia Sonet Арендага берилади\nЙили: 2024\n💰 30$ кунига") is None
    assert _x("#Cobalt сотилади\nЙили: 2024\nПробег: салондан уйга\n💰 14.000$")["mileage_km"] == 0


def test_mileage_small_number_for_old_car():
    assert _x("#Nexia сотилади\nЙили: 2009\nProbeg: 249 km\n💰 5.000$")["mileage_km"] == 249000
    assert _x("#Cobalt сотилади\nЙили: 2024\nProbeg: 650 km\n💰 13.000$")["mileage_km"] == 650
    assert _x("#Cobalt сотилади\nЙили: 2015\n👣 120 минг км юрган\n💰 8.000$")["mileage_km"] == 120000


def test_sold_markers():
    reply = tg.Post("ch", 20, None, "СОТИЛДИ ✅", reply_to=11)
    assert tg.sold_target(reply) == 11
    assert tg.sold_target(tg.Post("ch", 21, None, "#Cobalt сотилади\n💰 9000$", reply_to=11)) is None
    d = tg.extract(tg.Post("ch", 22, None, "#Cobalt сотилади\nЙили: 2020\n💰 9000$\n☎️ 90 123 45 67", struck=True))
    assert (d["status"], d["sold_reason"], d["no_contact"]) == ("sold", "struck", False)
    assert tg.extract(tg.Post("ch", 23, None, "#Cobalt сотилади\nЙили: 2020\n💰 9000$"))["no_contact"]


def test_local_phone_masked():
    assert "123" not in tg.mask_contacts("Тел: 90 123 45 67, (93)1234567")


def test_dedup_rules():
    from dotavto.dedup import L, cluster
    base = dict(make=1, model=2, other=False, year=2020, region="Ташкент")
    items = [
        L(1, price=10000, km=50000, phone="a", **base),
        L(2, price=10200, km=50000, phone="a", **base),                      # тот же телефон -> склеить
        L(3, price=10000, km=50000, phone="b", photos=[123456789], **base),
        L(4, price=11000, km=None, phone="c", photos=[123456789 ^ 0b111], **base),  # то же фото -> склеить
        L(5, price=10000, km=50000, phone="a", photos=[1], **{**base, "year": 2021}),  # другой год -> нет
        L(6, price=10100, km=50000, phone="d", photos=[-1], **base),
        L(7, price=10100, km=50000, phone="d", photos=[0], **base),          # телефон тот же, фото совсем разные -> нет
    ]
    groups = sorted(sorted(items[i].id for i in g) for g, _ in [(g, 0) for g in cluster(items)[0]])
    assert [1, 2] in groups and [3, 4] in groups and [5] in groups and [6] in groups and [7] in groups


def test_dealer_phone_not_glued():
    """Салон с одним номером: новые Gentra 2023 по разной цене и разные пробеги — разные машины."""
    from dotavto.dedup import L, cluster
    base = dict(make=1, model=2, other=False, year=2023, region="Ташкент", phone="dealer")
    items = [L(1, price=15500, km=0, **base), L(2, price=15700, km=0, **base), L(3, price=16000, km=0, **base),
             L(4, price=11200, km=40000, **base), L(5, price=11900, km=75000, **base), L(6, price=11300, km=40500, **base)]
    groups = sorted(sorted(items[i].id for i in g) for g in cluster(items)[0])
    assert groups == [[1], [2], [3], [4, 6], [5]]


def test_not_car_ads_rejected():
    ad = ("#Xushxabar AKSIYA BOSHLANDI! 3-4-5-DEKABR da idea'da Katta 262 litrli Konnen sovutgich, Samsung Galaxy A18, "
          "50 dyuym Smart TV, Konditsionerlar oyiga 99 000 so'mdan!")
    assert _x(ad) is None
    assert _x("Geely Galaxy E8 sotiladi\nYili: 2024\nProbeg: 12 000 km\nNarxi: 31 000$")["model"] == "galaxy"
    assert _x("Kvartira sotiladi 3 xonali, Chilonzor, narxi 65 000$") is None


def test_exact_fields_glue_across_templates():
    from dotavto.dedup import L, same, words
    a = L(1, 1, 2, False, 2011, 29000, 115000, "Кашкадарья", None, [], words("BMW 750 sotiladi Yili 2011 Probeg 115.000 km Pozitsiyasi Full Kraskasi petno Rangi mokriy Benzin Manzil Qarshi Narxi 29.000$"))
    b = L(2, 1, 2, False, 2011, 29000, 115000, "Кашкадарья", None, [], words("Moshina modeli: #BMW 750 Pozitsiya: Full Kraska: Petno Rangi: asfalt Yil: 2011 Probeg: 115.000 km Benzin Narxi: 29,000$ Qashqadaryo Qarshi"))
    assert same(a, b) == "text"
    a.photos, b.photos = [0], [(1 << 40) - 1]  # фото обрезаны по-разному — отпечатки далеко
    assert same(a, b) == "text"
    b.km = 116000
    assert same(a, b) is None


def test_price_skips_spent_on_upgrades():
    # «850$ га пропан қўйилган» — стоимость доработки, цена машины ниже
    t = "Bestune T77 Pro сотилади\n— 850$ га пропан қўйилган (56 талик);\n— тонировка урилган\n\n18.000$ kelishamiz"
    assert tg._price(t)[:2] == (18000, "USD")
    assert tg._price("Салонига 1000$ дан куп сарфланган\n3,500$ ками бор")[0] == 3500
    assert tg._price("- 30.000$ bosh tolov bilan nasiyaga chiqadi\n- 55.000$ tan narxi")[0] == 55000


def test_price_amount_parsing():
    assert tg._price("2022 yil Jetour x90 20500$ ga baraka bo'pti")[0] == 20500  # год не склеивается с суммой
    assert tg._price("Цена: 11 500 $")[0] == 11500
    assert tg._price("- Narxi 6.900.$")[0] == 6900
    # рассрочка: при равных — первый взнос, как раньше
    assert tg._price("Boshiga 2,000$ — 13 oy 350$\nBoshiga 3,000$ — 13 oy 250$")[0] == 2000
