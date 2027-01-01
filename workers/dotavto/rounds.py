"""Круглые видео Telegram: обложка с машиной и расшифровка речи.

Первый кадр кружка — часто лицо ведущего или небо, поэтому обложку выбираем сами: кадр, где машина видна крупно и целиком.
Речь (узбекская) распознаёт открытая модель прямо на машине сборщика, наружу ничего не отправляется.
Сами видео не храним: сайт берёт свежую ссылку из поста (apps/admin/app/pub/round). В репозиторий идёт только обложка.
Тяжёлые зависимости — группа `speech` в pyproject.toml: `uv run --group speech python -m dotavto.cli rounds`.
"""
from __future__ import annotations

import io
import os
import re
from pathlib import Path

import httpx

from dotavto.sources import telegram as tg

CACHE = Path(os.environ.get("MODELS_DIR", Path.home() / ".cache/dotavto"))
# детектор предметов COCO из зоопарка ONNX (Apache-2.0)
SSD = "https://media.githubusercontent.com/media/onnx/models/main/validated/vision/object_detection_segmentation/ssd-mobilenetv1/model/ssd_mobilenet_v1_12.onnx"
PERSON, CARS = 1, {3, 6, 8}  # car, bus, truck
SIDE = 400


def fetch(http: httpx.Client, channel: str, pid: int) -> bytes | None:
    """Файл видео: ссылка живёт около суток, поэтому каждый раз берём её из виджета поста."""
    r = http.get(f"https://t.me/{channel}/{pid}", params={"embed": "1", "mode": "tme"})
    p = next((p for p in tg.parse_page(r.text, channel, rounds=True) if p.round), None) if r.status_code == 200 else None
    if not p:
        return None
    v = http.get(p.round["src"])
    return v.content if v.status_code == 200 else None


def grab(data: bytes, every: float = 1.5):
    """Кадры через каждые `every` секунд -> [(секунда, PIL.Image)]."""
    import av
    out, nxt = [], 0.0
    with av.open(io.BytesIO(data)) as c:
        for f in c.decode(video=0):
            if f.time is not None and f.time >= nxt:
                out.append((f.time, f.to_image()))
                nxt = f.time + every
    return out


_ssd = None


def warm():
    """Детектор — до потоков, чтобы не загружать его несколько раз."""
    global _ssd
    import onnxruntime as ort
    if _ssd is None:
        path = CACHE / "ssd_mobilenet_v1_12.onnx"
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            r = httpx.get(SSD, timeout=120, follow_redirects=True)
            r.raise_for_status()
            path.write_bytes(r.content)
        _ssd = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])


def _detect(im):
    import numpy as np
    warm()
    a = np.asarray(im.convert("RGB").resize((300, 300)))[None]
    got = dict(zip([o.name for o in _ssd.get_outputs()], _ssd.run(None, {_ssd.get_inputs()[0].name: a})))
    k = lambda s: next(v for n, v in got.items() if s in n)[0]  # noqa: E731
    return list(zip(k("classes").astype(int), k("scores"), k("boxes")))


def rate(found) -> float:
    """Насколько кадр годится на обложку: машина крупная, видна целиком, человек её не закрывает."""
    best = man = 0.0
    for cls, sc, (y0, x0, y1, x1) in found:
        area = max(0.0, (x1 - x0) * (y1 - y0))
        if cls in CARS and sc > 0.4:
            # упирается в край кружка — это кусок машины, а не машина
            cut = sum((x0 < 0.03, y0 < 0.03, x1 > 0.97, y1 > 0.97))
            best = max(best, float(sc) * min(area, 0.55) * (1 - 0.2 * cut))
        elif cls == PERSON and sc > 0.5:
            man = max(man, float(area))
    return best - 0.5 * man if best else -man


def cover(data: bytes) -> bytes | None:
    """Лучший кадр -> webp. None — машины в видео не нашли: пусть будет обложка Telegram."""
    top = max(((rate(_detect(im)), -t, im) for t, im in grab(data)), key=lambda x: x[:2], default=None)
    if top is None or top[0] <= 0.05:
        return None
    im, out = top[2].convert("RGB"), io.BytesIO()
    im.resize((SIDE, SIDE)).save(out, "WEBP", quality=74, method=6)
    return out.getvalue()


# ---------- речь ----------

# islomov/rubaistt_v2_medium, Apache-2.0: узбекская речь с русскими словами. Версия закреплена в refresh-data.yml
_asr = None


