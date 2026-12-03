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
    out = []  # (alias_norm, make_slug, model_slug)
    names = {}
    for make, models in data.items():
        if make == "_":
            continue
        names[make] = (models["_name"], {})
        for slug, aliases in models.items():
            if slug == "_name":
                continue
            names[make][1][slug] = aliases[0]
            for a in aliases:
                out.append((norm(a), make, slug))
    out.sort(key=lambda t: -len(t[0]))
    return out, names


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


def display_name(make: str, model: str) -> str:
    mk, models = _models()[1][make]
    return f"{mk} {models[model]}"


def match_region(text: str):
    """-> (region, city|None) или None."""
    r = _find(_regions(), text)
    return tuple(r) if r else None
