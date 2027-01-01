"""Справочник марок/моделей и регионов с поиском по алиасам (самое длинное совпадение)."""
import json
import re
from difflib import get_close_matches
from functools import lru_cache, reduce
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
        if models.get("_strict"):
            continue  # «mini», «jeep», «asia» в тексте — обычные слова
        for a in models.get("_aliases", []) + [models["_name"]]:
            makes.append((norm(a), make))
        for slug, aliases in models.items():
            if slug.startswith("_"):
                continue
            names[make][1][slug] = aliases[0]
            # короткое отображаемое имя («X», «LX») само по себе не алиас — слишком многозначно
            glued = [g for a in aliases if re.fullmatch(r"[^\W\d]{4,} \d", norm(a)) and (g := norm(a).replace(" ", ""))]  # «Nexia3»
            for i, a in enumerate([*aliases, *glued]):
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


# Названия моделей, которые совпадают с обычными словами или другими товарами («Samsung Galaxy», «Free», «Star»):
# засчитываем, только если в тексте есть и марка.
AMBIGUOUS = {"galaxy", "star", "free", "atlas", "mage", "bolt", "volt", "ray", "one", "han", "seal", "dolphin", "leopard",
             "shine", "fit", "encore", "envision", "sunny", "leaf", "golf", "caddy", "rapid", "superb", "explorer", "transit",
             "focus", "patrol", "omega", "astra", "mustang", "polo", "champion", "dashing", "morning", "carnival", "porter",
             "accent", "accord", "kalina", "volga", "samara", "lavida", "max", "pro", "plus", "classic", "civic", "rio",
             "tank", "man", "rising", "marvel", "x", "s", "u", "v", "300", "500", "001", "009", "03", "5", "6", "3", "e2",
             "bingo", "c10", "c11", "c01", "c16", "t03", "t55", "t77", "t33", "b70", "t6", "j7", "l6", "l7", "l8", "l9",
             "ev6", "h1", "h5", "h6", "h9", "m6", "f7", "x3", "x5", "x6", "x7", "i3", "i5", "i7", "s30", "580", "190"}


# «Malibu руль, бар», «optra фара», «кобальт диска», «спарк ходовой» — детали от другой машины, а не модель.
_CARS = r"(?:malibu|optra|optira|gentra|jentra|[ck]obalt|onix|oniks|ne[kx]s?iya|nexia|spark|captiva|lacetti|lasetti|tracker|treker|tesla|epica|equinox|ekinox|ekinoks)"
_PART = r"(?:ru+l+|rol|pult\w*|fara\w*|stop\w*|dis[kc]\w*|[xh][oa]d[oa]v[oa]\w*|sid\w+|signal\w*|m[ao]nitor\w*|magn?itof\w*|richag\w*|megicar|mejikar|magicar|amerikanka|orig?inal)"
_PARTS = re.compile(rf"(?<=\S )(?:(?:{_CARS} (?:\d )?)(?:(?:bar|ba[rn]ni) ?)?{_PART}|(?:malibu|onix|oniks|treker|tracker) bar\b|{_PART} {_CARS}(?= (?!\d{{4}}|sotil))|{_PART} {_CARS}$)\b")


def _bare(text: str) -> str:
    """Текст для поиска модели: без деталей от других машин, «nexia.3» -> «nexia 3»."""
    return _PARTS.sub(" ", re.sub(r"(?<=[a-z])\.(?=\d)|(?<=[a-z])(?=pozi[ct]s?i)", " ", norm(text)))


def _find_alias(table, text: str):
    t = f" {_bare(text)} "
    best = None
    for alias, *rest in table:
        i = t.find(f" {alias} ")
        if i >= 0 and (best is None or len(alias) > len(best[0]) or (len(alias) == len(best[0]) and i < best[1])):
            best = (alias, i, rest)
    return best


@lru_cache(maxsize=None)
def brand(name: str) -> str | None:
    """Марка, указанная на сайте отдельным полем -> slug справочника. Совпадение только целиком."""
    data, n = json.loads((_DIR / "models.json").read_text()), norm(name)
    return next((mk for mk, v in data.items() if mk != "_" and n in {norm(a) for a in [v["_name"], *v["_aliases"]]}), None)


def match_model(text: str):
    """-> (make_slug, model_slug) или None."""
    r = _find_alias(_models()[0], text)
    if not r:
        return None
    alias, _, (make, model) = r
    if alias in AMBIGUOUS:
        t = f" {norm(text)} "
        if not any(f" {a} " in t for a, mk in _models()[2] if mk == make):
            return None
    return make, model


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


# В названии модели этим словам не место: вид техники, состояние, реклама. «NQR71PL Molokovoz» — это NQR.
_NOISE = re.compile(r"""^(?:re?sta[iy]?l\w*|restyl\w*|sro[ck]h?no|yurgani|elektr\w*|electr\w*|gibri[dt]|hybrid|germany|lakshiri|galava|yuk|mashinasi|moshinani|
    e[ks]\w*vator|samos[av]\w*|samasval|manip\w*|v[oa]d[oa]v[oa]z|molokovoz|avtokran|ref?ri[jg]\w*|tent\w*|furgon|pritsep\w*|ploshadka|schmitz|turbo|harbiy|mikroavtobus|
    matorsotiladi|zavod|kush|balon|banan|bardosh|navo|talik|pikap|euro|benz|ga|ustasi|\d+talik|\d{5,}|(?:ev)?\d{3}(?:km|ev|kv)|\d{2,4}km|ev\d{3}|km|kv|a/?t)$""", re.X)
