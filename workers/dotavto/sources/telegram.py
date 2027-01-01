"""Telegram: сбор публичных каналов через веб-превью t.me/s/<channel> (без аккаунта).

Страница отдаёт ~20 последних постов; листаем назад параметром ?before=<post_id>.
"""
import hashlib
import hmac
import os
import re
from dataclasses import dataclass, field
from datetime import datetime

import httpx
from selectolax.lexbor import LexborHTMLParser as HTMLParser

from dotavto import catalog
from dotavto.text import norm, to_int

PARSER_VERSION = 12
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"


# ---------- страница канала -> посты ----------

@dataclass
class Post:
    channel: str
    id: int
    date: datetime | None
    text: str
    photos: list[str] = field(default_factory=list)
    views: str | None = None
    reply_to: int | None = None  # ответ на пост этого канала (так каналы пишут «сотилди» под объявлением)
    struck: bool = False         # в тексте есть зачёркивание — так часто помечают проданное
    photo_hashes: list[int] | None = None  # группы через аккаунт: хэш миниатюры (ссылок на фото там нет)
    round: dict | None = None    # круглое видео: {"id": пост, "s": секунд, "th": обложка, "src": файл}
    rounds: list[dict] = field(default_factory=list)  # круглые видео, которые относятся к этому объявлению (pair_rounds)


_BG = re.compile(r"background-image:url\('([^']+)'\)")


def _round(msg, pid: int) -> dict | None:
    v = msg.css_first("video.tgme_widget_message_roundvideo")
    if v is None or not v.attributes.get("src"):
        return None
    th, du = msg.css_first(".tgme_widget_message_roundvideo_thumb"), msg.css_first(".tgme_widget_message_roundvideo_duration, .message_video_duration")
    t = re.search(r"(\d+):(\d\d)", du.text()) if du else None
    bg = _BG.search(th.attributes.get("style") or "") if th else None
    return {"id": pid, "s": int(t[1]) * 60 + int(t[2]) if t else 0, "th": bg[1] if bg else None, "src": v.attributes["src"]}


def parse_page(html: str, channel: str, rounds: bool = False) -> list[Post]:
    """rounds — отдавать и круглые видео (посты без текста)."""
    tree = HTMLParser(html)
    posts = []
    for msg in tree.css("div.tgme_widget_message[data-post]"):
        pid = int(msg.attributes["data-post"].rsplit("/", 1)[1])
        t = msg.css_first("time[datetime]")
        date = datetime.fromisoformat(t.attributes["datetime"]) if t else None
        tnode = msg.css_first(".tgme_widget_message_text")
        if tnode is None:
            if rounds and (rv := _round(msg, pid)):
                posts.append(Post(channel, pid, date, "", round=rv))
            continue
        # <br> -> перенос строки, остальное — текст
        raw = tnode.html or ""
        struck = bool(re.search(r"<(s|del|strike)>", raw))
        raw = re.sub(r"<br\s*/?>", "\n", raw)
        text = HTMLParser(raw).text(separator="").strip()
        photos = re.findall(r"background-image:url\('([^']+)'\)",
                            " ".join(p.attributes.get("style", "") for p in msg.css(".tgme_widget_message_photo_wrap")))
        v = msg.css_first(".tgme_widget_message_views")
        r = msg.css_first("a.tgme_widget_message_reply")
        m = re.search(rf"t\.me/{re.escape(channel)}/(\d+)", r.attributes.get("href") or "", re.I) if r else None
        posts.append(Post(channel, pid, date, text, photos, v.text() if v else None, int(m.group(1)) if m else None, struck))
    return posts


NEAR = 15 * 60  # видео и текст одного объявления выкладывают подряд


