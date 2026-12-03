from dotavto.details import details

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
    assert x["posn"] == 4 and x["paint"] == "без окраса" and x["cl"] == "белый" and x["gas"] == "пропан"
    assert x["torg"] == 1 and {"ABS", "Люк", "Кондиционер", "Мультимедиа"} <= set(x["opts"])
    assert "note" not in x or "Diqqat" not in x["note"] and "●" not in x["note"]


def test_cyrillic_and_seller_words():
    x = details(TRACKER, "Chevrolet Tracker 2023")
    assert x["cl"] == "чёрный" and x["paint"] == "без окраса" and x["gen"] == 1 and x["torg"] == 1
    assert x["note"] == "юмшоқ балон, порог бор"  # слова продавца — как есть, без эмодзи и шаблона


def test_paint_variants():
    for txt, want in (("Kraska: 2 element", "окрашено 2 эл."), ("Kraska: 30%", "окрас 30%"), ("Kraska: petno bor", "есть пятна")):
        assert details(txt)["paint"] == want
