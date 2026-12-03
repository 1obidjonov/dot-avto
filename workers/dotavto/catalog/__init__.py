"""Справочник марок/моделей и регионов с поиском по алиасам (самое длинное совпадение)."""
import json
import re
from functools import lru_cache
from pathlib import Path

from dotavto.text import norm

_DIR = Path(__file__).parent


@lru_cache
def _models():
    data = json.loads((_DIR / "models.json").read_text())
    out, makes = [], []  # (alias_norm, make_slug, model_slug), (alias_norm, make_slug)
    names = {}
    for make, models in data.items():
        if make == "_":
            continue
        names[make] = (models["_name"], {})
        for a in models.get("_aliases", []) + [models["_name"]]:
            makes.append((norm(a), make))
        for slug, aliases in models.items():
            if slug.startswith("_"):
                continue
            names[make][1][slug] = aliases[0]
            # короткое отображаемое имя («X», «LX») само по себе не алиас — слишком многозначно
            for i, a in enumerate(aliases):
                if i or len(norm(a)) > 3 or len(aliases) == 1:
                    out.append((norm(a), make, slug))
    out.sort(key=lambda t: -len(t[0]))
    makes.sort(key=lambda t: -len(t[0]))
    return out, names, makes


@lru_cache
def _regions():
    data = json.loads((_DIR / "regions.json").read_text())
    out = []  # (alias_norm, region, city|None)
    for region, spec in data.items():
        for a in spec["aliases"]:
            out.append((norm(a), region, None))
        for city, aliases in spec.get("cities", {}).items():
            for a in aliases:
                out.append((norm(a), region, city))
    out.sort(key=lambda t: -len(t[0]))
    return out


def _find(table, text: str):
    t = f" {norm(text)} "
    best = None
    for alias, *rest in table:
        i = t.find(f" {alias} ")
        if i >= 0 and (best is None or len(alias) > len(best[0]) or (len(alias) == len(best[0]) and i < best[1])):
            best = (alias, i, rest)
    return best[2] if best else None


def match_model(text: str):
    """-> (make_slug, model_slug) или None."""
    r = _find(_models()[0], text)
    return tuple(r) if r else None


def match_make(text: str):
    """Запасной разбор: марка известна, модели нет в справочнике.
    -> (make_slug, model_slug, model_name) по 1–2 словам после марки, или None."""
    t = f" {norm(text)} "
    for alias, make in _models()[2]:
        i = t.find(f" {alias} ")
        if i < 0:
            continue
        rest = re.findall(r"[a-z0-9][a-z0-9.+]*", t[i + len(alias) + 1:])
        stop = r"((19|20)\d\d|sotil\w*|prodam|prodaetsya|prodayu|full|fulll|pozi\w*|kraska|toza|mexanika|mehanika|avtomat|luxe|lyuks|rangi|yil|yili|probeg|narxi|.)"
        words = []
        for w in rest[:2]:
            if re.fullmatch(stop, w):
                break
            words.append(w)
        if not words:
            return make, "other", "другая модель"
        name = " ".join(w.upper() if len(w) <= 3 or re.search(r"\d", w) else w.capitalize() for w in words)
        return make, "-".join(words), name
    return None


def display_name(make: str, model: str, model_name: str | None = None) -> str:
    mk, models = _models()[1][make]
    return mk if model == "other" else f"{mk} {models.get(model) or model_name or model}"


def match_region(text: str):
    """-> (region, city|None) или None."""
    r = _find(_regions(), text)
    return tuple(r) if r else None
