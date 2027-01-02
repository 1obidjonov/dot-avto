from dotavto import check
from dotavto.history import DAY, chain, drop, passport, sellers, usual_days

T = 30_000_000


def row(day, p, km=80_000, ph="a", photos=(), src=1, off=False, edits=()):
    return {"url": f"u{day}{src}{ph}", "t": T + day * DAY, "p": p, "km": km, "ph": ph, "photos": list(photos), "src": src, "off": off,
            "edits": [(T + d * DAY, a, b) for d, a, b in edits]}


def go(main, *rest, now=40, km=80_000, p=None):
    return passport(main, [main, *rest], T + now * DAY, p or main["p"], km)


def test_price_goes_down():
    x = go(row(30, 11_000), row(5, 12_000, off=True), row(20, 11_500))
    assert [p for _, p in x["hs"]] == [12_000, 11_500, 11_000] and x["dn"] == 1000 and x["fd"] == T + 5 * DAY


def test_edit_of_the_post():
    x = go(row(10, 11_000, edits=[(30, 12_000, 11_000)]), p=11_000)
    assert x["hs"] == [[T + 10 * DAY, 12_000], [T + 30 * DAY, 11_000]] and x["dn"] == 1000


def test_not_a_discount():
    assert "hs" not in go(row(30, 11_000), row(5, 11_040))                       # округление
    assert "hs" not in go(row(30, 11_000), row(5, 28_000))                       # опечатка или другая машина
    assert "dn" not in go(row(30, 11_000), row(20, 12_000), row(5, 11_000))      # подняли и вернули
    assert "dn" not in go(row(30, 11_000), row(5, 12_000), now=70)               # давно
    assert "hs" not in go(row(30, 11_000, src=1), row(30, 11_500, src=2))        # разные цены в один день
    assert "hs" not in go(row(30, 11_000), row(5, 12_000, ph="b"))               # чужой номер и фото не сошлось
    assert "hs" not in go(row(30, None), row(5, 12_000), p=11_000)               # цену назвали в видео: сверить не с чем
    assert chain([], 5000) == [] and drop([[T, 5000]], T) is None


def test_sold_before():
    f = (0b1011 << 50,)
    x = go(row(100, 11_000, km=90_000, photos=f), row(5, 10_000, km=82_000, ph="b", photos=f, off=True), now=101, km=90_000)
    assert x["bf"] == [T + 5 * DAY, 10_000, 82_000] and "hs" not in x and x["fd"] == T + 100 * DAY and "kw" not in x
    assert "bf" not in go(row(100, 11_000, photos=f), row(5, 10_000, ph="b", photos=f), now=101)  # висит до сих пор


def test_mileage():
    assert go(row(30, 11_000, km=98_000), row(5, 11_000, km=145_000, off=True), km=98_000)["kw"] == [T + 5 * DAY, 145_000]
    assert "kw" not in go(row(30, 11_000, km=98_000), row(5, 11_000, km=101_000), km=98_000)
    assert "kw" not in go(row(30, 11_000, km=18_000), row(5, 11_000, km=180_000), km=18_000)  # лишний ноль


def test_usual_days():
    cars = [(0, d, True) for d in (3, 5, 8, 10, 12) for _ in range(6)] + [(0, 15, False)] * 30
    assert usual_days(cars) == (12, 30)                       # половина ушла к 12-му дню; по одним проданным вышло бы 8
    assert usual_days(cars[:10]) is None
    assert usual_days([(0, 4, True)] * 25 + [(0, 60, False)] * 75) is None  # половина ещё не продана


def test_read_keeps_the_post():
    html = ('<div class="tgme_widget_message" data-post="k/7"><div class="tgme_widget_message_text">Cobalt 2020 narxi 9500$ +998 90 000 00 01{}</div>'
            '<time datetime="2026-12-01T10:00:00+00:00"></time></div>')
    v, _, post = check.read(html.format(""), "k")
    assert v == "ok" and post.id == 7 and check.verdict(html.format(""), "k") == ("ok", None)
    assert check.read(html.format(" …"), "k")[2] is None     # текст обрезан: цену по нему не сверяем


def test_cars_of_one_seller():
    cars = [{"id": i, "d": f"2026-12-0{i}"} for i in (1, 2, 3, 4)]
    sellers(cars, {1: "a", 2: "a", 3: "a", 4: "b"})
    assert [(c["sl"], c["so"]) for c in cars] == [(3, [3, 2]), (3, [3, 1]), (3, [2, 1]), (1, [])]
