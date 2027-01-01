"""Подробности машины из текста объявления: цвет, позиция, краска, газ, привод, опции, условия сделки
и «слова продавца» — строки, которые не разобраны в поля и не являются шаблоном канала.

Работает построчно по нормализованному тексту (кириллица -> латиница), поэтому одинаково понимает
«ранги қора», «Rangi: Qora» и «цвет чёрный».
"""
import re

from dotavto.text import norm

# цвет: ключ нормализованного слова -> подпись
COLORS = [
    (r"oq|ok|ak|bel\w*|white|sut\w*|oppoq", "белый"),
    (r"qora|kora|chern\w*|black|qop qora", "чёрный"),
    (r"mokr\w*|mork\w*|asfalt", "мокрый асфальт"),
    (r"qaymoq\w*|kaymok\w*|krem\w*", "кремовый"),
    (r"jemchu\w*|perlamut\w*|marvarid\w*", "жемчужный"),
    (r"moloch\w*|maloch\w*", "молочный"),
    (r"stal\w*", "стальной"),
    (r"choko\w*|shoko\w*", "шоколадный"),
    (r"dark ?moon\w*|tyomno ?sin\w*|temno ?sin\w*", "тёмно-синий"),
    (r"delfin\w*|dolphin", "дельфин"),
    (r"kumush\w*|serebr\w*|silver|metallik", "серебристый"),
    (r"kulrang\w*|ser\w*|temnoser\w*|grey|gray|kul rang", "серый"),
    (r"kok|kuk|sin\w*|blue|havorang\w*|goluboy|moviy", "синий"),
    (r"qizil|kizil|krasn\w*|red|olcha\w*|vishn\w*|bordo\w*", "красный"),
    (r"jigar\w*|korich\w*|brown|shokolad\w*|kofe\w*", "коричневый"),
    (r"yashil|zelen\w*|green|xaki", "зелёный"),
    (r"sariq|jelt\w*|yellow|oltin\w*|zolot\w*|bej\w*|bejev\w*|beige|qum\w*", "бежевый"),
    (r"tilla\w*", "золотистый"),
]
_COLOR_RE = [(re.compile(rf"^(?:{p})\b"), name) for p, name in COLORS]

# опции: шаблон по нормализованному тексту -> подпись
OPTIONS = [
    (r"konditsion\w*|kondits\w*|kondi\b|konder\w*", "Кондиционер"),
    (r"klimat\w*", "Климат-контроль"),
    (r"panoram\w*", "Панорама"),
    (r"lyuk\w*|luk\b", "Люк"),
    (r"\babs\b", "ABS"),
    (r"\besp\b", "ESP"),
    (r"kamera\w*|kameri", "Камера"),
    (r"datchik\w*|parktron\w*|parkovk\w*", "Парктроники"),
    (r"tonir\w*|tanir\w*", "Тонировка"),
    (r"\bled\b|lad fara", "LED-фары"),
    (r"ksenon\w*|xenon", "Ксенон"),
    (r"magnit\w*|multimed\w*|monitor\w*|android\w*|planshet\w*|ekran\w*", "Мультимедиа"),
    (r"koj\w* salon|kojan\w*|charm\w* salon|teri salon", "Кожаный салон"),
    (r"podogrev\w*|isitgich\w*|obogrev\w*", "Подогрев"),
    (r"signaliz\w*|signalizats\w*", "Сигнализация"),
    (r"kruiz\w*|kruz kontrol\w*", "Круиз-контроль"),
    (r"start stop|knopk\w* start|knopka|start knop\w*|bez klyuch\w*|keyless", "Запуск с кнопки"),
    (r"lit\w* disk\w*|litoy\w*|lityo\w*|kovan\w* disk\w*|\bdisk\w*", "Литые диски"),
    (r"shumk\w*|shumoizol\w*", "Шумоизоляция"),
    (r"podushk\w*|airbag\w*|xavfsizlik yostiq\w*", "Подушки безопасности"),
    (r"elektro oyna|stekloped\w*|steklopod\w*|avto oyna", "Электростёкла"),
    (r"avtozapusk\w*|avto zapusk\w*", "Автозапуск"),
    (r"servo\w*|gur\b|gidrousil\w*|elektrousil\w*", "Усилитель руля"),
]
_OPT_RE = [(re.compile(p), name) for p, name in OPTIONS]

