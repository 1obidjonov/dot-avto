from dotavto import cli


def test_pack():
    a = {"id": 7, "src": "x", "t": "Kia K5 2021", "mk": "Kia", "md": "K5", "y": 2021, "km": 0, "p": 9000.0, "ph": [cli.PRE[1] + "a.jpg"], "d": "2027-01-01T10:00:30+00:00", "pc": 2}
    its = [a | {"id": i} for i in range(12)] + [a | {"id": 99, "t": "другое", "y": None, "km": None, "p": None, "ph": [], "d": None, "cl": "белый"}]
    p = cli._pack(its)
    c = p["cols"]
    get = lambda k, i: c[k][i] if isinstance(c[k], list) else c[k]["v"][c[k]["i"][i]]  # noqa: E731
    assert p["n"] == 13 and get("t", 0) is None and get("t", 12) == "другое"
    assert get("ph", 0) == "1|a.jpg" and get("mk", 3) == "Kia" and get("km", 0) == 0 and get("km", 12) is None
    assert get("d", 0) == 30_000_000 + (1798797600 // 60 - 30_000_000) and get("cl", 12) == "белый" and not get("cl", 0)


def test_typos():
    car = lambda p, **x: {"mk": "Chevrolet", "md": "Nexia", "y": 2010, "p": p, "x": x, "also": []}  # noqa: E731
    its = [car(3000 + i * 50) for i in range(9)] + [car(35000), car(350), car(500, rs=1), car(1500)]
    cli._typos(its)
    assert [i["p"] for i in its[9:]] == [None, None, 500, 1500]