def _model():
    """Модель в быстром формате готовит шаг `speech model` в refresh-data.yml, дальше она живёт в кэше Actions."""
    global _asr
    if _asr is None:
        from faster_whisper import WhisperModel
        _asr = WhisperModel(str(CACHE / "rubaistt"), device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
    return _asr


def listen(data: bytes) -> str:
    seg, _ = _model().transcribe(io.BytesIO(data), language="uz", beam_size=5, vad_filter=True, condition_on_previous_text=False)
    return re.sub(r"\s+", " ", " ".join(s.text.strip() for s in seg)).strip()


_ONES = {w: i for i, w in enumerate("nol bir ikki uch to'rt besh olti yetti sakkiz to'qqiz".split())}
_TENS = {w: (i + 1) * 10 for i, w in enumerate("o'n yigirma o'ttiz qirq ellik oltmish yetmish sakson to'qson".split())}
_WORD = re.compile(r"[a-z']+|\d+(?:[.,]\d{3})*|[^\sa-z'\d]+")


def _num(w: str) -> tuple[str, int, bool] | None:
    """Слово -> (разряд, значение, порядковое ли). «yettinchi», «to'rtinchi», «yigirmanchi» — порядковые."""
    if re.fullmatch(r"\d+(?:[.,]\d{3})*", w):
        return "d", int(re.sub(r"\D", "", w)), False
    for o, b in ((False, w), (True, re.sub(r"i?nchi$", "", w))):
        if o and b == w:
            break
        for c in (b, {"ikk": "ikki", "olt": "olti", "yett": "yetti"}.get(b, b)):
            if c in _ONES:
                return "1", _ONES[c], o
            if c in _TENS:
                return "10", _TENS[c], o
            if c in ("yuz", "ming"):
                return c, 0, o
    return None


def numbers(text: str) -> list[tuple[int, int, int, bool]]:
    """Числа словами и цифрами -> [(значение, с какого слова, по какое, порядковое)]. Слова — по _WORD."""
    ws, out, i = _WORD.findall(_norm(text)), [], 0
    while i < len(ws):
        if not (n := _num(ws[i])):
            i += 1
            continue
        start, total, cur, last, hund, done = i, 0, 0, 10 ** 9, False, False
        while i < len(ws) and not done and (n := _num(ws[i])):
            k, v, o = n
            if k == "ming":
                if total or last == 0:
                    break
                total, cur, last, hund = (cur or 1) * 1000, 0, 1000, False
            elif k == "yuz":
                if cur >= 10 or hund or last == 0:
                    break
                cur, last, hund = (cur or 1) * 100, 100, True
            else:
                size = 1 if k == "1" else 10 if k == "10" else 0
                if k == "d" and i > start or k != "d" and size >= last or k == "1" and v == 0 and i > start:
                    break
                cur, last = cur + v, size or 1
                if k == "d":
                    last = 5  # после цифр — только «yuz» / «ming»
                    if cur >= 1000:
                        last = 0
            i += 1
            done = o
        if i == start:
            i += 1
            continue
        out.append((total + cur, start, i, done))
    return out


def digits(text: str) -> str:
    """«yigirma oy to'rt ming» -> «20 oy 4000»: тогда речь читают те же правила, что и текст объявления."""
    ws = _WORD.findall(_norm(text))
    for v, a, b, _ in reversed(numbers(text)):
        ws[a:b] = [str(v)]
    return " ".join(ws)


# О чём говорят, когда показывают машину. «Mashina» и «narx» не считаем: их скажут и в поздравлении с праздником.
_TALK = [re.compile(r) for r in (
    r"\bkrask|\bpetno|\bpodkras", r"\bbal+on", r"\bsalon", r"\bmotor", r"\b[kq]arobka", r"\bprobeg|\byurgan|\bkm\b|\bkilometr", r"\bgaz(?:i|lar|i bor)\b|\bmetan|\bprop+an|\bparapan",
    r"\bchexol|\bpolik|\bko[v']rik", r"\bpozitsiya", r"\bgen(?:i|eral\w*)?\b|\bdoveren", r"\bdis[kc]a", r"\blyuk", r"\bbenzin|\bdizel|\belektromobil|\bgibrid", r"\bmonitor|\bkamera",
    r"\b[xh]ad[ao]voy|\bxodovoy", r"\btonirovka|\btanirovka", r"\bdol+ar", r"\bishlab chiqa", r"\bideal", r"\bavtomat|\bmexanika", r"\bsotuv|\bsotil", r"\bmedjika|\bpult", r"\bkuzov|\bdetal|\bkapot", r"\bhaydal")]
_HOLIDAY = re.compile(r"muborak|bayram|tabrik|yangi yil")


def about_car(say: str, known: bool = False) -> bool | None:
    """Ролик про машину? None — речи почти нет (музыка, шум): решить нельзя. Поздравления и реклама канала -> False."""
    t = _norm(say)
    if len(t.split()) < 12:
        return None
    return sum(bool(rx.search(t)) for rx in _TALK) >= (3 if _HOLIDAY.search(t) else 2) - known


def on_topic(say: str | None) -> bool:
    """Верить ли ролику: нет, только если в нём явно говорят не о машине."""
    from dotavto.catalog import match_model
    return not say or about_car(say, bool(match_model(say))) is not False


def _norm(t: str) -> str:
    return re.sub(r"[ʻʼ’‘`´]", "'", t.lower())


def mask(text: str) -> str:
    """Номер, сказанный вслух, в расшифровку не попадает: три числа подряд и больше, в сумме от семи цифр."""
    low = _norm(text)
    spans = [(m.start(), m.end()) for m in _WORD.finditer(low)]
    runs: list[list] = []
    for v, a, b, _ in numbers(text):
        if runs and a - runs[-1][-1][2] <= 1 and all(re.fullmatch(r"[^\w]*", low[spans[j][0]:spans[j][1]]) for j in range(runs[-1][-1][2], a)):
            runs[-1].append((v, a, b))
        else:
            runs.append([(v, a, b)])
    for r in reversed(runs):
        if len(r) >= 3 and sum(len(str(v)) for v, *_ in r) >= 7 or any(len(str(v)) >= 7 for v, *_ in r):
            text = text[:spans[r[0][1]][0]] + "●●●" + text[spans[r[-1][2] - 1][1]:]
    return tg.mask_contacts(text)


def heard(text: str, year: int | None = None, today: int | None = None) -> dict:
    """Расшифровка -> то, что в ней сказано уверенно: {y, km, p, f, tr}. Сомнительное не берём."""
    from collections import Counter
    from datetime import date
    today = today or date.today().year
    ws, out = _WORD.findall(_norm(text)), {}
    ys, kms, ps, bare = Counter(), Counter(), Counter(), set()
    for v, a, b, _ in numbers(text):
        nxt, nx2 = (ws[b] if b < len(ws) else ""), (ws[b + 1] if b + 1 < len(ws) else "")
        if 1970 <= v <= today + 1 and re.fullmatch(r"yil(gi|da|i|lik)?", nxt) and not nx2.startswith("bosh"):
            ys[v] += 1
        elif nxt in ("km", "kilometr", "kilometrga") or nxt.startswith("yurgan") and v >= 1000:
            kms[v] += 1
        elif nxt.startswith("dol") and 300 <= v <= 200_000:
            ps[v] += 1
        elif 2001 <= v <= today + 1 and not re.match(r"dol|aqsh|ga$|dan$|km|kilo|ming|mln|million|so'm|sum|ta$|yil", nxt) and not (a and re.match(r"narx|pul", ws[a - 1])):
            bare.add(v)  # «matiz, ikki ming to'rt, bir ming ellik dollarga» — год сказали без слова «yil»
    one = lambda c: c.most_common(1)[0][0] if c and (len(c) == 1 or c.most_common(2)[0][1] > c.most_common(2)[1][1]) else None  # noqa: E731
    if y := one(ys) or (bare.pop() if len(bare) == 1 and not ys else None):
        out["y"] = y
    y = year or y
    km = one(kms)
    # «402 000 км» у двухлетней машины — ослышались
    if km and 1000 <= km <= 700_000 and (not y or km <= 80_000 * (today - y + 1)):
        out["km"] = km
    if p := one(ps):
        out["p"] = p
    t = " ".join(ws)
    has = lambda rx: any(not re.match(r"(?:\W*[\w']+){0,2}\W*\b(yo'q|emas)\b", t[m.end():]) for m in re.finditer(rx, t))  # noqa: E731
    if has(r"\bmetan\w*"):
        out["f"] = "methane_petrol"
    elif has(r"\b(?:p[ar]{1,3}pan|parapar)\w*") or has(r"\bgaz\s?balon\w*"):
        out["f"] = "gas_petrol"
    if has(r"\b(?:avtomat|aftomat)\b"):
        out["tr"] = "automatic"
    elif has(r"\bmexanika\w*"):
        out["tr"] = "manual"
    return out


def clean_paint(text: str) -> bool:
    return bool(re.search(r"\bkrask\w*(?:\s+[\w']+){0,3}\s+toza\b", _norm(text)))