LABEL = r"[^\w\n]*"
_F = {
    "model": r"(moshina|mashina|avto|avtomobil)\s*(modeli|nomi)|model|модель|марка",
    "pos": r"pozit\w*|pozis\w*|positsiya|komplekt\w*|позиция|комплектация",
    "paint": r"kraska\w*|kraskasi|boyoq\w*|bo.?yoq\w*|окрас|краска",
    "color": r"rangi|rang|ranggi|tsvet|цвет",
    "year": r"yili|yil|god|года|год|ishlab chiqarilgan",
    "km": r"probeg\w*|yurgan\w*|пробег|probek",
    "price": r"narxi|narx|tsena|цена|price|нархи",
    "tel": r"tel\w*|aloqa|связь|контакт\w*|murojaat\w*|nomer",
    "region": r"manzil|shahar|viloyat|hudud|адрес|город|регион|joylashuv",
    "cond": r"holati|xolati|holat|xolat|sostoyan\w*",
    "body": r"kuzov\w*|кузов|tip kuzov\w*",
    "fuel": r"yoqilg\w*|yokilg\w*|toplivo|топливо|dvigatel\w*|motor\w*|двигатель",
}
_FIELD_RE = {k: re.compile(rf"^(?:{v})\b\s*[:\-–]?\s*(.*)$") for k, v in _F.items()}

# строки шаблона канала, ссылки, призывы и предупреждения — не слова продавца
_PROMO = re.compile(
    r"(t\.me|telegram\.me|https?|www\.|@\w|kanal|канал|obuna|подпис|guruh|группа|reklama|реклама|admin|адмін|"
    r"diqqat|диққат|pul tashla|пул ташла|предоплат|javobgar|жавобгар|ulanish|уланиш|qo.?shiling|қўшилинг|"
    r"savdoga|bizning|наш канал|e.?lon berish|эълон бериш|elon joylash|sotiladi\s*$|сотилади\s*$|"
    r"murojaat|мурожаат|bog.?lanish|боғланиш|tel\s*:|aloqa|batafsil|батафсил|kuzatib|кузатиб|youtube|video|видео|"
    r"izlayotgan|излаётган|bozori\s*$|бозори\s*$|ko.?rsatilmagan|instagram|sotmoqchimisiz|сотмоқчимисиз|xarid qilmoqchi|харид қилмоқчи)", re.I)
_EMOJI = re.compile(
    "[\U0001F000-\U0001FAFF☀-➿⬀-⯿⌀-⏿️‍⃣←-⇿■-◿"
    "✀-➿〰〽㊗㊙©®™ℹ↔-↙↩↪⌚⌛⌨"
    "⏏⏩-⏳⏸-⏺Ⓜ⤴⤵\U000E0020-\U000E007F]+")
# отрицание рядом с условием: «gen yo'q», «ГЕН НЕТ», «obmen yoq», «торгсиз», «келишилмайди», «без обмена»
_NEG_AFTER = re.compile(r"^[\s,.:;!-]*(?:(?:umuman|aslo|hech|vaobshe|sovsem)\s+)?(yoq|yo q|net|нет|emas|mavjud emas|qilinmaydi|berilmaydi|bolmaydi|chiqmaydi|qilmaymiz|qilmayman|ne\b)")
_NEG_BEFORE = re.compile(r"\b(bez|ne|без|не)\s*$")


def _yes(t: str, rx: str) -> bool:
    """Условие сделки упомянуто утвердительно хотя бы раз; «нет / yo'q / -siz / -may-» рядом его отменяют."""
    for m in re.finditer(rx, t):
        w = m.group(0)
        if re.search(r"(siz|sis|ma(y|s)\w*)$", w.split()[-1]) or _NEG_AFTER.match(t[m.end():m.end() + 24]) \
                or _NEG_BEFORE.search(t[max(0, m.start() - 6):m.start()]):
            continue
        return True
    return False


