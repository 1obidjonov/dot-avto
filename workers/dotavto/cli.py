"""CLI: python -m dotavto.cli <команда>.

  migrate                          применить db/migrations
  tg <ch1,ch2,...> [--pages N]     собрать каналы (N страниц по ~20 постов назад)
  site [--full]                    сайты объявлений (A-bozor): новые и снятые; --full — весь каталог
  export [--out DIR]               JSON для витрины (DIR/full.json + DIR/public/data/listings.json)
  stats                            короткая сводка по базе
"""
import argparse
import json
import re
import time
from pathlib import Path
from datetime import datetime, timezone
from collections import Counter

from psycopg.types.json import Jsonb

from dotavto import db, fx
from dotavto.sources import telegram as tg


def _ingest(conn, sid: int, name: str, batches, usd_rate, strict: bool = False):
    """Общий цикл для веб-сбора и сбора через аккаунт. batches — итератор списков постов (от новых к старым).
    strict: в группах много болтовни — берём только объявления с маркой и ценой."""
    run = conn.execute("INSERT INTO ingest_runs (source_id) VALUES (%s) RETURNING id", (sid,)).fetchone()[0]
    c, fill, fetched = Counter(), Counter(), 0
    marks, no_contact = {}, []  # проданные: ответы «сотилди»; объявления без контакта
    for posts in batches:
        fetched += len(posts)
        for p in posts:
            if (t := tg.sold_target(p)) is not None:
                marks[t] = "reply"
                continue
            try:
                d = tg.extract(p)
                if d and strict and not (d.get("make") and d.get("price_amount")):
                    d = None
                res = db.upsert_listing(conn, sid, d, usd_rate) if d else None
            except Exception as e:  # noqa: BLE001 — один кривой пост не валит прогон
                c["errors"] += 1
                print(f"  {name}/{p.id}: {type(e).__name__}: {e}")
                continue
            if d is None:
                c["skipped"] += 1
                continue
            c[res] += 1
            c["contact"] += not d["no_contact"]
            if d["no_contact"]:
                no_contact.append(d["external_id"])
            for k in ("model", "price_amount", "year", "mileage_km", "region"):
                fill[k] += d.get(k) is not None
    n = max(1, c["created"] + c["updated"] + c["same"])
    # канал, где почти у всех есть номер: объявление без номера — номер закрыли после продажи
    # Если номер был и пропал — это ловит upsert (phone_removed). Без номера с первой встречи — не объявление
    # (новость, реклама) или продано до нас: скрываем, но в «продано» не считаем.
    c["sold"] = sum(db.mark_sold(conn, sid, str(ext), why) for ext, why in marks.items())
    if c["contact"] / n >= 0.9:
        c["hidden"] = sum(db.mark_sold(conn, sid, str(x), "no_contact", "removed") for x in no_contact)
    conn.execute(
        "UPDATE ingest_runs SET finished_at=now(), fetched=%s, created=%s, updated=%s, skipped=%s, errors=%s, fill_rates=%s WHERE id=%s",
        (fetched, c["created"], c["updated"], c["skipped"], c["errors"], Jsonb({k: round(v / n, 2) for k, v in fill.items()}), run))
    conn.commit()
    print(f"{name}: постов {fetched}, новых {c['created']}, обновлено {c['updated']}, пропущено {c['skipped']}, продано {c['sold']}, скрыто {c['hidden']}")


def cmd_tg(conn, channels: list[str], pages: int):
    """Публичные каналы через веб-превью t.me/s (без аккаунта, с фото)."""
    usd_rate = fx.usd_rate(conn)
    with tg.client() as http:
        for ch in channels:
            sid = db.source_id(conn, f"tg:{ch.lower()}", "telegram", ch)

            def pages_of(ch=ch, sid=sid):
                before, idle, got = None, 0, []
                top = conn.execute("SELECT max(external_id::bigint) FROM listings WHERE source_id=%s", (sid,)).fetchone()[0] or 0
                for _ in range(pages):
                    try:
                        posts = tg.parse_page(tg.fetch_page(http, ch, before), ch, rounds=True)
                    except Exception as e:  # noqa: BLE001 — сеть: идём к следующему каналу
                        print(f"  {ch}: {e}")
                        break
                    if not posts:
                        break
                    got += posts
                    # две страницы подряд без новых постов — дальше уже виденное, хватит
                    idle = idle + 1 if max(p.id for p in posts) <= top else 0
                    if idle >= 2:
                        break
                    before = min(p.id for p in posts)
                    time.sleep(1.0)  # вежливо
                # видео и его текст могут попасть на разные страницы — связываем весь канал сразу
                if got:
                    yield tg.pair_rounds(got)
            _ingest(conn, sid, ch, pages_of(), usd_rate)


def cmd_tgapi(conn, groups: list[str], days: int):
    """Публичные группы через аккаунт: у групп нет веб-превью."""
    from telethon.errors import FloodWaitError
    from dotavto.sources import tg_api
    usd_rate = fx.usd_rate(conn)
    c = tg_api.client()
    for g in groups:
        sid = db.source_id(conn, f"tg:{g.lower()}", "telegram", g)
        last = conn.execute("SELECT max(published_at) FROM listings WHERE source_id=%s", (sid,)).fetchone()[0]
        try:
            # уже собранная группа — только последние сутки сверх виденного, иначе весь период
            d = days if last is None else min(days, max(1, (datetime.now(timezone.utc) - last).days + 1))
            saved = conn.execute("SELECT config->'peer' FROM sources WHERE id=%s", (sid,)).fetchone()[0]
            ent, got = tg_api.peer(c, g, saved)
            if got != saved:
                conn.execute("UPDATE sources SET config = config || %s WHERE id=%s", (Jsonb({"peer": got}), sid))
                conn.commit()
            posts, _ = tg_api.messages(c, g, d, ent=ent)
        except FloodWaitError as e:
            print(f"  {g}: Telegram просит подождать {e.seconds} с — остальные группы в следующий раз")
            break
        except Exception as e:  # noqa: BLE001 — группа закрылась/переименована
            print(f"  {g}: {type(e).__name__}: {e}")
            continue
        _ingest(conn, sid, g, [posts], usd_rate, strict=True)
        time.sleep(2)
    c.disconnect()