def pair_rounds(posts: list[Post]) -> list[Post]:
    """Круглые видео -> к своим объявлениям. Каналы выкладывают их парой: видео, за ним текст с ценой и номером
    (часто ответом на видео), реже наоборот. Ответ — точная связь; без него берём соседний текст,
    а сторону (до или после видео) канал выбирает сам: где тексты ближе по времени. -> только посты с текстом."""
    seq = sorted({p.id: p for p in posts}.values(), key=lambda p: p.id)
    vids, by_id = {p.id: p for p in seq if p.round}, {p.id: p for p in seq}
    ads = {p.id for p in seq if not p.round and len(p.text) >= 12 and not SOLD_NOTE_RE.search(p.text)}
    used: set[int] = set()

    def give(ad: Post, run: list[Post]):
        ad.rounds = [v.round for v in run][-3:]
        used.update(v.id for v in run)

    def side(i: int, step: int) -> tuple[Post, float] | None:
        """Ближайший текст объявления с этой стороны видео: между ними могут быть только другие круглешки и посты без текста."""
        j = i + step
        while 0 <= j < len(seq) and (seq[j].round or seq[j].id not in ads):
            j += step
        if not 0 <= j < len(seq) or not seq[j].date or not seq[i].date:
            return None
        gap = abs((seq[j].date - seq[i].date).total_seconds())
        return (seq[j], gap) if gap <= NEAR else None

    def back(v: Post) -> list[Post]:
        """Видео, снятые подряд для одной машины: предыдущее — в ту же минуту-другую и тоже без своего текста."""
        run, i = [v], seq.index(v)
        while i and seq[i - 1].round and seq[i - 1].id not in used and seq[i - 1].date and (run[0].date - seq[i - 1].date).total_seconds() <= 90:
            i -= 1
            run.insert(0, seq[i])
        return run

    replied = {p.reply_to for p in seq if p.id in ads and p.reply_to in vids}
    for p in seq:
        if p.id in ads and p.reply_to in vids:
            give(p, [v for v in back(vids[p.reply_to]) if v.id == p.reply_to or v.id not in replied])
    free = [i for i, p in enumerate(seq) if p.round and p.id not in used]
    near = [(side(i, 1), side(i, -1)) for i in free]
    after = sum(1 for a, b in near if a and (not b or a[1] <= b[1]))
    step = 1 if after * 2 >= sum(1 for a, b in near if a or b) else 0
    for i, (a, b) in zip(free, near):
        hit, other = (a, b) if step else (b, a)
        if not hit and other and other[1] <= 120 and not other[0].rounds:
            hit = other  # против привычки канала — только вплотную
        if hit and seq[i].id not in used and not (hit[0].rounds and hit[0].reply_to in vids):
            hit[0].rounds = [*hit[0].rounds, seq[i].round][-3:]
            used.add(seq[i].id)
    return [p for p in posts if not by_id[p.id].round]


def fetch_page(client: httpx.Client, channel: str, before: int | None = None) -> str:
    params = {"before": before} if before else None
    r = client.get(f"https://t.me/s/{channel}", params=params)
    r.raise_for_status()
    return r.text


def client() -> httpx.Client:
    return httpx.Client(headers={"User-Agent": UA}, timeout=30, follow_redirects=True)


# ---------- текст поста -> объявление ----------

# +998 90 123 45 67, 90 123 45 67, (90) 1234567, 901234567 — коды мобильных операторов UZ
PHONE_RE = re.compile(r"(?<![\d+])(?:\+?\s?998[\s\-()]*\(?\d{2}\)?|\(?(?:20|33|50|55|61|62|66|69|70|71|73|75|77|78|79|87|88|9\d)\)?)"
                      r"[\s\-.]*\d{3}[\s\-.]*\d{2}[\s\-.]*\d{2}(?!\d)")
