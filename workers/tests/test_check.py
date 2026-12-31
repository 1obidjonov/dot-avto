from dotavto import check
from dotavto.sources import telegram as tg


def _html(text, reply=None, ch="kanal"):
    r = f'<a class="tgme_widget_message_reply" href="https://t.me/{ch}/{reply}"></a>' if reply else ""
    return f'<div class="tgme_widget_message" data-post="{ch}/9">{r}<div class="tgme_widget_message_text">{text}</div></div>'


AD = "#Gentra сотилади<br>йили 2020<br>пробег 50,000 км<br>9,000$"


def test_verdict():
    err = '<div class="tgme_widget_message_error" dir="auto">{}</div>'
    v = lambda h: check.verdict(h, "kanal")  # noqa: E731
    assert v(err.format("Channel with username <b>@kanal</b> not found")) == ("closed", None)
    assert v(err.format("Post not found")) == ("gone", None)
    assert v(_html(AD + "<br>☎️ +998901234567")) == ("ok", None)
    assert v(_html(AD)) == ("nophone", None)
    assert v(_html(AD + " …")) == ("ok", None)  # виджет оборвал длинный текст
    assert v(_html(AD + "<br>СОТИЛДИ ✅")) == ("sold", None)
    assert v(_html("2020 yil Gentra 8700$ ga baraka bo'pti tabriklaymiz", 5)) == ("note", 5)
    assert v("<html></html>") == ("unknown", None)


def test_baraka_is_sold_only_when_done():
    for t in ("барака булди 10400$", "Мошина 10.000 га барака бу'лди", "8700$ барака бўлди", "baraka bo‘ldi", "baraka buldi raxmat"):
        assert tg.SOLD_RE.search(t), t
    for t in ("5,650$ баракасига утиб берамиз", "olgan odam baraka topadi", "https://t.me/avtobarakaa", "baraka bo'lsin"):
        assert not tg.SOLD_RE.search(t), t


def test_deal_note_is_not_listing():
    assert tg.extract(tg.Post("x", 1, None, "Bugun joylangan 2023 yil Gentra 10400$ ga baraka bo'pti tabriklaymiz👏")) is None