# рекламные строки каналов в описании: ссылки, «подпишитесь», «реклама», «подать объявление», контакты админа
_AD = re.compile(
    r"(t\.me|telegram\.me|https?:|www\.|@\w|\bkanal|канал|obuna|обуна|подпис|guruh|гуруҳ|группа|reklama|реклама|admin|админ|"
    r"pul tashla|пул ташла|предоплат|oldindan pul|javobgar|жавобгар|qo.?shiling|қўшилинг|bizning|бизнинг|наш канал|"
    r"e.?lon berish|эълон бериш|elon joylash|e.?lon joyla|эълон жойла|murojaat|мурожаат|bog.?lanish|боғланиш|"
    r"batafsil|батафсил|kuzatib|кузатиб|youtube|instagram|sotmoqchimisiz|сотмоқчимисиз|xarid qilmoqchi|харид қилмоқчи|"
    r"tel\s*[:.]|телефон\s*:|☎|📞|●)", re.I)
_INLINE_AD = re.compile(r"(https?://\S+|(?:t|telegram)\.me/\S+|www\.\S+|@\w+|(?:tel|тел)\w*\s*[:.]?\s*|\+?[\d●]{0,4}(?:[\s-]*●+)+)", re.I)
# цена — первый взнос: «бошига 3000$», «бошланғич тўлов», «первоначальный взнос», «puli borga nasiya», «12 oy 1500$»
_INSTALL = re.compile(
    r"\b(boshiga|boshida|bosh t[oi]lov\w*|boshlangich\w*|pervonachaln\w*|pervyy vznos|perviy vznos|vznos\w*|puli borga)\b")
_NUM = re.compile(r"\d{1,3}(?:[ .,]\d{3})+|\d{3,6}")
_CASH = re.compile(r"(\d{1,3}(?:[ .,]\d{3})+|\d{3,6})\s*(?:dollar|\$)?\s*puli\s+bo(?:r|lsa)\b")  # «2500 dollar puli bor odamlar» — но не «50% puli bolsa»


# Цена — не вся: машина в кредите или рассрочке, и покупатель платит остаток сам. «8500$, 20 ой тулови бор 4.300.000 сумдан»,
# «+ 23 ой × 2,095,000», «тайёр банки бор», «рассрочкага олинган». «krediti» (его кредит) — долг, «kredit bor» — может быть и услуга.
_OY = r"\d+(?:[.,]5)?\s?(?:oy|oylik|oyga|oyi|oyda|oydan)\b"
_MLN = r"\d{1,3}(?:[ .,]\d{3}){2}|\d+(?:[.,]\d+)?\s?(?:mln|million)"
_BANK = r"(?:bank|kredit|avtokredit|rassrochka|lizing)"
_DEBT = re.compile(
    rf"(?<!ruxsati )(?<!tonirovka ){_OY}.{{0,25}}?\btolov(?:i|lari)?\s+(?:bor|brr|qol\w*)|{_OY}\s+{_BANK}s?i\b"
    rf"|\btolovi\s+(?:bor|qol\w*)|\b{_BANK}s?i(?:ga)?\s+(?:ham\s+)?(?:bor|qol\w*)|\btay+or\s+{_BANK}(?:s?i)?\b(?!\s+(?:qil|emas))"
    rf"|\b(?:rassrochka|kredit|lizing|bank)(?:ga|dan)\s+olingan|\b[qg]arz(?:i|dorlik|dorligi)?\b.{{0,15}}?\d"
    rf"|\+\s*(?:qolgan\s*)?(?:(?:{_MLN})\s*som\w*\s+{_OY}|{_OY}\s*x?\s*(?:{_MLN}))|\btolash sharti|\btolovi?\s+(?:necha\s+)?\w*\s*(?:oy\w*\s+)?qolgan|\bdavom\s+et+ir\w*"
    rf"|(?<!kelib )(?<!bolib )\bqolgan\w*\s(?:(?!joy|tomon|hamma)[\w.+]+\s){{0,4}}?(?:{_OY}|tolov|tolash|kredit|bank)", re.S)
