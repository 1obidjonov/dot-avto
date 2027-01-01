"""Пост «#Легковой MATIZ» с номером перекупщика не должен забирать год и цену другого его Matiz."""
from dotavto.dedup import L, cluster, same


def car(i, **k):
    return L(**{"id": i, "make": 1, "model": 2, "other": False, "year": 2009, "price": 1550.0, "km": 300_000, "region": None, "phone": "x"} | k)


def test_bare_post_is_not_glued_by_phone():
    bare = car(1, year=None, price=None, km=None)
    assert same(bare, car(2)) is None and same(car(3, km=None), car(4, price=None)) is None
    assert same(car(5), car(6, price=1500.0)) == "phone" and same(car(7, km=None), car(8)) == "phone"
    assert same(car(9, year=2004, price=1050.0, km=None), car(10)) is None  # год и цену назвали в видео


def test_post_without_year_is_not_a_bridge():
    ph = dict(photos=[0xABCDEF0123456789])
    groups, _ = cluster([car(1, **ph), car(2, year=None, **ph), car(3, year=2011, **ph)])
    assert sorted(map(len, groups)) == [1, 2]
