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
            car(3000.0, "Нархи- 3.000$\nтайор банки бор"), car(5500.0, "Narxi 85 mln bosh to'lov bilan nasiya savdo")]
    fine = [car(12000.0, "12,000$\nқолган тўлови бор"), car(9500.0, "9,500$, 2,500$ puli borga nasiyaga kelishamiz"),
            car(7000.0, "Narxi 7000$ bank yo'q"), car(9000.0, "тонировка 1 ой колган\n9,000$")]
    partial(full + owes + fine)
    assert [c["x"].get("rs") for c in owes] == [1] * 4 and not any(c["x"].get("rs") for c in full + fine)
    assert not any("rest" in c["x"] for c in full + owes + fine)