def cmd_site(conn, full: bool = False, every: int = 20, max_checks: int = 1500):
    """A-bozor: новые объявления и снятые с сайта. Раз в `every` часов — весь каталог: так видны правки цены."""
    from dotavto.sources import abozor as ab
    usd_rate = fx.usd_rate(conn)
    sid = db.source_id(conn, ab.CODE, "site", ab.CODE)
    cur = conn.execute("SELECT cursor FROM sources WHERE id=%s", (sid,)).fetchone()[0]
    full = full or time.time() - cur.get("full", 0) > every * 3600
    had = dict(conn.execute("SELECT external_id, published_at FROM listings WHERE source_id=%s AND status='active'", (sid,)).fetchall())
    run = conn.execute("INSERT INTO ingest_runs (source_id) VALUES (%s) RETURNING id", (sid,)).fetchone()[0]
    c, seen, t0 = Counter(), set(), time.time()

    def save(objs):
        with conn.transaction():
            for o in objs:
                if o["id"] in seen:
                    continue
                seen.add(o["id"])
                try:
                    with conn.transaction():
                        d = ab.extract(o)
                        c[db.upsert_listing(conn, sid, d | {"revive": True}, usd_rate) if d else "skipped"] += 1
                except Exception as e:  # noqa: BLE001 — одно кривое объявление не валит прогон
                    c["errors"] += 1
                    print(f"  {ab.CODE}/{o['id']}: {type(e).__name__}: {e}")

    with ab.client() as http:
        for objs in ab.everything(http) if full else ab.recent(http, had):
            save(objs)
        live = ab.live_ids(http)
        # карта сайта отстаёт или урезана — по ней ничего не снимаем
        if len(live) < 0.5 * len(had):
            print(f"  {ab.CODE}: в карте сайта {len(live)} объявлений, у нас {len(had)} — снятые не ищу")
        else:
            # при полном обходе спрашиваем про всё, чего не было в каталоге: в карте остаются и просроченные
            lost = [int(x) for x in had if int(x) not in seen and (full or int(x) not in live)][:max_checks]
            off = {x: v for x, v in ab.states(http, lost).items() if v != "active"}
            # массовая пропажа — скорее сбой сайта, чем продажи
            if len(off) > max(300, 0.3 * len(had)):
                print(f"  {ab.CODE}: пропало сразу {len(off)} из {len(had)} — похоже на сбой, не снимаю")
            else:
                c["off"] = sum(db.mark_sold(conn, sid, str(x), *(("deleted", "sold") if v == "gone" else ("expired", "removed"))) for x, v in off.items())
    if full and len(seen) > 0.8 * len(live):
        conn.execute("UPDATE sources SET cursor = cursor || %s WHERE id=%s", (Jsonb({"full": int(t0)}), sid))
    conn.execute("UPDATE ingest_runs SET finished_at=now(), fetched=%s, created=%s, updated=%s, skipped=%s, errors=%s WHERE id=%s",
                 (len(seen), c["created"], c["updated"], c["skipped"], c["errors"], run))
    print(f"{ab.CODE}: {'весь каталог' if full else 'новые'}, объявлений {len(seen)} из {len(live)}, новых {c['created']}, обновлено {c['updated']}, "
          f"пропущено {c['skipped']}, ошибок {c['errors']}, снято {c['off']}; {time.time() - t0:.0f} с")