_LOAN = re.compile(  # просто разговор о рассрочке: цена может быть и полной
    rf"\b(?:kredit|avtokredit|nasiya|bank|rassroch|muddatli|lizing|vznos|tolov)\w*+(?!\s+(?:yoq|emas))|{_OY}\s+\d"
    r"|\bpuli\s+bor|\b(?:boshiga|bowiga|bowga|boshga|oldindan|boshlangich)\b|\bvariantga|\btani\s+\d")
_CLOSED = re.compile(r"\s*\w*\s*(?:yoq|emas)\b|.{0,70}?\b(?:yop|yep|ep)i[bl]\w*|.{0,40}?\b(?:tugat\w+|uz[iu]ladi)", re.S)  # «кредити бор, ёпиб берилади» — платить не придётся
_PART = re.compile(r"(\d{1,3}(?:[ .,]\d{3})+|\d{3,6})\s*(?:\w+\s+)?(?:puli\s*bor|pul\s*bor|puli\s*bn|pul\s*bilan|bersa|berganga|berib|beril|boshiga|bowiga|boshlangich|qolgan)"
                   r"|(?:boshiga|bowiga|boshlangich(?:\s+tolov\w*)?|oldindan|bosh tolov)\s+(\d{1,3}(?:[ .,]\d{3})+|\d{3,6})")
_FULL = re.compile(r"\b(?:naqdga|naqd|naktga|naxtga|naxt|umumiy\s+(?:narxi|summa|qiymati))\b")


def _same(t: str) -> str:
    """Одни и те же слова пишут по-разному: тулов / тўлов, колган / қолган, кридит / кредит."""
    t = re.sub(r"\bt[ou]l([ao])(v|n|sh)", r"tol\1\2", t)
    t = re.sub(r"\bqolagan|\bkolgan|\bqogan", "qolgan", re.sub(r"\bkolib", "qolib", t))
    return re.sub(r"\bras+roch?ka", "rassrochka", re.sub(r"\b(avto)?kridit", r"\1kredit", re.sub(r"\bsum(dan)?\b", r"som\1", t)))


def _n(s: str) -> int:
    return int(re.sub(r"\D", "", s) or 0)


def _schedule(t: str, at: int = 0) -> list | None:
    """Сколько ещё платить: [месяцев, в месяц, «s» сум или «$»]. Берём первый график после места, где назван взнос или долг."""
    mon = lambda w: float(re.match(r"\d+(?:[.,]\d+)?", w).group(0).replace(",", "."))  # noqa: E731
    som = lambda w: int(float(re.match(r"[\d.,]+", w).group(0).strip(".,").replace(",", ".")) * 1e6) if re.search(r"mln|million", w) else _n(w)  # noqa: E731
    got = []
    t = t[:at] + re.sub(r"\b([1-7])\s?yil(?:ga|lik)?\b(?=\s*(?:\d{1,3}[ .,]\d{3}[ .,]\d{3}|\d+(?:[.,]\d+)?\s?mln))", lambda m: f"{int(m.group(1)) * 12} oy", t[at:])
    for rx, k, flip in ((rf"({_OY})[^\d+]{{0,40}}?({_MLN})", "s", 0), (rf"({_MLN})\s*(?:som\w*|dan)?\s*(?:\w+\s+)?({_OY})", "s", 1),
                        (rf"({_OY})\s*(?:x\s*|davomida\s*|har oy\s*)?(\d[ .,]?\d{{3}}|\d{{2,3}})(?![\d.,])(?!\s?\d{{3}})\s*(?:dan)?", "$", 0),
                        (rf"(?:oyiga|har oyi?)\s+(\d[ .,]?\d{{3}}|\d{{2,3}})(?![\d.,])\s*(?:dan)?\s+({_OY})", "$", 1)):
        for m in re.finditer(rx, t[at:], re.S):
            a, b = (m.group(2), m.group(1)) if flip else (m.group(1), m.group(2))
            n, v = mon(a), som(b) if k == "s" else _n(b)
            if 1 <= n <= 84 and (300_000 <= v <= 60_000_000 if k == "s" else 50 <= v <= 6000):
                got.append((m.start(), [round(n), v, k]))
    return min(got, key=lambda g: g[0])[1] if got else None


