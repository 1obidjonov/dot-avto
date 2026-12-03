"""Нормализация текста: узбекская/русская кириллица -> латиница, нижний регистр, чистка."""
import re

_CYR = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "yo", "ж": "j", "з": "z",
    "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r",
    "с": "s", "т": "t", "у": "u", "ф": "f", "х": "x", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sh",
    "ъ": "", "ы": "i", "ь": "", "э": "e", "ю": "yu", "я": "ya",
    "ў": "o", "қ": "q", "ғ": "g", "ҳ": "h",
}
_APOS = re.compile(r"[ʻʼ’‘`']")


def translit(s: str) -> str:
    s = s.lower()
    return "".join(_CYR.get(ch, ch) for ch in s)


def norm(s: str) -> str:
    """Ключ для сравнения: латиница, без апострофов и мусора, одиночные пробелы."""
    s = _APOS.sub("", translit(s))
    s = re.sub(r"[^a-z0-9.+/ ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def to_int(s: str) -> int | None:
    d = re.sub(r"\D", "", s)
    return int(d) if d else None
