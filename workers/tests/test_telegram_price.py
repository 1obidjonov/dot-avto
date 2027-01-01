"""Цена без знака доллара и в сумах целиком: раньше такие машины оставались «цена не указана»."""
from dotavto.sources.telegram import _price


def test_price_forms():
    for text, want in [("Narxi: 30.000.000 so'm\nQashqadaryo", (30_000_000, "UZS")), ("Нархи: 55 000 000 сўм", (55_000_000, "UZS")),
                       ("9,000,000 келишамиз", (9_000_000, "UZS")), ("Narxi 1.390 mln soʻm kelishiladi", (1_390_000_000, "UZS")),
                       ("Narxi 115 milion", (115_000_000, "UZS")), ("Narx 171.010 mln kelishamiz", (171_010_000, "UZS")),
                       ("Каптива, пробег 45800 км, янги аккумулятор, нархи 11500 савдоси бор", (11_500, "USD")),
                       ("Бензин\n3500 ками бор\nНаманган", (3_500, "USD")), ("Narxi: 14, 900 $", (14_900, "USD")),
                       ("Ойига 4.500.000 сўмдан чиқади", (None, None)), ("Narxi kelishamiz, yili 2023", (None, None)), ("Narxi 2023 yil", (None, None))]:
        assert _price(text)[:2] == want, text