USER_RE = re.compile(r"@[A-Za-z][A-Za-z0-9_]{4,31}")
SELL_RE = re.compile(r"(sotila|сотила|сотил|продаж|продаю|продаётся|продается|sotuv|сотув|sotaman|сотаман)", re.I)
SOLD_RE = re.compile(r"(sotildi|(?<!\w)[sсc]\W{1,3}[oо]\W{1,3}[tт]\W{1,3}[iи]\W{1,3}[lл]\W{1,3}[dд]\W{1,3}[iи](?!\w)|(?<!\w)п\W{1,3}р\W{1,3}о\W{1,3}д\W{1,3}а\W{1,3}н|сотилди|sotilib\s*bo|сотилиб\s*бў|сотилибди|sotilibdi|sotilgan|сотилган|продано|продана|продан\b|sold\b|"
                     r"\b(?:baraka|барака)\s+(?:b\W?[ou]\W?(?:ldi|pti|lib|lgan|lipti)|б\W?[оуўё]\W?(?:лди|пти|либ|лган|липти)))", re.I)  # «барака бўлди» = продали
# «2023 yil Gentra 10400$ ga baraka bo'pti tabriklaymiz» — канал хвалится сделкой: это не объявление
SOLD_NOTE_RE = re.compile(r"baraka\s+bo\W?pti\s+tabriklaymiz", re.I)
SKIP_RE = re.compile(r"(арендага|ijaraga|ижарага|ijaraga|аренда|в аренду|yangi avtomobillar|новые автомобили|автосалон|avtosalon)", re.I)
BUY_RE = re.compile(r"(olamiz|оламиз|olaman|оламан|куплю|kerak|керак|выкуп)", re.I)


def phone_hash(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)[-9:]
    key = os.environ.get("PHONE_HMAC_KEY", "dev-only-key").encode()
    return hmac.new(key, digits.encode(), hashlib.sha256).hexdigest()[:32]


def store_contacts() -> bool:
    """Контакты в открытом виде — только на UZ-сервере (STORE_CONTACTS=1). Вне UZ — маска и хеш."""
    return os.environ.get("STORE_CONTACTS") == "1"


def mask_contacts(text: str) -> str:
    text = PHONE_RE.sub("+998 ●● ●●● ●● ●●", text)
    text = re.sub(r"(?<![\d●])\+?(?:998\d{6,9}|\d{9})(?!\d)", "●●●●●●●●●", text)  # опечатки: «998674847», «+99888001015»
    text = re.sub(r"\+\d[\d\s\-()]{8,16}\d", "+●●● ●●● ●● ●●", text)  # иностранные: +7 999 …
    return USER_RE.sub("@●●●", text)


def _field(text: str, keys: str) -> str | None:
    """Значение строки вида «<эмодзи> Ключ: значение»."""
    m = re.search(rf"(?im)^[^\w\n]*(?:{keys})\s*[:\-–]?\s*(.+)$", text)
    return m.group(1).strip() if m else None


def _year(text: str) -> int | None:
    v = _field(text, r"йили|yili|год|года|йил|yil")
    for src in filter(None, [v, text[:120]]):
        m = re.search(r"\b(19[5-9]\d|20[0-2]\d)(?!\d|\s?\$)", src)  # «2008YIL» без пробела
        if m and int(m.group(1)) <= __import__("datetime").date.today().year + 1:
            return int(m.group(1))
    return None


def _mileage(text: str, year: int | None = None) -> int | None:
    v = _field(text, r"пробег|пробеги|probeg|probegi|probek|пробек|юрган|юргани|yurgan|yurgani")
    if v and re.search(r"salondan|салондан|bez probeg|без пробег|probegsiz|пробегсиз|yangi|новая", v, re.I):
        return 0  # «салондан уйга» — новая машина
    if not v or not re.search(r"\d", v):
        # без поля: «120 000 км юрган»; запас хода и расход не путаем с пробегом
        m = next((m for ln in text.splitlines() if not re.search(r"zapas|запас|sarf|расход|soat|соат|zaryad|заряд|electro|электро|batar", ln, re.I)
                  for m in [re.search(r"(\d[\d .,]{0,9})\s*(минг|ming|тыс\w*)?\s*(km|км)\b(?!\s*/)", ln, re.I)] if m), None)
        if not m:
            return None
        v = m.group(0)
    n = norm(v)
    n = re.sub(r"(?<=\d)[.,](?=\d{3}(?!\d))", "", n)  # 42.000 / 42,000 / 300.000км -> 42000
    m = re.search(r"(\d[\d ,.]*)", n)
    if not m:
        return None
    try:
        num = float(m.group(1).replace(" ", "").rstrip("."))
    except ValueError:
        return None
    old = year is not None and year <= 2022
    if re.search(r"\d\s*(ming|min|tis|tys|k)\b", n) or (num < 500 and "km" not in n) or (old and 0 < num < 1000):
        num *= 1000  # «45 минг», «45 мин», «45»; «249 km» у машины 2009 года — это тысячи
    return int(num) if 0 <= num <= 1_000_000 else None