# Марки, у которых голое число — действительно модель (008, 001, X5 не в счёт: там буквы).
_NUMERIC = {"dongfeng", "zeekr", "deepal", "lada", "gaz", "zil", "zaz", "man", "daf", "mercedes", "peugeot", "bmw", "uaz", "howo", "kamaz", "rox", "lynk-co", "baw"}

# Частые описки продавцов внутри названия: (марка, что пишут, как правильно)
_FIX = [(mk, re.compile(a, re.I), b) for mk, a, b in [
    ("chery", r"\bti[gq]o\b", "Tiggo"), ("chery", r"^8 ?pro ?max", "Tiggo 8"), ("gac", r"^ayon\b", "Aion"), ("gac", r"^i60\b", "Aion I60"),
    ("dongfeng", r"^ep ?008", "008"), ("dongfeng", r"^008 (ev|610)$", "008"), ("dongfeng", r"^fengon s?508$", "Fengon 508"),
    ("lada", r"^21 ?0[1-7]$", "2101–2107"), ("lada", r"^211[0-2]\.?$", "2110–2112"),
    ("zeekr", r"^9x ultra\+\w+$", "9X Ultra"), ("zeekr", r"^9x 70$", "9X"), ("zeekr", r"obsidion", "Obsidian"), ("zeekr", r"^x9\b", "9X"),
    ("renault", r"^captur$", "Kaptur"), ("changan", r"^(nevo|navo|qiyuan nevo) ?(?=[aq]0)", "Nevo "), ("changan", r"^(?=[aq]0\d)", "Nevo "),
    ("bmw", r"^ix(?=\d)", "iX"), ("bmw", r"^i4( .*)?$", "i4"), ("bmw", r"^iX1 .*", "iX1"), ("bmw", r"^750$", "7 Series"),
    ("bmw", r"^320$", "3 Series"), ("bmw", r"^530$", "5 Series"), ("li", r"^(L\d) (livis)$", r"\1"), ("deepal", r"^(S0\d|G318) .*", r"\1"), ("deepal", r"^07$", "S07"),
    ("daf", r"^(XF|CF) (?=\d)", r"\1"), ("isuzu", r"^(FVR) (?=\d)", r"\1"), ("isuzu", r"^NQR\w+$", "NQR"), ("isuzu", r"^R71$", "NQR"), ("isuzu", r"^SNJ$", "SNG"),
    ("lexus", r"^LX570$", "LX"), ("mg", r"^24 a\.t$", ""),
]]


@lru_cache(maxsize=None)
def clean_model(make: str, name: str | None) -> str | None:
    """Имя модели для витрины. Справочные имена не меняются; у имён из запасного разбора чиним опечатки
    и выбрасываем лишние слова. Осталось непонятно что («23000 GA») — «другая модель»."""
    slug = next((s for s, (mk, _) in _models()[1].items() if mk == make), None)
    if not slug or not name or name == "другая модель":
        return name
    known = _models()[1][slug][1]
    if name in known.values():
        return name
    name = re.sub(r"(?<=\d)(?=(pro|max|ultra)\b|promax\b)", " ", name, flags=re.I)
    fix = lambda x: reduce(lambda v, f: f[1].sub(f[2], v).strip() if f[0] == slug else v, _FIX, x)  # noqa: E731
    name = fix(name)
    if name in known.values():
        return name
    hit = next((m for a, mk, m in _models()[0] if mk == slug and f" {a} " in f" {norm(f'{make} {name}')} "), None)
    if hit:
        return known[hit]
    words = [w for w in name.split() if not _NOISE.match(norm(w).strip(".")) or norm(w) in {norm(k) for k in known.values()}]
    text = fix(" ".join(words).strip(" .+"))
    plain = {norm(v): v for v in known.values()}
    if norm(text) in plain:
        return plain[norm(text)]
    # опечатка в одной-двух буквах: Sanata -> Sonata; короткие имена не трогаем, там буква меняет модель
    if len(text) >= 5 and text.isalpha():
        near = get_close_matches(norm(text), [a for a in plain if len(a) >= 5 and a.isalpha()], 1, 0.8)
        if near:
            return plain[near[0]]
    if not text or (re.fullmatch(r"[\d. ]+", text) and slug not in _NUMERIC):
        return "другая модель"
    return text


def display_name(make: str, model: str, model_name: str | None = None) -> str:
    mk, models = _models()[1][make]
    return mk if model == "other" else f"{mk} {models.get(model) or model_name or model}"


def match_region(text: str):
    """-> (region, city|None) или None."""
    r = _find(_regions(), text)
    return tuple(r) if r else None
