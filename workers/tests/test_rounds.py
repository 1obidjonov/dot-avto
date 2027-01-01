from dotavto import rounds as R
from dotavto.sources import telegram as tg

ONIX = ("ikki ming yigirma to'rtinchi yil qirq ikki ming km masofani bosayotgan, pozitsiya olti plyus bo'ladi. kraskiy qavatlar top toza. "
        "parapangazlik ustanovka mana qirq ikki ming kilometr. to'lovi necha oy qolgan? sakkizta. to'qqiz ming yuz dollar bilan.")


def vals(t):
    return [n[0] for n in R.numbers(t)]


def test_numbers():
    assert vals("ikki ming yigirma to'rtinchi yil") == [2024]
    assert vals("olti ming to'qqiz yuz ellik dollarga, ikki ming yigirmanchi yilda") == [6950, 2020]
    assert vals("bir ming olti yuz dollar") == [1600]
    assert vals("ming dollar, ikki ming yettinchi yil") == [1000, 2007]
    assert vals("o'ttiz besh qirq foiz") == [35, 40]
    assert vals("uch yuz ellik yetti ming km") == [357000]
    assert vals("6900 dollar, 42 ming km, 42.000 km") == [6900, 42000, 42000]
    assert vals("yigirma bir nol yetti") == [21, 0, 7]


def test_heard():
    assert R.heard(ONIX, today=2027) == {"y": 2024, "km": 42000, "p": 9100, "f": "gas_petrol"}
    assert R.clean_paint(ONIX) and not R.clean_paint("bitta kraskasi bor ekan")
    # «начали 2027 год» — не год машины
    assert R.heard("mana ikki ming yigirma yettinchi yilni boshidan boshlab oldik. ikki ming sakkizinchi yil nexia", today=2027) == {"y": 2008}
    assert R.heard("to'rt yuz ikki ming km", year=2024, today=2027) == {}   # ослышались
    assert R.heard("olti ming dollar deyapti, besh ming dollar beramiz", today=2027) == {}  # две разные суммы — не гадаем
    assert "f" not in R.heard("metan yo'q")
    assert R.heard("uchinchi beshta avtomat karobka")["tr"] == "automatic"


def test_mask():
    t = "nomerimiz to'qson bir ikki yuz o'n to'rt ellik olti yetmish sakkiz qo'ng'iroq qiling, to'qqiz ming yuz dollar"
    assert R.mask(t) == "nomerimiz ●●● qo'ng'iroq qiling, to'qqiz ming yuz dollar"
    assert R.mask(ONIX) == ONIX


def post(i, text="", rv=None, reply=None, at=0):
    from datetime import datetime, timedelta, timezone
    return tg.Post("ch", i, datetime(2027, 1, 1, tzinfo=timezone.utc) + timedelta(minutes=at), text, reply_to=reply,
                   round={"id": i, "s": 50, "th": f"https://x/{i}.jpg", "src": "s"} if rv else None)


AD = "Gentra 2018 yil\nNarxi 7800$\n+998 ●● ●●● ●● ●●"


def test_pair():
    # видео, за ним текст; два видео подряд — одна машина
    got = tg.pair_rounds([post(1, rv=1), post(2, AD, at=1), post(3, rv=1, at=5), post(4, rv=1, at=6), post(5, AD, at=7)])
    assert [[v["id"] for v in p.rounds] for p in got] == [[1], [3, 4]]
    # ответ на видео точнее соседства; чужое видео не забираем
    got = tg.pair_rounds([post(1, rv=1), post(2, rv=1, at=1), post(3, AD, reply=1, at=2), post(4, AD, reply=2, at=3)])
    assert [[v["id"] for v in p.rounds] for p in got] == [[1], [2]]
    # канал, где видео идёт после текста
    got = tg.pair_rounds([post(1, AD), post(9, rv=1, at=1), post(10, AD, at=600), post(19, rv=1, at=601)])
    assert [[v["id"] for v in p.rounds] for p in got] == [[9], [19]]
    # далеко по времени — не его
    assert tg.pair_rounds([post(1, rv=1), post(2, AD, at=40)])[0].rounds == []


def test_extract_round():
    p = post(5, "#легковой ONIX\n+998 90 000 00 00")
    assert tg.extract(p) is None
    p.rounds = [{"id": 4, "s": 47, "th": "https://x/4.jpg"}]
    d = tg.extract(p)
    assert d["model"] == "onix" and d["extra"] == {"rv": [[4, 47]], "eids": ["4"]} and d["photos"] == ["https://x/4.jpg"]
    p.text = "#недвижимости\n+998 90 000 00 00 Onix"
    assert tg.extract(p) is None
    p.text = "#легковой  2107.    1000$\n+998 90 000 00 00"
    assert tg.extract(p)["make"] == "lada"


def test_money():
    assert tg._price("LACETTI 2010/ 4150💸")[:2] == (4150, "USD")
    assert tg._price("NARXI 9.450 🍋")[:2] == (9450, "USD")
    assert tg._price("narxi 7800 dollor")[:2] == (7800, "USD")
    assert tg._price("NARXI 21.950")[:2] == (21950, "USD")
    assert tg._price("Narxi: 85 mln")[:2] == (85_000_000, "UZS")


def test_greeting_is_not_about_a_car_and_debt_is_heard():
    hello = ("assalomu alaykum azizlarim. mashinalarni almashtirib bo'ldingizmi? eski yilni o'tkazib olib, yangi yil muborak bo'lsin. "
             "mashina, narxlari chiqyapti deb siqilib o'tirman. gazini bosib mazza qilib yuring. sog' salomat bo'linglar")
    assert R.about_car(hello) is False and R.about_car("musiqa") is None
    say = ("onix sotuvda, kraska toza, yangi balon, salon zo'r, qirq ikki ming kilometr. to'qqiz ming yuz dollar. "
           "to'lovi necha oy qolgan dedingiz? xohlasanglar davom ettirib ketasizlar")
    assert R.about_car(say) and "9100 dollar" in R.digits(say)
    from dotavto.details import details, partial
    from dotavto.text import norm
    c = {"mk": "a", "md": "b", "y": 2024, "p": 9100.0, "x": details("Onix") | {"_say": norm(R.digits(say))}}
    partial([c])
    assert c["x"]["rs"] == 2 and "_say" not in c["x"]


def test_year_without_the_word_year():
    say = "matiz sotuvga qo'yilyapti. uch yuz yetmish to'qqiz ming km. ikki ming to'rt, bir ming ellik dollarga bosib yuborsanglar bo'ladi"
    got = R.heard(say, today=2027)
    assert (got["y"], got["p"], got["km"]) == (2004, 1050, 379000)
    assert "y" not in R.heard("narxi ikki ming o'n, kelishamiz", today=2027) and "y" not in R.heard("ikki ming besh dollar", today=2027)