# Сумма в строке — не цена машины: потратили на доработки, купили когда-то, взнос, платёж в месяц, залог за аренду.
_SPENT = re.compile(r"(қўй(ил|ган)|qo.?y(il|gan)|қуй(ил|ган)|quy(il|gan)|тақилган|taqilgan|урил|uril|установ|поставил|вложил|вложено|потрат|"
                    r"sarfla|сарфла|ketgan|кетган|ketkan|кеткан|qilingan|қилинган|ремонт|remont|olingan|олинган|olganman|олганман|"
                    r"купил|брал|oyiga|ойига|в месяц|ежемес|oylik|ойлик|\d\s*(oy|ой)\b|boshiga|бошига|bowga|bosh\s*to.?lov|"
                    r"взнос|vznos|puli\s*bor|пули\s*бор|boriga|борига|nasiya|насия|залог|zalog|аренд|arend|\d\s*\$?\s*arzon|\d\s*\$?\s*арзон)", re.I)
_ASK = re.compile(r"(нарх|narx|цена|price|kelish|келиш|торг|torg|окончат|final|sotiladi|сотилади|срочно|srochno|ками\s*бор|kami\s*bor)", re.I)
_AMT = r"(\d{1,3}(?:(?:[,.] |[\s,.])\d{3})+(?!\d)|\d+(?:[.,]\d+)?)"


_MONEY = re.compile(r"(?<=\d)\s*(?:[💸🍋💵💰]|dol+[oa]r\w*|дол+[оа]р\w*|бакс\w*)", re.I)  # «4150💸», «9.450 🍋», «7800 dollor»


def _usd(line: str):
    n = _MONEY.sub("$", line.lower())
    m = re.search(_AMT + r"\.?\s*(\$|у\.?е|y\.?e|usd|долл)", n) or re.search(r"\$\s*" + _AMT, n)
    if not m:
        return None
    raw = re.sub(r"[\s,.]+(?=\d{3}\b)", "", m.group(1))  # 8,000 / 12.500 / 13 500 -> тысячи
    try:
        amt = float(raw.replace(",", "."))
    except ValueError:
        return None
    return amt * 1000 if amt < 300 else amt  # «12.5k$», «8 минг $»


_SOM = re.compile(r"(?<![\d.,+])(\d{1,3}(?:[ .,]\d{3}){2,3})(?![\d]|[.,]\d)")  # «30.000.000 so'm»
_BARE = re.compile(r"(?:нарх\w*|narx\w*|цена|price)\W{0,5}(\d{1,3}[., ]?\d{3})(?!\d|[.,]\s?\d)(?!\s*(?:so|сў|су|sum|min|мин|mln|млн|mil|мил|km|км|yil|йил))", re.I)
_KAMI = re.compile(r"(?im)^\W*(\d{1,3}[., ]?\d{3})\W*(?:oxiri\W*|охири\W*)?(?:ками|kami|келиш|kelish)")  # «6100 ками бор» отдельной строкой


