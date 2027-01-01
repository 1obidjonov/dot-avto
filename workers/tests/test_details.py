from dotavto.details import details, partial, seller_text

GENTRA = """🚘Moshina modeli: #Gentra
🔢Pozitsiya: 4 L-Style AT Plus/Elegant Plus
🔄Kraska: Toza
♻️Rangi: Oq
📶Yil: 2023
🆙Probeg: 0 km
⛽️Benzin Propan
💲Narxi: 15,700$ Kelishiladi
📞Tel: +998 ●● ●●● ●● ●●
🚩 Andijon
✅ Avtomat, ABS, lyuk, magnitafon, konditsioner

https://telegram.me/+abc
‼️Diqqat. Mashinani ko'rmasdan turib pul tashlamang!"""

TRACKER = """#Tracker сотилади ❗️
📅 йили 2023
👣 пробег 66,000 км
💎 краска тоза
🎨 ранги қора
✅ юмшоқ балон, порог бор
⛽️ бензин + пропан
💰 нархи 14,700$ (ками бор)
Ген берилади
☎️ +998 ●● ●●● ●● ●●
🚩 #Наманган"""


def test_template_fields():
    x = details(GENTRA, "Chevrolet Gentra 2023")
    assert x["posn"] == 4 and x["paint"] == "чистая" and x["cl"] == "белый" and x["gas"] == "пропан"
    assert x["torg"] == 1 and {"ABS", "Люк", "Кондиционер", "Мультимедиа"} <= set(x["opts"])
    assert "note" not in x or "Diqqat" not in x["note"] and "●" not in x["note"]


def test_cyrillic_and_seller_words():
    x = details(TRACKER, "Chevrolet Tracker 2023")
    assert x["cl"] == "чёрный" and x["paint"] == "чистая" and x["gen"] == 1 and x["torg"] == 1


def test_paint_variants():
    for txt, want in (("Kraska: 2 element", "крашено 2 эл."), ("Kraska: 30%", "крашено 30%"), ("Kraska: petno bor", "есть пятна")):
        assert details(txt)["paint"] == want


def test_negations():
    assert "gen" not in details("Land Cruiser 2015\nGEN YO'Q\nobmen bor") and details("GEN YO'Q\nobmen bor").get("obmen") == 1
    assert details("Kelishamiz, obmen yoq, kredit bor") == {"torg": 1, "kredit": 1} | {k: v for k, v in details("Kelishamiz, obmen yoq, kredit bor").items() if k not in ("torg", "kredit", "obmen")}
    assert not {"torg", "obmen"} & details("torgsiz, kelishilmaydi, bez obmena, motor almashtirilgan").keys()
    assert details("Генеральная доверенность берилади").get("gen") == 1


def test_seller_text_drops_ads():
    t = "🔥Gentra 2020🔥\nHolati zo'r, kraska yo'q\n\n\nTel: +998 ●● ●●●\n➖➖➖➖\n👉 @avto_bozor kanaliga obuna bo'ling\nE'lon berish uchun: @admin\n#gentra #sotiladi"
    assert seller_text(t) == "Gentra 2020\nHolati zo'r, kraska yo'q"
    long = "#Cobalt LTZ автомат сотилади 📅 йили 2024 👣 пробег 23,000 км 🎨 оқ ранг 💰 12 000$ 📞 +998 ●● ●●● ●● ●● 🔗 https://avtoelon.uz/a/show/1"
    assert seller_text(long) == "#Cobalt LTZ автомат сотилади йили 2024 пробег 23,000 км оқ ранг 12 000$"


def test_installment():
    assert 3000 in details("Nasiya\n- Нархи: 3.000$ бошига\n- 22 ой - 412$")["dp"]
    assert 6000 in details("Narxi: 6,000$ puli borga 1-2 yilga nasiyaga kelishiladi")["dp"]
    assert 10000 in details("Boshiga 10,000$ — 12 oy 1,500$")["dp"]
    assert "dp" not in details("tsena 69.900 nalichnie. nasiya savdo avto kredit lizing est")


def test_fuel_hybrid_vs_electric():
    from dotavto.sources.telegram import _fuel
    assert _fuel("Ёқилғи: Бензин электр\nгибрид") == "hybrid"
    assert _fuel("Ёқилғи: электро\nгибрид режими бор") == "hybrid"
    assert _fuel("BYD Song Plus DM-i 2023") == "hybrid"
    assert _fuel("Ёқилғиси: Электро") == "electric"
    assert _fuel("benzin, elektr oynalar, konditsioner") == "petrol"


