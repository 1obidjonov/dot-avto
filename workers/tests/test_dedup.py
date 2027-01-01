

def test_same_site_seller():
    from dotavto.dedup import L, same
    car = lambda i, **k: L(**({"id": i, "make": 1, "model": 2, "other": False, "year": 2020, "price": 8000.0, "km": 90000, "region": "Ташкент", "phone": None,  # noqa: E731
                               "photos": [i * 0x0F0F0F0F0F0F], "seller": "5:77:белый"} | k))
    assert same(car(1), car(900, price=7800.0, km=91000)) == "seller"  # выложил ещё раз с другими фото
    assert same(car(1), car(900, seller="5:77:чёрный")) != "seller"
    assert same(car(1, km=0), car(900, km=0)) != "seller"  # новые машины у салона одинаковые