def _price(text: str):
    """-> (amount, currency, note). Из всех сумм в долларах выбираем цену машины, а не стоимость доработок."""
    v = _field(text, r"нархи|narxi|нарх|narx|цена|price") or ""
    best = None
    lines = ([v] if v else []) + [ln for ln in text.splitlines() if "$" in ln or _MONEY.search(ln) or "у.е" in ln.lower() or "y.e" in ln.lower()]
    for i, line in enumerate(lines):
        amt = _usd(line)
        if amt is None:
            continue
        score = (3 if i == 0 and v else 0) + (2 if _ASK.search(line) else 0) - (5 if _SPENT.search(line) else 0)
        if len(re.sub(r"[\d\s,.$]", "", line)) <= 20:
            score += 1  # «18.000$ kelishamiz» — строка почти из одной суммы
        if best is None or score > best[0]:  # при равенстве — первая сумма в тексте (рассрочка: первый взнос)
            note = re.sub(r"[\d\s,.$]+|у\.?е\.?|y\.?e\.?|usd", " ", line.lower()).strip(" :-") or None
            best = (score, amt, note)
    if best:
        return best[1], "USD", best[2]
    if v and not _SPENT.search(v) and (m := re.fullmatch(r"\D{0,6}(\d{1,3}[., ]?\d{3})\D{0,12}", v)) and not re.search(r"млн|mln|million|сум|сўм|so.?m|sum|yil|йил", v, re.I):
        if 1000 <= (amt := int(re.sub(r"\D", "", m.group(1)))) <= 150_000:
            return float(amt), "USD", None  # «NARXI 21.950» — у цены в поле валюту часто не пишут, и это доллары
    for line in ([v] if v else []) + [ln for ln in text.splitlines() if re.search(r"нарх|narx|цена|so.?m\b|сўм|сум|\bкел|\bkel", ln, re.I)]:
        for m in _SOM.finditer(line):  # сумы целиком: платёж в месяц и первый взнос — не цена
            if not _SPENT.search(line) and 5_000_000 <= (amt := int(re.sub(r"\D", "", m.group(1)))) <= 5_000_000_000:
                return float(amt), "UZS", None
    if (m := _BARE.search(text) or _KAMI.search(text)) and not _SPENT.search(text[m.start():m.end() + 12]):  # «…янги аккумулятор, нархи 11500 савдоси бор»
        raw = m.group(1)
        if 1000 <= (amt := int(re.sub(r"\D", "", raw))) <= 150_000:
            return float(amt), "USD", None
    for line in lines + [ln for ln in text.splitlines() if _ASK.search(ln) and not _SPENT.search(ln)]:
        m = re.search(r"(\d[\d\s,.]*)\s*(млн|mln|mil+i?on|мил+и?он)", line.lower())
        if m:
            raw = m.group(1).strip().replace(" ", "")
            if re.fullmatch(r"\d{1,3}([.,]\d{3}){2,}", raw):  # «150.000.000 млн» — уже в сумах
                return float(re.sub(r"\D", "", raw)), "UZS", None
            try:
                n = float(raw.replace(",", "."))
                return (n * 1000 if n < 5 and re.fullmatch(r"\d[.,]\d{3}", raw) else n) * 1_000_000, "UZS", None  # «1.280 млн» — миллиард с лишним
            except ValueError:
                continue
    return None, None, None


_HYBRID = re.compile(r"\b(gibrid\w*|hybrid\w*|phev|dm ?i|dmi|range ?extender|erev|posledovatel\w*)\b")
# «электро» — топливо, а не «электро-стеклоподъёмники / электро-пакет / электрозеркала»
_ELECTRIC = re.compile(r"\b(elektromobil\w*|electric|electro|elektro|elektr|ev)\b(?!\s*(oyna|oynalar|paket|ko.?zgu|zerkal\w*|privod|stekl\w*|rul|lyuk|bagaj\w*|podogrev))")