def _lump(t: str, m: re.Match) -> list | None:
    """Долг одной суммой: «қарз 25 млн сўм», «33 млн сум кредити бор» -> [0, 25000000, «s»]."""
    near = [(0 if x.start() < m.end() and x.end() > m.start() else min(abs(x.start() - m.end()), abs(m.start() - x.end())), x.group(0))
            for x in re.finditer(_MLN, t[:m.end() + 30]) if x.end() > m.start() - 12]
    if not near:
        return None
    w = min(near)[1]
    v = int(float(re.match(r"[\d.,]+", w).group(0).strip(".,").replace(",", ".")) * 1e6) if re.search(r"mln|million", w) else _n(w)
    return [0, v, "s"] if 3_000_000 <= v <= 900_000_000 else None


def debt(t: str, price: float | None) -> dict:
    """Что в тексте сказано о неполной цене -> {lv: 2 долг | 1 просто разговор о рассрочке, pay}. {} — ничего."""
    t = _same(t)
    near = lambda v: price and abs(v - price) <= price * 0.03  # noqa: E731
    parts = {_n(a or b) for a, b in _PART.findall(t)}
    parts = {v for v in parts if 300 <= v <= 200_000}
    own = [m for m in _DEBT.finditer(t) if not _CLOSED.match(t, m.end()) and not re.search(r"\byoq|\bemas", m.group(0))]
    if own and not (price and (any(v < price * 0.93 for v in parts) and not any(near(v) for v in parts) or _full(t, near))):
        return {"lv": 2, "pay": _schedule(t, max(0, own[0].start() - 40)) or _lump(t, own[0])}
    return {"lv": 1, "pay": _schedule(t)} if own or _LOAN.search(t) else {}


def _full(t: str, near) -> bool:
    """Цена названа полной: «14 000 нақдга», «умумий нархи 11.000»."""
    for m in _FULL.finditer(t):
        if any(near(_n(x.group(0))) for x in _NUM.finditer(t, max(0, m.start() - 12), m.end() + 14)):
            return True
    return False


def _down(t: str) -> list[float]:
    """Сумма первого взноса — ближайшее число к «бошига / puli borga / взнос»: «3.000$ бошига», «boshiga 10,000$»."""
    out = {v for m in _CASH.finditer(t) if 300 <= (v := float(re.sub(r"\D", "", m.group(1)))) <= 200_000}
    for m in _INSTALL.finditer(t):
        near = [(m.start() - e, n) for n, e in ((x.group(0), x.end()) for x in _NUM.finditer(t, max(0, m.start() - 20), m.start()))]
        near += [(x.start() - m.end(), x.group(0)) for x in _NUM.finditer(t, m.end(), m.end() + 20)]
        if near:
            v = float(re.sub(r"\D", "", min(near)[1]))
            if 300 <= v <= 200_000:
                out.add(v)
    return sorted(out)


def _rest(pay: list | None, rate: float) -> float:
    """График платежей -> сколько это в долларах."""
    return 0 if not pay else (pay[0] or 1) * pay[1] / (rate if pay[2] == "s" else 1) if pay[2] == "$" or rate else 0


