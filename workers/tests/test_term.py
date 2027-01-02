import math
import random

from dotavto.term import half, terms


def shelf(t, live, dead, seed=1):
    """Полка площадки: живые убывают вдвое за t дней, забытые лежат ровно."""
    r = random.Random(seed)
    return [31 + r.expovariate(math.log(2) / t) for _ in range(live)] + [r.uniform(31, 1095) for _ in range(dead)]


def test_half_finds_term_among_forgotten():
    fast, slow = half(shelf(20, 400, 600)), half(shelf(90, 400, 200))
    assert 14 < fast[0] < 28 and fast[0] <= fast[1] < 40
    assert 65 < slow[0] < 125 and slow[1] > fast[1]


def test_unknown_stays_unknown():
    assert half(shelf(20, 20, 5)) is None  # мало
    assert half(shelf(20, 0, 600)) is None  # одни забытые: срока не видно


def test_terms_keep_slow_and_unknown_cars():
    now = 30_000_000
    row = lambda mk, md, a, src="olx.uz": {"src": src, "mk": mk, "md": md, "fd": now - round(a * 1440)}  # noqa: E731
    rows = [row("Chevrolet", "Gentra", a) for a in shelf(15, 400, 600)] + [row("Kia", "K5", a) for a in shelf(80, 400, 100)] \
        + [row("Audi", "A6", 500) for _ in range(9)] + [row("Kia", "другая модель", a) for a in shelf(80, 400, 0)]
    x = terms(rows, {}, now)
    assert set(x) == {"Chevrolet|Gentra", "Kia|K5"}
    assert x["Chevrolet|Gentra"][1] == 90 and x["Kia|K5"][1] > 90
    assert x["Chevrolet|Gentra"][2] == 365 and x["Kia|K5"][2] > 650
    assert terms(rows, {"Chevrolet|Gentra": [84, 325]}, now)["Chevrolet|Gentra"][::2] == [84, 420]  # верим более долгому сроку