def _fuel(text: str) -> str | None:
    field = _field(text, r"ёқилғи|yoqilgi|yoqilg.i|топливо|ёкилги")
    n, full = norm(field or text), norm(text)
    gas = bool(re.search(r"propan|metan|gaz", n))
    el = bool(_ELECTRIC.search(n))
    # «бензин + электро», «гибрид» где угодно в тексте, DM-i / PHEV — гибрид, даже если в поле топлива написано «электро»
    if _HYBRID.search(n) or _HYBRID.search(full) or el and "benzin" in n:
        return "hybrid"
    if el:
        return "electric"
    if "dizel" in n or "diesel" in n:
        return "diesel"
    if "metan" in n:
        return "methane_petrol"
    if gas and "benzin" in n:
        return "gas_petrol"
    if "benzin" in n:
        return "petrol"
    if gas:
        return "gas_petrol"  # «Ёқилғиси: газ» — пропан на бензиновом моторе
    return None


def _transmission(text: str) -> str | None:
    n = norm(text)
    if re.search(r"\b(a/t|at|avtomat|automatic)\b", n):
        return "automatic"
    if re.search(r"\b(m/t|mt|mexanika|mehanika|mekhanika)\b", n):
        return "manual"
    return None


def _engine(text: str) -> float | None:
    v = _field(text, r"мотор|motor|двигатель|объем|объём|hajmi|ҳажми")
    if v:
        m = re.search(r"(\d[.,]\d)", v)
        if m:
            return float(m.group(1).replace(",", "."))
    return None


def _location(text: str):
    line = _field(text, r"манзил|manzil|адрес|город|шахар|shahar") or ""
    for ln in text.splitlines():
        if re.match(r"^\s*(🏠|🚩|📍|🏙|🌆)", ln):
            line = line or ln
    tags = " ".join(re.findall(r"#(\w+)", text))
    for src in (line, tags, text[-300:]):
        if src:
            r = catalog.match_region(src)
            if r:
                return r
    return None, None


# Не машины: акции магазинов, техника, недвижимость, работа, кредиты
NOT_CAR_RE = re.compile(r"(aksiya|акция|chegirma|чегирма|smartfon|смартфон|telefon\s+sotiladi|iphone|samsung|televizor|телевизор|"
                        r"smart\s*tv|muzlatkich|музлаткич|sovutgich|совутгич|kvartira|квартира|"
                        r"\buy\s+sotiladi|уй\s+сотилади|hovli|ҳовли|ховли|\byer\s+sotiladi|участок|vakansiya|вакансия|ish\s+bor|"
                        r"иш\s+бор|kredit\s+karta|mikroqarz|noutbuk|ноутбук|mebel|мебель|oyiga\s+\d|рассрочк|bo.lib\s+to.lash|muddatli\s+to.lov|"
                        r"dilerlik|дилерск|haqida\s+qanday|fikrdasiz|обзор|obzor|premyera|премьера|kubota|traktor|трактор|"
                        r"ehtiyot\s+qism|запчаст|zapchast|shina\s+sotiladi|balon\s+sotiladi|диск\s+сотилади)", re.I)


def car_evidence(text: str, year, mileage, fuel, transmission, engine) -> int:
    """Сколько признаков объявления о машине: год, пробег, топливо, коробка, объём, позиция, краска."""
    extra = sum(bool(_field(text, k)) for k in (r"позиция|pozitsiya|pozisiya|позицияси", r"краска|kraska|бўёқ|boyoq|кираска"))
    return sum(x is not None for x in (year, mileage, fuel, transmission, engine)) + extra


def sold_target(post: Post) -> int | None:
    """Короткий ответ «сотилди» на объявление канала -> id проданного поста."""
    if post.reply_to and SOLD_RE.search(post.text) and (len(post.text) < 300 or _price(post.text)[0] is None):
        return post.reply_to
    return None


def has_contact(text: str) -> bool:
    # «●●» — в базе номер и ник скрыты: контакт был, без этого перечитывание сняло бы короткие посты под видео
    return bool("●●" in text or PHONE_RE.search(text) or USER_RE.search(text) or re.search(r"wa\.me|t\.me/(?!\+)\w+", text))


