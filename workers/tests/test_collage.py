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
