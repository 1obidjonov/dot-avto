"""Проверка объявления, которое человек прислал боту: пост, текст или слова со скриншота.

Те же правила, что у сборщика (sources/telegram.py, details.py), но текст бывает короче и грязнее.
Сервер запускает этот файл прямо у себя (Pyodide, apps/admin/lib/py.ts): здесь только стандартная библиотека.
"""
import json
import re

from dotavto import catalog
from dotavto.details import details, partial
from dotavto.sources import telegram as tg

# На скриншоте поля OLX стоят в ряд: «Пробег: 41 500 км Коробка передач: Механическая» — ставим каждое на свою строку
_LABEL = re.compile(r"(?<=\S)\s+(?=(?:Модель|Modeli?|Год выпуска|Ishlab chiqarilgan yili|Пробег|Yurgan masofasi|Коробка передач|Uzatmalar qutisi|"
                    r"Вид топлива|Yoqilg.?i turi|Цвет|Rangi|Объем двигателя|Dvigatel hajmi|Тип кузова|Kuzov turi|Состояние машины|Количество хозяев)\s*:)", re.I)
# Ниже самого объявления сайт показывает чужие: их цены и годы к машине не относятся
_TAIL = re.compile(r"(?im)^\W*(?:похожие объявления|другие объявления|рекомендуем|все объявления автора|o.?xshash e.?lonlar|muallifning (?:boshqa|barcha) e.?lonlari).*", re.S)
_CHROME = re.compile(r"(?im)^\W*(?:\d{1,2}:\d{2}\b.{0,24}|опубликовано.*|e.?lon qo.?yilgan.*|просмотр\w*:?\s*\d+|ko.?rishlar.*|id:?\s*\d+)$")
_NUM = re.compile(r"(?<![\d.,])(\d{1,3}[., ]\d{3}|\d{4,6})(?![\d]|[.,]\d)(?!\s*(?:km|км|ming|минг|тыс|mln|млн|so|сум|сўм|yil|йил|год))", re.I)


def screen(text: str) -> str:
    """Слова со скриншота -> текст, похожий на обычное объявление."""
    text = _CHROME.sub("", _TAIL.sub("", text))
    text = _LABEL.sub("\n", text)
    text = re.sub(r"(?im)^(?:ishlab chiqarilgan yili|год выпуска)\b", "Yili", text)
    text = re.sub(r"(?im)^yurgan masofasi\b", "Probeg", text)
    text = re.sub(r"(?i)механическая", "механика", re.sub(r"(?i)автоматическая|avtomatik\b", "автомат", text))
    return re.sub(r"\n{2,}", "\n", text).strip()


def _bare_price(text: str, year: int | None) -> float | None:
    """«Кобальт 2023 10500»: короткий вопрос без знака доллара."""
    if len(text) > 80:
        return None
    ns = [int(re.sub(r"\D", "", m)) for m in _NUM.findall(text)]
    ns = [n for n in ns if 1000 <= n <= 200_000 and n != year and not (1950 <= n <= 2030)]
    return float(ns[0]) if len(ns) == 1 else None


def _year(text: str) -> int | None:
    y = tg._year(text)
    if y is None and len(text) <= 80 and (m := re.search(r"(?<!\d)(\d{2})[\s-]*(?:yil|йил|год|г\b)", text, re.I)):  # «гентра 22 йил»
        n = int(m.group(1))
        y = 2000 + n if n <= __import__("datetime").date.today().year % 100 + 1 else None
    return y


def read(text: str, rate: float = 0, ocr: bool = False) -> dict:
    """-> {ok, why?, mk, md, y, km, p, cur, f, tr, e, rg, ct, sold, x}. why: none — не о машине, buy — ищут или сдают, model — не узнали модель."""
    text = (text or "")[:6000]
    if ocr:
        text = screen(text)
    head = "\n".join(text.splitlines()[:2])
    if tg.BUY_RE.search(head) and not tg.SELL_RE.search(head) or tg.SKIP_RE.search(head):
        return {"ok": False, "why": "buy"}
    d = tg.extract(tg.Post("x", 1, None, text))
    if d is None or not d["make"]:
        mm, name = catalog.match_model(text[:400]), None
        if not mm and (mk := catalog.match_make(text[:400])):
            mm, name = mk[:2], mk[2]
        y, (p, cur, _) = _year(text), tg._price(text)
        if d is None:
            # одно слово «Malibu» в переписке — ещё не вопрос о машине
            if not mm or not (y or p or len(text) <= 40):
                return {"ok": False, "why": "none"}
            d = {"title": "", "year": y, "mileage_km": tg._mileage(text, y), "price_amount": p, "price_currency": cur, "fuel": tg._fuel(text),
                 "transmission": tg._transmission(text), "engine_l": tg._engine(text), "region": None, "city": None, "status": "sold" if tg.SOLD_RE.search(text) else "active"}
            d["region"], d["city"] = tg._location(text)
        elif not mm:
            return {"ok": False, "why": "model"}
        d |= {"make": mm[0], "model": mm[1], "model_name": name}
    mk, known = catalog._models()[1][d["make"]]
    md = "другая модель" if d["model"] == "other" else known.get(d["model"]) or catalog.clean_model(mk, d.get("model_name") or d["model"])
    y, p = d["year"] or _year(text), d["price_amount"]
    if p is None and (p := _bare_price(text, y)):
        d["price_currency"] = "USD"
    if p and d["price_currency"] == "UZS":
        p = round(p / rate) if rate else None
    x = details(text, d.get("title") or "")
    return {"ok": True, "mk": mk, "md": md, "y": y, "km": d["mileage_km"], "p": p if p and 300 <= p <= 500_000 else None, "f": d["fuel"], "tr": d["transmission"],
            "e": d["engine_l"], "rg": d["region"], "ct": d["city"], "sold": d["status"] == "sold", "x": x}


def judge(car: dict, prices: list[float], rate: float = 0) -> dict:
    """Вся ли это цена. prices — обычные цены таких же машин. -> x с rs и pay, без служебных полей."""
    it = {"mk": car["mk"], "md": car["md"], "y": car["y"] or 0, "p": car["p"], "x": dict(car["x"])}
    partial([it, *({"mk": it["mk"], "md": it["md"], "y": it["y"], "p": p, "x": {}} for p in prices)], rate)
    it["x"].pop("dp", None)
    return it["x"]


def read_json(text: str, rate: float, ocr: bool) -> str:
    return json.dumps(read(text, rate, ocr), ensure_ascii=False)


def judge_json(car: str, prices: str, rate: float) -> str:
    return json.dumps(judge(json.loads(car), json.loads(prices), rate), ensure_ascii=False)

