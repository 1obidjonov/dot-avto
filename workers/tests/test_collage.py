import io

import numpy as np
from PIL import Image

from dotavto.collage import frames

rng = np.random.default_rng(7)


def photo(w: int, h: int) -> Image.Image:
    """Похоже на снимок: плавные пятна цвета + шум."""
    small = Image.fromarray(rng.integers(0, 255, (5, 6, 3), dtype=np.uint8))
    a = np.asarray(small.resize((w, h), Image.Resampling.BICUBIC), dtype=np.float32)
    return Image.fromarray(np.clip(a + rng.normal(0, 6, a.shape), 0, 255).astype(np.uint8))


def jpg(im: Image.Image) -> bytes:
    b = io.BytesIO()
    im.save(b, "JPEG", quality=85)
    return b.getvalue()


def grid(cells: list[tuple[int, int, int, int]], size: tuple[int, int], bg=(255, 255, 255)) -> bytes:
    im = Image.new("RGB", size, bg)
    for x, y, w, h in cells:
        im.paste(photo(w, h), (x, y))
    return jpg(im)


def test_single_photo_untouched():
    assert frames(jpg(photo(800, 600))) is None


def test_2x2_with_gutters():
    f = frames(grid([(0, 0, 395, 295), (405, 0, 395, 295), (0, 305, 395, 295), (405, 305, 395, 295)], (800, 600)))
    assert f and len(f["r"]) == 4 and f["ar"] == round(800 / 600, 4)
    x, y, w, h = f["r"][0]
    assert x < 0.02 and y < 0.02 and 0.46 < w < 0.51 and 0.46 < h < 0.51


def test_2x2_no_gutters():
    f = frames(grid([(0, 0, 400, 300), (400, 0, 400, 300), (0, 300, 400, 300), (400, 300, 400, 300)], (800, 600)))
    assert f and len(f["r"]) == 4


def test_big_plus_two():
    f = frames(grid([(0, 0, 530, 600), (540, 0, 260, 295), (540, 305, 260, 295)], (800, 600)))
    assert f and len(f["r"]) == 3


def test_framed_single_photo():
    assert frames(grid([(40, 40, 720, 520)], (800, 600))) is None


def test_sky_not_cut():
    """Обычное фото: ровное небо сверху, машина снизу — не режем."""
    im = Image.new("RGB", (800, 600), (150, 190, 230))
    im.paste(photo(800, 330), (0, 270))
    assert frames(jpg(im)) is None


def test_plain_wall_is_not_a_seam():
    """Высокое фото с парковки: потолок, ровная стена, машина. Раньше резали по стене — потолок становился отдельным фото."""
    a = np.asarray(photo(720, 1280), dtype=np.float32).copy()
    ramp = np.clip((np.abs(np.arange(1280) - 640) - 40) / 160, 0, 1)[:, None, None]  # к середине картинка плавно переходит в стену
    im = Image.fromarray((a * ramp + np.array([200, 185, 160]) * (1 - ramp)).astype(np.uint8))
    assert frames(jpg(im)) is None


def test_ceiling_is_not_a_photo():
    """Вертикальный снимок в ангаре: светильники во всю ширину дают прямую линию на четверти высоты."""
    im = photo(720, 1280)
    im.paste((25, 26, 30), (0, 300, 720, 316))
    im.paste(photo(720, 300), (0, 0))
    assert frames(jpg(im)) is None


def test_blurred_story_bars_are_dropped():
    """Одно фото в вертикальной «истории» с размытой заливкой сверху и снизу: остаётся само фото."""
    from PIL import ImageFilter
    shot = Image.fromarray(np.clip(np.asarray(photo(720, 540), dtype=np.int16) + rng.integers(-40, 40, (540, 720, 1)), 0, 255).astype(np.uint8))
    im = photo(720, 1280).filter(ImageFilter.GaussianBlur(40))
    im.paste(shot, (0, 370))
    f = frames(jpg(im))
    assert f and f["one"] and len(f["r"]) == 1
    _, y, w, h = f["r"][0]
    assert w == 1 and abs(y - 370 / 1280) < 0.02 and abs(h - 540 / 1280) < 0.02


def test_big_plus_two_keeps_width():
    f = frames(grid([(0, 0, 530, 600), (540, 0, 260, 295), (540, 305, 260, 295)], (800, 600)))
    assert f and f["w"] == 800


def test_group_media_neighbors():
    from datetime import datetime, timedelta
    from types import SimpleNamespace as M
    from dotavto.sources.tg_api import _media
    t = datetime(2026, 1, 1)
    msgs = [M(id=10, photo=None, grouped_id=None, sender_id=1, date=t, message="Gentra 2020 narxi 10000$"),
            M(id=9, photo=1, grouped_id=5, sender_id=1, date=t - timedelta(seconds=30), message=""),
            M(id=8, photo=1, grouped_id=5, sender_id=1, date=t - timedelta(seconds=31), message=""),
            M(id=7, photo=1, grouped_id=None, sender_id=2, date=t - timedelta(seconds=40), message="")]
    assert [m.id for m in _media(msgs, 0)] == [8, 9]
    assert [m.id for m in _media(msgs, 1)] == [8, 9]


def test_frame_hash_matches_single_photo():
    from dotavto.photos import distance, frame_hashes
    from dotavto.collage import frames as fr
    single = photo(400, 300)
    big = Image.new("RGB", (800, 600), (255, 255, 255))
    for i, (x, y) in enumerate([(0, 0), (405, 0), (0, 305), (405, 305)]):
        big.paste(single.resize((395, 295)) if i == 3 else photo(395, 295), (x, y))
    data = jpg(big)
    hs = frame_hashes(data, fr(data))
    assert min(distance(h, frame_hashes(jpg(single), None)[0]) for h in hs) <= 6