def cmd_discover(conn, out_dir: str):
    """Поиск живых каналов и групп. Пишет docs/sources/discovered.json и дополняет channels.txt / groups.txt."""
    import json
    from pathlib import Path
    from dotavto.sources import tg_api
    root = Path(out_dir)
    read = lambda f: [x for x in (root / f).read_text().strip().split(",") if x] if (root / f).exists() else []  # noqa: E731
    channels, groups = read("channels.txt"), read("groups.txt")
    c = tg_api.client()
    res = tg_api.discover(c, channels + groups)
    c.disconnect()
    (root / "../docs/sources/discovered.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))
    have = {x.lower() for x in channels + groups}
    for s in filter(tg_api.good, res):
        if s["username"].lower() not in have:
            (groups if s["group"] else channels).append(s["username"])
            print(f"+ {'группа' if s['group'] else 'канал'} {s['username']}: {s['title']} · {s['members']} · {s['sale_share']:.0%} объявлений")
    (root / "channels.txt").write_text(",".join(channels) + "\n")
    (root / "groups.txt").write_text(",".join(groups) + "\n")
    print(f"каналов {len(channels)}, групп {len(groups)}; подходящих {sum(map(tg_api.good, res))} из {len(res)}")


def _cut(urls: list[str], fr: list | None, post: str = "", cap: int = 12) -> list[str]:
    """Фото карточки: «url#x,y,w,h,ar@канал/пост:номер». До @ — кадр коллажа в долях исходника (витрина вырезает сама, нет кадра — пусто),
    после — откуда фото: ссылка живёт около суток, по этому адресу сайт берёт свежую (apps/web/lib/photo.ts)."""
    out: list[str] = []
    urls = [u for u in urls if not str(u).startswith("embed:")]
    for i, u in enumerate(urls[:6]):
        f = fr[i] if fr and i < len(fr) else None
        # кадры уже 180 px в исходнике — совсем мыло, такой коллаж показываем целиком
        big = [r for r in f["r"] if r[2] * f.get("w", 1280) >= 180] if f else []
        at = f"@{post}:{i}" if post else ""
        out += [f"{u}#{x},{y},{w},{h},{f['ar']}{at}" for x, y, w, h in big] if len(big) >= (1 if f and f.get("one") else 2) and len(big) == len(f["r"]) else [f"{u}#{at}" if at else u]
    return out[:cap]


def _typos(items: list[dict]) -> None:
    """Лишний ноль или сумы вместо долларов: цена в разы мимо таких же машин. Угадывать не берёмся — «цена не указана»."""
    from collections import defaultdict
    from statistics import median
    g = defaultdict(list)
    key = lambda it: (it["mk"], it["md"], it["y"])  # noqa: E731
    for it in items:
        if it["p"] and it["y"] and it["md"] != "другая модель" and not it["x"].get("rs"):
            g[key(it)].append(it["p"])
    mid = {k: median(v) for k, v in g.items() if len(v) >= 8}
    n = 0
    for it in items:
        m = mid.get(key(it))
        lo, hi = (0.55, 1.8) if "p" in it.get("hd", []) else (0.3, 4)  # цену на слух проверяем строже
        if m and it["p"] and not it["x"].get("rs") and not m * lo <= it["p"] <= m * hi:
            it["hd"] = [k for k in it.get("hd", []) if k != "p"]
            it["p"], n = None, n + 1
            for a in it["also"]:
                a["p"] = a["p"] if a["p"] and m * 0.3 <= a["p"] <= m * 4 else None
    print(f"цена с опечаткой, скрыта: {n}")


PRE = ["https://cdn4.telesco.pe/file/", "https://files-api.itpoint.uz/orient-motors/new-version/images/prod/"]


def _short(u: str) -> str:
    """Общее начало ссылки на фото -> «номер|хвост». Обратно разворачивают apps/web/lib/pack.ts и scripts/shards.mjs."""
    return next((f"{i}|{u[len(p):]}" for i, p in enumerate(PRE) if u.startswith(p)), u)


def _pack(items: list[dict]) -> dict:
    """Лента по столбцам: весит втрое меньше, телефон разбирает её быстрее. Повторяющиеся слова — словарём, дата — минутами."""
    from datetime import datetime
    cols: dict = {}
    for k in dict.fromkeys(k for it in items for k in it):
        v = [it.get(k) for it in items]
        if k == "t":  # «Марка Модель Год» собирается из соседних столбцов
            v = [None if x == " ".join(str(it[f]) for f in ("mk", "md", "y") if it.get(f)) else x for x, it in zip(v, items)]
        elif k == "ph":
            v = [_short(x[0]) if x else None for x in v]
        elif k in ("d", "fd"):
            v = [int(datetime.fromisoformat(x).timestamp() // 60) if x else None for x in v]
        elif k == "p":
            v = [int(x) if x is not None and x == int(x) else x for x in v]
        names = list(dict.fromkeys(v))
        if all(isinstance(x, str) or x is None for x in names) and len(names) < len(v) / 5:
            at = {x: i for i, x in enumerate(names)}
            cols[k] = {"v": names, "i": [at[x] for x in v]}
        else:
            cols[k] = [0 if x is None and k not in ("y", "km", "p", "e") else x for x in v]
    return {"n": len(items), "pre": PRE, "cols": cols}


def removed_ids(url: str = "https://dot-avto-admin.vercel.app/pub/sold/") -> set[int]:
    """Машины, которые убрали по просьбе владельца: в файлы сайта они больше не попадают. Админка молчит — сайт всё равно их скроет."""
    import httpx
    try:
        r = httpx.get(url, timeout=30)
        r.raise_for_status()
        return {int(i) for i, at in r.json()["gone"] if at > 8e15}
    except Exception as e:  # noqa: BLE001
        print("список убранных не получили:", type(e).__name__)
        return set()


def cmd_export(conn, out: str):
    """JSON для витрины. Одна карточка на машину (vehicle): объявления из разных каналов склеены (dedup)."""
    import json
    from pathlib import Path
    from dotavto import dedup
    from dotavto.catalog import clean_model
    print("склейка:", dedup.assign(conn))
    rows = conn.execute("""
        SELECT l.vehicle_id, s.code, l.url, l.title, mk.name, md.name, l.year, l.mileage_km, l.price_usd, l.price_note,
               l.fuel, l.transmission, l.engine_l, l.paint, l.region, l.city, l.photos, l.published_at, l.description, l.extra->'frames', l.extra->'eids', l.extra->'x', l.extra->'th',
               l.extra->'rv', l.extra->'say', l.extra->'heard'
        FROM listings l JOIN sources s ON s.id = l.source_id JOIN vehicles v ON v.id = l.vehicle_id
        LEFT JOIN catalog_makes mk ON mk.id = l.make_id LEFT JOIN catalog_models md ON md.id = l.model_id
        WHERE l.status = 'active' AND v.status = 'active' AND s.enabled
          AND l.published_at > now() - interval '90 days'  -- старые посты почти всегда уже проданы
        ORDER BY l.published_at DESC NULLS LAST""").fetchall()
    off = removed_ids()
    rows = [r for r in rows if r[0] not in off]
    sold7 = conn.execute("SELECT count(*) FROM vehicles WHERE status='sold' AND updated_at > now() - interval '7 days'").fetchone()[0]
    usd = lambda x: float(x) if x and 300 <= float(x) <= 500_000 else None  # noqa: E731
    src = lambda code: code.removeprefix("tg:")  # noqa: E731
    by_v: dict = {}
    covers = Path(out) / "public/rv"
    used: set[str] = set()

    def rounds_of(r):
        """Круглые видео объявления: откуда взять и сколько длится. Обложку ставим свою, если машина в видео нашлась."""
        ch = r[2].removeprefix("https://t.me/").partition("/")[0]
        f = _rv_file(ch, r[23][0][0])
        if (covers / f).exists():
            used.add(f)
        return [[f"{ch}/{i}", s] for i, s in r[23]], f"/rv/{f}#r@{ch}/{r[23][0][0]}:0" if f in used else None

    def cut(r):
        if not r[1].startswith("tg:"):
            return list(r[16])  # у сайтов фото отдельные и ссылки не умирают
        ch, _, ext = (r[2] or "").removeprefix("https://t.me/").partition("/")
        if r[23] and r[20]:  # обложка круглого видео: «#r» — показать кружком
            return [f"{u}#r@{ch}/{r[20][0]}:0" for u in r[16][:1]]
        return _cut(r[16], r[19], f"{ch}/{r[20][0] if r[20] else ext}" if ext.isdigit() else "")

    from dotavto.rounds import clean_paint as _clean, digits, heard, on_topic
    for r in rows:
        r = list(r)
        if r[24] and re.search(r"\b(?:bayk|mototsikl|skuter)", r[24]) and "mashina" not in r[24]:
            continue  # мотоцикл: по подписи «BMW 2150$» не отличить, выдаёт речь
        if not on_topic(r[24]):  # поздравление, реклама канала: к машине не относится ни видео, ни обложка, ни слова
            r[16] = [] if r[20] else r[16]
            r[20] = r[23] = r[24] = r[25] = None
        r[25] = heard(r[24], r[6]) if r[24] else None  # из слов заново: правила понимания речи меняются, а слушать ещё раз не нужно
        md = clean_model(r[4], r[5])
        if md != r[5]:  # имя модели в базе — как написал продавец; на витрину идёт исправленное
            r[3], r[5] = (r[3] or "").replace(f" {r[5]}", "" if md == "другая модель" else f" {md}"), md
        it = by_v.get(r[0])
        if it is None:  # самое свежее объявление машины — основное
            by_v[r[0]] = {"id": r[0], "src": src(r[1]), "url": r[2], "t": r[3], "mk": r[4], "md": r[5], "y": r[6],
                          "km": r[7], "p": usd(r[8]), "pn": r[9], "f": r[10], "tr": r[11], "e": float(r[12]) if r[12] else None,
                          "pt": r[13], "rg": r[14], "ct": r[15], "ph": cut(r), "d": r[17].isoformat() if r[17] else None,
                          "fd": r[17].isoformat() if r[17] else None, "tx": r[18] or "", "n": 1, "also": [], "sx": r[21], "th": (r[22] or [None])[0]}
            if r[23]:
                it = by_v[r[0]]
                it["rvs"], own = rounds_of(r)
                it["say"] = r[24]
                _hear(it, r[25])  # свои слова продавца раньше, чем данные из других каналов
                if own and r[20]:  # своих фото нет, стояла обложка Telegram
                    it["ph"] = [own]
            continue
        # то же объявление в другом канале: дополняем пробелы, запоминаем ссылку и цену
        it["also"].append({"src": src(r[1]), "url": r[2], "p": usd(r[8]), "d": r[17].isoformat() if r[17] else None})
        it["fd"] = r[17].isoformat() if r[17] else it["fd"]
        for k, v in (("km", r[7]), ("f", r[10]), ("tr", r[11]), ("pt", r[13]), ("rg", r[14]), ("ct", r[15]), ("y", r[6])):
            it[k] = it[k] if it[k] is not None else v
        if not it["ph"] and r[16]:
            it["ph"], it["th"] = cut(r), (r[22] or [None])[0]
        if r[23] and not it.get("rvs"):
            (it["rvs"], own), it["say"], it["h"] = rounds_of(r), r[24], r[25]
            if own and (not it["ph"] or r[20] and it["ph"] == cut(r)):
                it["ph"] = [own]
        if not it["tx"]:
            it["tx"] = r[18] or ""
        it["sx"] = it["sx"] or r[21]
        if not it["p"]:
            it["p"] = usd(r[8])
    items = list(by_v.values())
    from dotavto.details import details, partial, seller_text
    from dotavto.text import norm
    for it in items:
        it["n"] = len({it["src"], *(a["src"] for a in it["also"])})
        it["x"] = details(it["tx"], it["t"] or "") | (it.pop("sx") or {})  # поля, которые продавец выбрал на сайте, точнее разбора текста
        it["tx"] = seller_text(it["tx"])
        _hear(it, it.pop("h", None))
        if it.get("say"):
            it["x"]["_say"] = norm(digits(it["say"]))
        if (it.get("say") or "") and "paint" not in it["x"] and _clean(it["say"]):
            it["x"]["paint"] = "чистая"
        it["rv"] = it["rvs"][0][1] or 1 if it.get("rvs") else None
    partial(items, fx.usd_rate(conn) or 0)
    _typos(items)
    for f in covers.glob("*.webp") if covers.exists() else []:
        if f.name not in used:
            f.unlink()  # машина продана или снята — обложка не нужна
    # в ленту — только то, что нужно фильтрам и карточке
    lite = lambda x: {k: v for k, v in {"cl": x.get("cl"), "ps": x.get("posn"), "pz": 1 if x.get("paint") in ("чистая", "без окраса") else None,  # noqa: E731
                                        "gs": x.get("gas"), "tg": x.get("torg"), "ob": x.get("obmen"), "kr": x.get("kredit"), "rs": x.get("rs"),
                                        "dr": x.get("drive")}.items() if v}
    thumb = {it["id"]: t for it in items if (t := it.pop("th"))}  # карточке хватает миниатюры, полное фото — на странице машины
    # full.json — для сборки страниц машин (не публикуется), listings.json — лёгкая лента без текстов
    updated = __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(timespec="minutes")
    dump = lambda path, o: (Path(path).parent.mkdir(parents=True, exist_ok=True),  # noqa: E731
                            Path(path).write_text(json.dumps({"updated": updated, "sold7": sold7} | o, ensure_ascii=False, separators=(",", ":"))))
    dump(Path(out) / "full.json", {"pre": PRE, "items": [{k: v for k, v in it.items() if v not in (None, "", [], {})} | {"ph": [_short(u) for u in it["ph"]]} for it in items]})
    dump(Path(out) / "public/data/listings.json", _pack(
        [{k: v for k, v in it.items() if k not in ("tx", "pt", "url", "also", "x", "pn", "rvs", "say", "hd")} | {"ph": [thumb[it["id"]]] if it["id"] in thumb else it["ph"][:1], "pc": len(it["ph"])} | lite(it["x"])
         for it in items]))
    _search_dict(conn, Path(out) / "public/data/search.json")
    size = lambda f: (Path(out) / f).stat().st_size // 1024  # noqa: E731
    print(f"экспорт: {len(items)} машин из {len(rows)} объявлений; лента {size('public/data/listings.json')} КБ, полный {size('full.json')} КБ")


def _search_dict(conn, path):
    """Словарь умного поиска на сайте: алиасы (уже нормализованы как в парсере) -> марка/модель/регион, курс $."""
    import json
    from dotavto import catalog
    from dotavto.text import norm
    data = json.loads((Path(catalog.__file__).parent / "models.json").read_text())
    models, makes = [], []
    for mk, spec in data.items():
        if mk == "_":
            continue
        for a in [spec["_name"], *spec.get("_aliases", [])]:
            makes.append([norm(a), spec["_name"]])
        for slug, al in spec.items():
            if not slug.startswith("_"):
                models.extend([norm(a), spec["_name"], al[0]] for a in dict.fromkeys(al))
    known = {(m[1], m[2]) for m in models}
    junk = re.compile(r"^(mexanika|mehanika|avtomat|luxe|lyuks|full|kraska|toza|pozi|motor|gaz|benzin|propan|metan|\d+)\b")
    for mk, md in conn.execute("""SELECT mk.name, md.name FROM catalog_models md JOIN catalog_makes mk ON mk.id = md.make_id
                                  JOIN listings l ON l.model_id = md.id AND l.status = 'active'
                                  WHERE md.slug <> 'other' GROUP BY 1, 2 HAVING count(*) >= 2"""):
        md = catalog.clean_model(mk, md)
        if md != "другая модель" and (mk, md) not in known and not junk.match(norm(md)):  # модели из запасного разбора («Farizon», «Velite 6»)
            models.append([norm(md), mk, md])
    regions = []
    rj = json.loads((Path(catalog.__file__).parent / "regions.json").read_text())
    for rg, spec in rj.items():
        regions.extend([norm(a), rg, None] for a in spec["aliases"])
        for city, al in spec.get("cities", {}).items():
            regions.extend([norm(a), rg, city] for a in al)
    rate = conn.execute("SELECT rate_uzs FROM fx_rates WHERE currency='USD' ORDER BY date DESC LIMIT 1").fetchone()
    uniq = lambda xs: list({json.dumps(x, ensure_ascii=False): x for x in xs if x[0]}.values())  # noqa: E731
    path.write_text(json.dumps({"models": uniq(models), "makes": uniq(makes), "regions": uniq(regions),
                                "usd": float(rate[0]) if rate else 12100.0}, ensure_ascii=False, separators=(",", ":")))


def cmd_photos(conn, days: int = 120, sites: int = 4000, part: int = 1000):
    """Хэши фото для склейки: только объявления, у которых их ещё нет; пишем частями.
    У сайтов — одна миниатюра и не больше `sites` за запуск (их сервер медленный): сначала те, у кого в Telegram есть похожая машина."""
    from dotavto import photos
    todo = """status IN ('active','sold') AND photo_hashes IS NULL AND jsonb_array_length(photos) > 0 AND published_at > now() - make_interval(days => %s)"""
    jobs = conn.execute(f"SELECT id, photos FROM listings WHERE {todo} AND url LIKE 'https://t.me/%%' AND NOT (extra ? 'rv' AND extra ? 'eids')", (days,)).fetchall()
    jobs += conn.execute(f"""
        WITH a AS (SELECT * FROM listings WHERE {todo} AND extra ? 'th' AND status = 'active')
        SELECT a.id, jsonb_build_array(a.extra->'th'->0) FROM a
        LEFT JOIN (SELECT model_id, year, array_agg(price_usd) ps FROM listings WHERE url LIKE 'https://t.me/%%' AND status = 'active' AND price_usd > 0 GROUP BY 1, 2) t
          ON t.model_id = a.model_id AND t.year = a.year
        ORDER BY EXISTS (SELECT 1 FROM unnest(t.ps) p WHERE abs(p - a.price_usd) <= 0.05 * a.price_usd) DESC, a.published_at DESC LIMIT %s""", (days, sites)).fetchall()
    n = 0
    for k in range(0, len(jobs), part):
        res = photos.fetch_hashes([(i, list(p)) for i, p in jobs[k:k + part]])
        n += sum(bool(h) for h in res.values())
        with conn.transaction():
            for lid, hs in res.items():
                conn.execute("UPDATE listings SET photo_hashes=%s WHERE id=%s", (hs, lid))
    print(f"фото: {len(jobs)} объявлений, с хэшами {n}")


def cmd_check(conn, new: bool = False, limit: int = 60000):
    """Каждое активное объявление ещё висит и ещё продаётся? Удалённые, проданные и из закрытых групп — в архив.
    new — только те, что в этот запуск ещё не смотрели (после сбора новых)."""
    from dotavto import check
    rows = conn.execute("""SELECT l.id, l.source_id, s.title, l.external_id, l.phone_hash IS NOT NULL,
                                  COALESCE(l.extra, '{}'::jsonb) ? 'chk' OR l.published_at > now() - interval '3 days',
                                  l.photos, l.extra->'eids', COALESCE((l.extra->>'pt')::bigint, 0) < extract(epoch FROM now()) - 36000
                           FROM listings l JOIN sources s ON s.id = l.source_id
                           WHERE s.kind = 'telegram' AND s.enabled AND l.status = 'active' AND l.published_at > now() - interval '90 days'
                             AND (NOT %s OR COALESCE((l.extra->>'chk')::bigint, 0) < extract(epoch FROM now()) - 5400)
                           ORDER BY l.published_at DESC LIMIT %s""", (new, limit)).fetchall()
    res = check.fetch([(r[0], r[2], r[3]) for r in rows])
    c, bad = Counter(v for v, *_ in res.values()), {}
    if c["ok"] < 0.5 * len(rows):
        print(f"check: живых меньше половины {dict(c)} — похоже на сбой Telegram, ничего не снимаю")
        return
    # пропали почти все посты живого канала разом — похоже на сбой виджета, а не на продажи
    for sid in {r[1] for r in rows}:
        ids = [r[0] for r in rows if r[1] == sid]
        bad[sid] = len(ids) > 10 and sum(res[i][0] == "gone" for i in ids) > 0.8 * len(ids)
    off = Counter()
    for lid, sid, _, ext, had_phone, fresh, *_ in rows:
        v, target, _ = res[lid]
        if target:
            off["продано по ответу"] += db.mark_sold(conn, sid, str(target), "reply")
        if v in ("ok", "unknown") or v == "gone" and bad[sid] or v == "nophone" and not had_phone:
            continue
        # «продано за 7 дней» считаем честно: давно висевшее при первой проверке просто снимаем
        sold = fresh and v in ("gone", "sold", "nophone")
        why = {"gone": "deleted", "sold": "text", "nophone": "phone_removed", "closed": "channel_gone", "note": "sold_note"}[v]
        off[why] += db.mark_sold(conn, sid, ext, why, "sold" if sold else "removed")
    done = [i for i, (v, *_) in res.items() if v == "ok"]
    conn.execute("UPDATE listings SET extra = COALESCE(extra, '{}'::jsonb) || jsonb_build_object('chk', extract(epoch FROM now())::bigint) WHERE id = ANY(%s)", (done,))
    renewed = _renew(conn, [(r[0], r[2], r[6], r[7], res[r[0]][2]) for r in rows if r[8] and res[r[0]][0] == "ok"])
    conn.commit()
    print(f"ссылки на фото обновлены: {renewed}")
    print(f"проверено {len(rows)}: {dict(c)}; снято с витрины: {dict(off)}")


def _renew(conn, rows: list[tuple]) -> int:
    """Ссылки Telegram на фото живут около суток — берём свежие из виджета поста. rows: [(id, канал, фото, eids, свежие)]."""
    from dotavto import photos
    real = [r for r in rows if r[2] and not str(r[2][0]).startswith("embed:")]
    # фото группы бывают в соседних сообщениях: их id запомнены в eids
    near = photos.fetch_embeds([(i, ch, eids) for i, ch, _, eids, _ in real if eids])
    n = 0
    for lid, _, old, _, new in real:
        new = near.get(lid) or new
        if not new:
            continue
        # столько же фото — это те же снимки, найденные кадры коллажей остаются
        conn.execute("UPDATE listings SET photos = %s, extra = (CASE WHEN %s THEN COALESCE(extra, '{}'::jsonb) ELSE COALESCE(extra, '{}'::jsonb) - 'frames' - 'fv' END) "
                     "|| jsonb_build_object('pt', extract(epoch FROM now())::bigint) WHERE id = %s", (Jsonb(new), len(new) == len(old), lid))
        n += 1
    return n


def cmd_embeds(conn, limit: int = 4000):
    """Фото постов из групп: заготовки «embed:<id>» (и старые посты без фото) -> ссылки из публичного виджета поста."""
    from psycopg.types.json import Jsonb
    from dotavto import photos
    rows = conn.execute("""SELECT l.id, s.code, l.external_id, l.photos FROM listings l JOIN sources s ON s.id = l.source_id
                           WHERE s.kind = 'telegram' AND l.status = 'active' AND l.published_at > now() - interval '60 days'
                             AND (l.photos->>0 LIKE 'embed:%%'
                                  OR jsonb_array_length(l.photos) = 0 AND NOT (COALESCE(l.extra, '{}'::jsonb) ? 'embed'))
                           ORDER BY l.published_at DESC LIMIT %s""", (limit,)).fetchall()
    jobs = []
    for lid, code, ext, ph in rows:
        ids = [p.removeprefix("embed:") for p in ph if str(p).startswith("embed:")] or [ext]
        jobs.append((lid, code.removeprefix("tg:"), ids[:4]))  # альбом виджет обычно показывает целиком — хватает пары запросов
    res = photos.fetch_embeds(jobs)
    ext = {r[0]: r[2] for r in rows}
    for lid, _, ids in jobs:
        x = {"embed": 1} | ({"eids": ids} if ids != [ext[lid]] else {})
        conn.execute("UPDATE listings SET photos = %s, extra = (COALESCE(extra, '{}'::jsonb) - 'frames' - 'fv') || %s WHERE id=%s", (Jsonb(res[lid]), Jsonb(x), lid))
    conn.commit()
    print(f"фото из групп: {len(jobs)} постов, с фото {sum(bool(u) for u in res.values())}")


def cmd_frames(conn, limit: int = 30000):
    """Коллажи -> отдельные кадры (прямоугольники в долях; витрина вырезает при показе)."""
    from psycopg.types.json import Jsonb
    from dotavto import photos
    jobs = conn.execute("""SELECT id, photos FROM listings WHERE status = 'active' AND jsonb_array_length(photos) > 0 AND url LIKE 'https://t.me/%%'
                           AND COALESCE(extra->>'fv', '') <> '4' AND NOT (extra ? 'rv' AND extra ? 'eids') AND photos->>0 NOT LIKE 'embed:%%' AND published_at > now() - interval '90 days'
                           ORDER BY published_at DESC LIMIT %s""", (limit,)).fetchall()
    res = photos.fetch_frames([(i, list(p)) for i, p in jobs])
    for lid, (fr, hs) in res.items():
        conn.execute("UPDATE listings SET extra = COALESCE(extra, '{}'::jsonb) || %s, "
                     "photo_hashes = CASE WHEN %s THEN ARRAY(SELECT DISTINCT unnest(COALESCE(photo_hashes, '{}') || %s::bigint[])) ELSE photo_hashes END "
                     "WHERE id=%s", (Jsonb({"frames": fr, "fv": "4"}), bool(hs), hs, lid))
    conn.commit()
    n = sum(1 for fr, _ in res.values() for f in fr if f)
    ws = sorted(f["w"] for fr, _ in res.values() for f in fr if f)
    print(f"коллажи: {len(jobs)} объявлений, разрезано фото {n} из {sum(len(fr) for fr, _ in res.values())}; "
          f"ширина коллажей: медиана {ws[len(ws) // 2] if ws else 0} px")


def _rv_file(channel: str, pid) -> str:
    return f"{channel.lower()}-{pid}.webp"


def cmd_rounds(conn, out: str, minutes: float = 35, part: str = "", save: str = ""):
    """Круглые видео: сначала всем обложки (секунды на штуку), потом речь (полминуты-минута на штуку), пока не выйдет время. Новые первыми."""
    from pathlib import Path
    from concurrent.futures import ThreadPoolExecutor
    from dotavto import rounds as rd
    folder, stop = Path(out) / "public/rv", time.time() + minutes * 60
    folder.mkdir(parents=True, exist_ok=True)
    rows = conn.execute("""SELECT l.id, s.title, l.extra->'rv', l.extra ? 'say', l.year, l.extra ? 'nocov', l.published_at > now() - interval '1 day'
                           FROM listings l JOIN sources s ON s.id = l.source_id
                           WHERE l.status = 'active' AND s.enabled AND jsonb_array_length(l.extra->'rv') > 0 AND l.published_at > now() - interval '90 days'
                           ORDER BY l.published_at DESC""").fetchall()
    heard: dict[int, dict] = {}

    def put(lid, x):
        conn.execute("UPDATE listings SET extra = extra || %s WHERE id = %s", (Jsonb(x), lid))
        conn.commit()
        if save:  # после каждого видео: оборвётся машина — сделанное останется
            heard[lid] = x
            Path(save).write_text(json.dumps(heard, ensure_ascii=False))
    if part:  # очередь делят несколько машин: «2/8» — те, чей номер даёт остаток 2; обложки не трогаем
        k, n = map(int, part.split("/"))
        rows = [r for r in rows if not r[3] and r[0] % n == k]
    c = Counter()
    with tg.client() as http:
        def video(ch, pid):
            for pause in (2, 0):
                try:
                    return rd.fetch(http, ch, pid)
                except Exception as e:  # noqa: BLE001 — сеть
                    print(f"  {ch}/{pid}: {type(e).__name__}")
                    time.sleep(pause)
            return None

        def best(row):
            _, ch, rv, *_ = row
            if time.time() > stop:
                return row, None, False
            try:
                return row, next((w for pid, _ in rv if (b := video(ch, pid)) and (w := rd.cover(b))), None), True
            except Exception as e:  # noqa: BLE001 — битый файл не валит прогон
                print(f"  обложка {ch}/{rv[0][0]}: {type(e).__name__}: {e}")
                return row, None, True

        todo = [] if part else [r for r in rows if not r[5] and not (folder / _rv_file(r[1], r[2][0][0])).exists()]
        if todo:
            rd.warm()
        with ThreadPoolExecutor(4) as ex:
            for (lid, ch, rv, *_, fresh), got, done in ex.map(best, todo):
                if got:
                    (folder / _rv_file(ch, rv[0][0])).write_bytes(got)
                    c["обложек"] += 1
                elif done and not fresh:
                    put(lid, {"nocov": 1})
        ready = (rd.CACHE / "rubaistt/model.bin").exists()
        for lid, ch, rv, said, year, _, fresh in rows if ready else []:
            if said or time.time() > stop:
                c["ждут речи"] += not said
                continue
            try:
                got = [b for pid, _ in rv if (b := video(ch, pid))]
                say = " ".join(rd.listen(b) for b in got)
            except Exception as e:  # noqa: BLE001
                print(f"  речь {ch}/{rv[0][0]}: {type(e).__name__}: {e}")
                continue
            if got or not fresh:
                put(lid, {"say": rd.mask(say), "heard": rd.heard(say, year)})
                c["расшифровано"] += bool(say)
                c["с данными"] += bool(rd.heard(say, year))
    print(f"круглые видео: {len(rows)} объявлений, {dict(c)}")


def cmd_rounds_apply(conn, folder: str):
    """Сложить в базу то, что расслышали несколько машин (rounds --part --save)."""
    from pathlib import Path
    n = 0
    for f in sorted(Path(folder).rglob("*.json")):
        for lid, x in json.loads(f.read_text()).items():
            n += conn.execute("UPDATE listings SET extra = extra || %s WHERE id = %s AND NOT extra ? 'say'",
                              (Jsonb({k: x[k] for k in ("say", "heard") if k in x}), int(lid))).rowcount
    conn.commit()
    print(f"речь из очереди: {n} объявлений")


def _hear(it: dict, h: dict | None) -> None:
    """Пустые поля карточки — со слов из видео. Написанному в тексте верим больше; что взято на слух, помечаем (hd)."""
    got = [k for k in ("y", "km", "p", "f", "tr") if h and it[k] is None and h.get(k) is not None]
    for k in got:
        it[k] = h[k]
    if "y" in got and it["t"] and not it["t"].endswith(str(h["y"])):
        it["t"] = f"{it['t']} {h['y']}"
    if got:
        it["hd"] = got


def cmd_reparse(conn):
    """Перепарсить сохранённые тексты текущей версией парсера (без сети). Хэш телефона сохраняем:
    вне UZ текст хранится маскированным, и телефона в нём уже нет."""
    from dotavto.sources import telegram as tg
    # только то, что разобрано старой версией парсера: запуск без изменений почти мгновенный
    rows = conn.execute("""SELECT l.id, l.source_id, s.code, l.external_id, l.published_at, l.description, l.photos, l.phone_hash, l.status, l.extra->'rv', l.extra->>'removed_reason'
                           FROM listings l JOIN sources s ON s.id = l.source_id
                           WHERE s.kind = 'telegram' AND COALESCE(l.parser_version, 0) < %s""", (tg.PARSER_VERSION,)).fetchall()
    usd_rate = fx.usd_rate(conn)
    c = {"created": 0, "updated": 0, "same": 0, "dropped": 0}
    for lid, sid, code, ext, date, text, photos, ph, st, rv, why in rows:
        d = tg.extract(tg.Post(code.removeprefix("tg:"), int(ext), date, text or "", photos or [], rounds=[{"id": i, "s": n} for i, n in rv or []]))
        if d is None:
            conn.execute("UPDATE listings SET status='removed', removed_at=COALESCE(removed_at, now()), parser_version=%s, "
                         "extra = extra || '{\"removed_reason\": \"not_listing\"}' WHERE id=%s", (tg.PARSER_VERSION, lid))
            c["dropped"] += 1
            continue
        d.pop("extra")  # видео уже связаны при сборе
        if st == "removed" and why != "not_listing":  # скрытое раньше (нет контакта и т.п.) не возвращаем
            conn.execute("UPDATE listings SET parser_version=%s WHERE id=%s", (tg.PARSER_VERSION, lid))
            continue
        if st == "removed":  # прежний разбор не признал объявлением, нынешний признал
            conn.execute("UPDATE listings SET extra = extra - 'removed_reason' WHERE id=%s", (lid,))
        d["phone_hash"] = d["phone_hash"] or ph
        c[db.upsert_listing(conn, sid, d, usd_rate)] += 1
    conn.commit()
    print("перепарсено:", c)


def cmd_stats(conn):
    q = lambda s: conn.execute(s).fetchall()  # noqa: E731
    print("объявлений:", q("SELECT count(*) FROM listings")[0][0])
    print("топ моделей:", q("SELECT m.name, count(*) FROM listings l JOIN catalog_models m ON m.id=l.model_id GROUP BY 1 ORDER BY 2 DESC LIMIT 10"))
    print("по источникам:", q("SELECT s.code, count(*) FROM listings l JOIN sources s ON s.id=l.source_id GROUP BY 1 ORDER BY 2 DESC"))


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("migrate")
    p = sub.add_parser("tg")
    p.add_argument("channels")
    p.add_argument("--pages", type=int, default=5)
    sub.add_parser("stats")
    sub.add_parser("reparse")
    p = sub.add_parser("tgapi")
    p.add_argument("groups")
    p.add_argument("--days", type=int, default=90)
    p = sub.add_parser("check")
    p.add_argument("--new", action="store_true")
    p = sub.add_parser("site")
    p.add_argument("--full", action="store_true")
    p = sub.add_parser("photos")
    p.add_argument("--sites", type=int, default=4000)
    sub.add_parser("embeds")
    p = sub.add_parser("rounds")
    p.add_argument("--out", default="../apps/web")
    p.add_argument("--minutes", type=float, default=35)
    p.add_argument("--part", default="")
    p.add_argument("--save", default="")
    sub.add_parser("rounds-apply").add_argument("folder")
    sub.add_parser("frames")
    sub.add_parser("dedup")
    p = sub.add_parser("discover")
    p.add_argument("--dir", default=".")
    p = sub.add_parser("export")
    p.add_argument("--out", default="../apps/web")
    a = ap.parse_args()
    conn = None if a.cmd == "discover" else db.connect()
    if a.cmd == "migrate":
        print("применено:", db.migrate(conn) or "ничего нового")
    elif a.cmd == "tg":
        cmd_tg(conn, a.channels.split(","), a.pages)
    elif a.cmd == "tgapi":
        cmd_tgapi(conn, [g for g in a.groups.split(",") if g], a.days)
    elif a.cmd == "check":
        cmd_check(conn, a.new)
    elif a.cmd == "site":
        cmd_site(conn, a.full)
    elif a.cmd == "photos":
        cmd_photos(conn, sites=a.sites)
    elif a.cmd == "rounds":
        cmd_rounds(conn, a.out, a.minutes, a.part, a.save)
    elif a.cmd == "rounds-apply":
        cmd_rounds_apply(conn, a.folder)
    elif a.cmd == "embeds":
        cmd_embeds(conn)
    elif a.cmd == "frames":
        cmd_frames(conn)
    elif a.cmd == "dedup":
        from dotavto import dedup
        print(dedup.assign(conn))
    elif a.cmd == "discover":
        cmd_discover(conn, a.dir)
    elif a.cmd == "reparse":
        cmd_reparse(conn)
    elif a.cmd == "export":
        cmd_export(conn, a.out)
    else:
        cmd_stats(conn)


if __name__ == "__main__":
    main()