def partial(items: list[dict], rate: float = 0) -> None:
    """Помечает x.rs, где цена не вся: 1 — это первый взнос, 2 — к цене добавится чужой долг банку.
    x.pay — [месяцев, в месяц, «s» | «$»], если продавец назвал. Такие цены не участвуют в ценах рынка и нигде не «выгодные»."""
    from collections import defaultdict
    from statistics import median
    by, got = defaultdict(list), []
    for it in items:
        x, p = it["x"], it["p"]
        t, dp = _same(x.pop("_t", "")), x.pop("dp", [])
        down = p and any(abs(p - a) <= a * 0.03 for a in dp)
        d = {"lv": 3, "pay": _schedule(t)} if down else debt(t, p) if p else {}
        if p and d.get("lv", 0) < 2 and (s := _same(x.pop("_say", ""))):  # то же самое сказали в видео
            if any(abs(p - a) <= a * 0.03 for a in _down(s)):
                d = {"lv": 3, "pay": _schedule(s)}
            elif (v := debt(s, p)).get("lv") == 2:
                d = v
        x.pop("_say", None)
        got.append(d)
        if p and it["y"] and not x.get("rs") and d.get("lv", 0) < 2:
            by[it["mk"], it["md"], it["y"]].append(p)
    for it, d in zip(items, got):
        x, p = it["x"], it["p"]
        if not d or x.get("rs"):
            continue
        ps = [v for k in (-1, 0, 1) for v in by.get((it["mk"], it["md"], (it["y"] or 0) + k), ())]
        med, rest = median(ps) if len(ps) >= 5 else 0, _rest(d["pay"], rate)
        if d["lv"] == 3:
            x["rs"] = 1
        elif d["lv"] == 2 and not (med and (p > med * 1.1 or p > med * 0.85 and p + rest > med * 1.6)):  # иначе цена полная, а платежи — один из вариантов
            x["rs"] = 2
        elif med and p < med * 0.6:
            x["rs"] = 1
        # сумму показываем, только если вместе с ценой выходит похоже на настоящую стоимость
        if x.get("rs") and rest and (not med or med * 0.7 <= p + rest <= med * 2.2):
            x["pay"] = d["pay"]


_DECOR = re.compile(r"^[\W_#]*$|^(#\w+\s*)+$")


def seller_text(text: str) -> str:
    """Описание продавца как есть: без эмодзи, рекламы каналов и строк с контактами."""
    out: list[str] = []
    for raw in (text or "").splitlines():
        if _AD.search(raw):
            if len(raw.split()) <= 12:
                continue  # короткая строка с рекламой или контактом — целиком
            # длинная строка (весь пост в одну строку): вырезаем только ссылки, ники и номера
            raw = _INLINE_AD.sub(" ", raw)
        line = re.sub(r"[ \t]{2,}", " ", _EMOJI.sub(" ", raw)).strip()
        if line and _DECOR.match(line):
            continue
        if line or (out and out[-1]):
            out.append(line)
    return "\n".join(out).strip()


_FUEL_LINE = re.compile(r"^(benzin|бензин|propan|metan|gaz|dizel|elektr\w*|electro|gibrid|hybrid|benzin\s*\+?\s*(propan|metan|gaz))\b")
_TRANS_LINE = re.compile(r"^(avtomat|aftomat|mexanika|mehanika|variator|robot|akpp|mkpp)\b")
_REGIONS = re.compile(r"^(toshkent|tashkent|samarqand|samarkand|buxoro|buhara|andijon|andijan|fargona|fergana|namangan|"
                      r"qashqadaryo|qarshi|surxondaryo|termiz|jizzax|navoiy|sirdaryo|guliston|xorazm|urganch|nukus|"
                      r"qoraqalpog\w*|chirchiq|chirchik|olmaliq|angren|qoqon|kokand|margilon|bekobod|yangiyol|shahrisabz)\b")


def _color(v: str) -> str | None:
    v = norm(v)
    for rx, name in _COLOR_RE:
        if rx.search(v):
            return name
    return None


def _paint(v: str) -> str | None:
    """Краска — как говорят покупатели: «чистая», «крашено 2 эл.», «крашено 30%», «есть пятна», «крашеная» или исходная фраза."""
    n = norm(v)
    if not n:
        return None
    if re.search(r"^(toza|tozza|toz|chist\w*|kraskasiz|bez kras\w*|zavod\w*|ideal|ideal toza|100 toza|bez okras\w*)\b", n) \
            or re.search(r"\b(toza|tozza|chistaya|kraskasiz|bez okras\w*|bez kras\w*)\b", n) and not re.search(r"\d", n):
        return "чистая"
    if re.search(r"(petn\w*|pyatn\w*|dog\w*|xol\b|xollar)", n):
        return "есть пятна"
    if m := re.search(r"(\d{1,2})\s*%", v):
        return f"крашено {m.group(1)}%"
    if re.fullmatch(r"(yaxshi|yahshi|xoroshaya|normal\w*|zor|alo)", n):
        return "хорошая"
    m = re.search(r"(\d+)\s*(ta\s*)?(element|detal|joy|joyi|elem|eliment|ta joy)", n)
    if m:
        return f"крашено {m.group(1)} эл."
    if re.search(r"(lokal|pyatn\w*|dog\w*|qism\w*|bor\b|kraskali|okras\w*|chizil\w*|svarka|krasil\w*)", n):
        return "крашеная"
    return v.strip()[:40] or None