def test_partial_price_is_not_compared_with_market():
    """«7,500$, қолган тўлови бор» — остаток кредита платит покупатель: цена не вся, с рынком не сравниваем."""
    car = lambda p, tx: {"mk": "Chevrolet", "md": "Onix", "y": 2026, "p": p, "x": details(tx)}  # noqa: E731
    full = [car(12800.0 + i, "Onix 2026 йили") for i in range(8)]
    owes = [car(7500.0, "бензин + пропан\n7,500$ ками бор, қолган тўлови бор"), car(5000.0, "5,000$ колгани 30 ой 3,887,000 сумдан тулови бор"),
            car(3000.0, "Нархи- 3.000$\nтайор банки бор"), car(5500.0, "Narxi 85 mln bosh to'lov bilan nasiya savdo"), car(12000.0, "12,000$\nқолган тўлови бор")]
    fine = [car(9500.0, "9,500$, 2,500$ puli borga nasiyaga kelishamiz"),
            car(7000.0, "Narxi 7000$ bank yo'q"), car(9000.0, "тонировка 1 ой колган\n9,000$")]
    partial(full + owes + fine)
    assert [c["x"].get("rs") for c in owes] == [2, 2, 2, 1, 2] and not any(c["x"].get("rs") for c in full + fine)
    assert not any("_t" in c["x"] for c in full + owes + fine)


def test_partial_kinds_and_schedule():
    """1 — первый взнос, 2 — цена плюс чужой долг; полная цена с рассрочкой на выбор — не помечается."""
    rows = [("8,500$ 20 ой тулови бор 4,300,000 сумдан", 8500, 2, [20, 4300000, "s"]),
            ("нархи 8,000$ (ками бор) + 3,200,000 сўмдан 21 ой тулови брр", 8000, 2, [21, 3200000, "s"]),
            ("Рассрочкага олинган, 26ой туланган, 10 ой 3,200,000 сумдан тулови колган 8,200$", 8200, 2, [10, 3200000, "s"]),
            ("Bo'lib to'lashdan qolgan qarz - 25 mln so'm. Narxi: 10.000$", 10000, 2, [0, 25000000, "s"]),
            ("boshiga 2 500$ 13 oy 750$, boshiga 3 000$ 13 oy 700$", 2500, 1, [13, 750, "$"]),
            ("нархи 10,500$ 4,000$ пули борга тайёр банки бор ойига 2,900,000 сумдан", 10500, None, None),
            ("10,700$ келишамиз кредити бор ёпиб берилади", 10700, None, None),
            ("14,000$ нақдга, 9,500$ қолгани 15 ой 3,700,000 сумдан тулови бор", 14000, None, None),
            ("тонировка 11 ой бор, нархи 9,800$, банк йўқ", 9800, None, None)]
    full = [{"mk": "Chevrolet", "md": "Onix", "y": 2025, "p": 12000.0 + i, "x": details("Onix")} for i in range(8)]
    cars = [{"mk": "Chevrolet", "md": "Onix", "y": 2025, "p": float(p), "x": details(t)} for t, p, *_ in rows]
    partial(full + cars, 12000)
    for c, (t, _, rs, pay) in zip(cars, rows):
        assert (c["x"].get("rs"), c["x"].get("pay")) == (rs, pay), t


def test_parts_of_other_cars_are_not_the_model():
    from dotavto.catalog import match_model
    assert match_model("#Spark 4-позиция сотилади, malibu руль, бар")[1] == "spark"
    assert match_model("2020 NEXIA.3 AFTOMAT yumshoq balon malibu rul pokaleniya")[1] == "nexia"
    assert match_model("Navarotlari: Start-stop pulti, Malibu rul") is None
    assert match_model("#Lacetti Optra avtomat")[1] == "lacetti" and match_model("Malibu rul bar 2018")[1] == "malibu"


def test_first_payment_said_in_video():
    """«2500 dollar puli bor odamlar», «1000 dollar bosh to'lov bilan» — так в роликах называют взнос."""
    from dotavto.rounds import digits
    from dotavto.text import norm
    for say, p in (("ikki ming besh yuz dollar puli bor odamlar olib ketaversin", 2500), ("ming dollar bosh to'lov bilan variantga", 1000)):
        c = {"mk": "a", "md": "b", "y": 2013, "p": float(p), "x": details("Spark") | {"_say": norm(digits(say))}}
        partial([c])
        assert c["x"]["rs"] == 1, say
