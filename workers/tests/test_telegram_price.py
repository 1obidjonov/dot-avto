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


def test_sold_written_with_gaps():
    from dotavto.sources.telegram import SOLD_RE
    for t in ("2023 onix 8050$\nС О Т И Л Д И", "S O T I L D I", "с.о.т.и.л.д.и", "П Р О Д А Н А", "sotildi"):
        assert SOLD_RE.search(t), t
    for t in ("Onix сотилади", "sotiladi, kami bor", "авто с отличным состоянием"):
        assert not SOLD_RE.search(t), t


def test_masked_short_post_under_video_survives_reparse():
    from datetime import datetime, timezone
    from dotavto.sources.telegram import Post, extract
    for text in ("#Легковой MATIZ\n+998 ●● ●●● ●● ●●", "Bestune t 99 restayling\n20950$\n+998 ●● ●●● ●● ●●"):
        assert extract(Post("c", 1, datetime(2026, 12, 30, tzinfo=timezone.utc), text, [], rounds=[{"id": 2, "s": 42}])), text


def test_price_is_not_a_year():
    from dotavto.sources.telegram import _year
    assert _year("#легковой Matiz mx 1950$") is None and _year("Matiz mx 2009 1950$") == 2009