def _cond(v: str) -> str | None:
    n = norm(v)
    if re.search(r"\b(yangi|novaya|noviy|salondan)\b", n):
        return "как новая"
    if re.search(r"\b(ideal\w*|alo|zor|otlichn\w*|super|odelno|5\+?)\b", n):
        return "отличное"
    if re.search(r"\b(yaxshi|yahshi|xorosh\w*|normal\w*)\b", n):
        return "хорошее"
    return None


def _body(v: str) -> str | None:
    n = norm(v)
    for p, name in ((r"sedan", "седан"), (r"xetch\w*|xechbek|hatch\w*|xetchbek", "хэтчбек"), (r"univers\w*", "универсал"),
                    (r"kross\w*|suv|vnedor\w*|djip|jip", "кроссовер"), (r"miniv\w*|miniven", "минивэн"), (r"pikap|pickup", "пикап"),
                    (r"kupe|coupe", "купе"), (r"furgon|van\b", "фургон")):
        if re.search(p, n):
            return name
    return None


def _color_free(v: str) -> str | None:
    """Нераспознанный цвет: только слово(а) без цифр, иначе это код краски или мусор."""
    w = v.strip(" .,;()")
    if re.search(r"\d|x{3,}|rasm|foto|фото|расм", w, re.I) or not 3 <= len(w) <= 24 or len(w.split()) > 2:
        return None
    return w.lower()