def extract(post: Post) -> dict | None:
    """Объявление о ПРОДАЖЕ -> dict для listings; иначе None."""
    text = post.text
    if len(text) < (12 if post.rounds else 30) or SOLD_NOTE_RE.search(text):
        return None
    head = "\n".join(text.splitlines()[:2])
    if BUY_RE.search(head) and not SELL_RE.search(head) or SKIP_RE.search(head):
        return None
    sold = bool(SOLD_RE.search(text) or post.struck)
    tags = " ".join(re.findall(r"#(\w+)", text))
    mline = _field(text, r"moshina modeli|mashina modeli|машина модели|мошина модели|модели|модель|model|marka|марка") or ""
    mm = next((r for r in map(catalog.match_model, (mline, head, tags, text[:300])) if r), None)
    model_name = None
    if not mm:
        mk = catalog.match_make(mline) or catalog.match_make(head)
        if mk:
            mm, model_name = mk[:2], mk[2]
        elif post.rounds and (m := re.search(r"(?<!\d)21[01]\d(?![\d$])", head)):
            mm = catalog.match_model(f"ваз {m[0]}")  # «#легковой 2107» — про «жигули» марку не пишут
    amount, cur, note = _price(text)
    year = _year(text)
    if not mm and amount is None:
        return None
    mileage, fuel, trans, engine = _mileage(text, year), _fuel(text), _transmission(text), _engine(text)
    ev = car_evidence(text, year, mileage, fuel, trans, engine)
    # под круглым видео пишут только модель и номер, остальное говорят вслух
    spoken = bool(post.rounds and mm and has_contact(text) and not re.search(r"#\s*недвиж|#\s*uy", text, re.I))
    if ev == 0 and not spoken or (ev < 2 and NOT_CAR_RE.search(text)):
        return None  # реклама, техника, недвижимость: ни года, ни пробега, ни топлива
    region, city = _location(text)
    phones = PHONE_RE.findall(text)
    filled = sum(x is not None for x in (mm, amount, year))
    title = catalog.display_name(*mm, model_name) if mm else re.sub(r"[^\w\s.,+\-–/|()]+", " ", next((ln for ln in text.splitlines() if re.search(r"\w{2}", ln)), "")).strip()[:60]
    if mm and year:
        title = f"{title} {year}"
    return {
        "external_id": str(post.id),
        "url": f"https://t.me/{post.channel}/{post.id}",
        "published_at": post.date,
        "title": title,
        "description": text if store_contacts() else mask_contacts(text),
        "contacts": {"phones": phones, "users": USER_RE.findall(text)} if store_contacts() and phones else None,
        "price_amount": amount,
        "price_currency": cur,
        "price_note": note,
        "make": mm[0] if mm else None,
        "model": mm[1] if mm else None,
        "model_name": model_name,
        "status": "sold" if sold else "active",
        "sold_reason": ("struck" if post.struck else "text") if sold else None,
        "no_contact": not has_contact(text),
        "raw_model": head.strip()[:120],
        "year": year,
        "mileage_km": mileage,
        "engine_l": engine,
        "fuel": fuel,
        "transmission": trans,
        "paint": _field(text, r"краска|kraska|бўёқ|boyoq"),
        "region": region,
        "city": city,
        "phone_hash": phone_hash(phones[0]) if phones else None,
        "photos": post.photos or [v["th"] for v in post.rounds if v.get("th")][:1],
        "photo_hashes": post.photo_hashes,
        "parser_version": PARSER_VERSION,
        "parse_confidence": round(filled / 3, 2),
        # eids — откуда брать свежую ссылку на обложку, когда своих фото у объявления нет
        "extra": {"rv": [[v["id"], v["s"]] for v in post.rounds]} | ({} if post.photos else {"eids": [str(post.rounds[0]["id"])]}) if post.rounds else {},
    }
