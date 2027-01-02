"""Проверка присланного объявления: посты, короткие вопросы и слова со скриншота."""
from dotavto.look import judge, read, screen

RU = """14:32 5G 78%
Опубликовано сегодня в 14:20
Chevrolet Cobalt 2023
10 500 y.e.
Договорная
Модель: Cobalt Год выпуска: 2023
Пробег: 41 500 км Коробка передач: Механическая
Вид топлива: Бензин, Метан
ОПИСАНИЕ
Продаётся Cobalt 4 позиция, краска чистая,
родной. Один хозяин. Торг есть у капота.
Похожие объявления
Chevrolet Malibu 2019
17 000 y.e."""
UZ = """14:32 56 78%
E'lon qo'yilgan: bugun 14:20
Gentra 2022 yil sotiladi
10 800 y.e.
Kelishiladi
Modeli: Gentra Ishlab chiqarilgan yili: 2022
Yurgan masofasi: 63 000 km Uzatmalar qutisi: Mexanika
TAVSIF
Mashina ideal holatda, kraska yo'q, 2 pozitsiya. Bo'lib to'lashga ham
bor, boshiga 5000$."""


def _f(d):
    return [d.get(k) for k in ("md", "y", "km", "p", "tr")]


def test_screenshots():
    assert _f(read(RU, 12000, True)) == ["Cobalt", 2023, 41500, 10500, "manual"]
    assert _f(read(UZ, 12000, True)) == ["Gentra", 2022, 63000, 10800, "manual"]
    assert "Malibu" not in screen(RU)


def test_short_questions():
    assert _f(read("кобальт 2023 10500"))[:4] == ["Cobalt", 2023, None, 10500]
    assert _f(read("Gentra 2022 11000$"))[:4] == ["Gentra", 2022, None, 11000]
    assert _f(read("гентра 22 йил 45000 км"))[:4] == ["Gentra", 2022, 45000, None]
    assert _f(read("Spark"))[:2] == ["Spark", None]


def test_not_a_car():
    assert read("Привет, как дела?")["why"] == "none"
    assert read("Завтра в 10:00 встреча, не забудь документы")["why"] == "none"
    assert read("Gentra olaman 2020-2022, naqd pul")["why"] == "buy"


def test_first_payment_and_debt():
    near = [10500.0] * 9
    c = read("Gentra 2022 yil\nProbeg 40 ming km\nVariantga beriladi\nboshiga 3000$\noyiga 300$ dan 24 oy")
    assert judge(c | {"p": 3000.0}, near)["rs"] == 1
    c = read(UZ, 12000, True)
    assert "rs" not in judge(c, near)  # 10 800 — вся цена, рассрочка лишь один из вариантов
    assert not any(k.startswith("_") or k == "dp" for k in judge(c, near))


def test_soums_need_rate():
    assert read("Nexia 3 2019 yil\nnarxi 96 mln so'm", 12000)["p"] == 8000
    assert read("Nexia 3 2019 yil\nnarxi 96 mln so'm")["p"] is None