def details(text: str, title: str = "") -> dict:
    """-> {cl, pos, posn, paint, gas, drive, opts, torg, obmen, kredit, owners, cond, note}; пустые ключи отброшены."""
    text = text or ""
    out: dict = {}
    opts: list[str] = []
    note: list[str] = []
    tn = norm(title)
    for raw in text.splitlines():
        line = _EMOJI.sub(" ", raw).strip(" \t-–—•*·:|>")
        line = re.sub(r"\s{2,}", " ", line).strip(" .,")
        if not line:
            continue
        n = norm(line)
        if not n or "●" in raw or _PROMO.search(raw) or _PROMO.search(n):
            continue
        field = next(((k, m.group(1)) for k, rx in _FIELD_RE.items() if (m := rx.match(n))), None)
        if field:
            k, v = field
            # значение берём из исходной строки (с регистром), а не из нормализованной
            orig_v = re.sub(rf"^{LABEL}\S+(\s+(modeli|nomi))?\s*[:\-–]?\s*", "", line, count=1).strip() or v
            if k == "color" and "cl" not in out:
                out["cl"] = _color(v) or _color_free(orig_v)
            elif k == "pos" and "pos" not in out:
                out["pos"] = orig_v[:60]
                if (m := re.match(r"(\d)\b", v)) and 1 <= int(m.group(1)) <= 5:
                    out["posn"] = int(m.group(1))
            elif k == "paint" and "paint" not in out:
                out["paint"] = _paint(orig_v)
            elif k == "cond" and "cond" not in out:
                out["cond"] = _cond(v) or orig_v[:40]
            elif k == "body":
                out["body"] = _body(v)
            continue
        words = n.split()
        if len(words) <= 3 and (c := _color(re.sub(r"\b(rang\w*|tsvet\w*)\b", "", n).strip())):
            out.setdefault("cl", c)  # строка из одного цвета: «белый цвет», «мокрый асфальт»
            continue
        if len(words) <= 4 and re.search(r"\b(petn\w*|pyatn\w*)\b", n):
            out.setdefault("paint", "есть пятна")
            continue
        if len(words) <= 5 and re.search(r"\b(holati|xolati|holat)\b", n) and _cond(n):
            out.setdefault("cond", _cond(n))
            continue
        if tn and (n in tn or tn in n) and len(n.split()) <= 6:
            continue  # заголовок: «Kia Sportage 2023»
        if line.startswith("#") and len(line.split()) <= 4:
            continue  # хэштег-заголовок вида «#Gentra сотилади»
        if _FUEL_LINE.match(n) or _TRANS_LINE.match(n) or _REGIONS.match(n) and len(n.split()) <= 3:
            continue
        if "$" in line and len(words) <= 5 or re.fullmatch(r"(navarot\w*|navorot\w*|navrot\w*|opts\w*|optsii)", n) \
                or re.match(r"^(sedan|xetchbek|krossover|universal)\b", n) and len(words) <= 3:
            continue
        if re.fullmatch(r"[\d\s.,$y]+(km|км|yil|god)?", n):
            continue
        note.append(line)

    t = norm(text)
    if "cl" not in out or not out["cl"]:
        if m := re.search(r"\b(rangi|rang|tsvet)\s+(\w+(?: \w+)?)", t):
            out["cl"] = _color(m.group(2))
    if "posn" not in out and (m := re.search(r"\b(\d)\s*(?:chi\s*)?(?:-?\s*)?(?:pozitsiya|pozitsiy\w*|pozisiya|pozitsya|poz\b|позиция)", t)):
        out["posn"] = int(m.group(1)) if 1 <= int(m.group(1)) <= 5 else None
    if "posn" not in out and (m := re.search(r"\b(?:pozitsiya|pozitsiy\w*|pozisiya|pozitsya|poz)\s*(\d)\b", t)):
        out["posn"] = int(m.group(1)) if 1 <= int(m.group(1)) <= 5 else None
    if "paint" not in out and (m := re.search(r"\b(?:kraska|kraskasi|boyoq\w*)\s+(\w+(?: \w+){0,2})", t)):
        out["paint"] = _paint(m.group(1))
    if re.search(r"\bpropan\w*", t):
        out["gas"] = "пропан"
    elif re.search(r"\bmetan\w*", t):
        out["gas"] = "метан"
    if re.search(r"\b(4x4|4 x 4|4/4|4wd|awd|4matic|xdrive|quattro|polniy privod|polnyy privod|полный привод|4 ved\w*)\b", t):
        out["drive"] = "полный"
    if _yes(t, r"\b(kelish\w*|torg\w*|kami bor|ozgina kami|ozroq kami|kamiga|kamaytir\w*|chegirma)\b"):
        out["torg"] = 1
    if _yes(t, r"\b(obmen\w*|almashaman|almashamiz|almashtiraman|almashtiramiz|almashish\w*|barter\w*)\b"):
        out["obmen"] = 1
    if _yes(t, r"\b(kredit\w*|rassrochk\w*|bolib tolash|bolib tolov|muddatli|nasiya\w*|lizing\w*)\b"):
        out["kredit"] = 1
    out["_t"] = t  # для partial: там известна цена
    if dp := _down(_same(t)):
        out["dp"] = dp  # суммы первого взноса; если цена объявления равна одной из них — это рассрочка
    if m := re.search(r"\b(\d)\s*(?:-?\s*)?(?:chi\s*)?(?:xojayin\w*|xozyain\w*|hozyain\w*|egasi|egadan|qol\b|vladel\w*)", t):
        if 1 <= int(m.group(1)) <= 5:
            out["owners"] = int(m.group(1))
    if _yes(t, r"\b(gen|general\w*)\s+(beril\w*|bor|beraman|beramiz|chiqadi|chiqaraman|doverennost\w*)|\bgeneraln\w* doverennost\w*"):
        out["gen"] = 1
    if re.search(r"\b(avariyasiz|bez dtp|urilmagan|avariya bolmagan|bit\w* emas|nebit\w*)\b", t):
        out["cond"] = "без ДТП"
    elif "cond" not in out and re.search(r"\b(ideal|idealniy|zor holat|alo holat|otlichn\w*|holati yaxshi|holati alo|holati ideal|zamechaniy\w* yoq|bez zamechaniy)\b", t):
        out["cond"] = "отличное"
    for rx, name in _OPT_RE:
        if rx.search(t) and name not in opts:
            opts.append(name)
    if opts:
        out["opts"] = opts
    if note:
        out["note"] = "\n".join(note)[:600]
    return {k: v for k, v in out.items() if v not in (None, "", [])}
