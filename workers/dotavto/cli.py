"""CLI: python -m dotavto.cli <команда>.

  migrate                          применить db/migrations
  tg <ch1,ch2,...> [--pages N]     собрать каналы (N страниц по ~20 постов назад)
  export [--out DIR]               JSON для витрины (DIR/full.json + DIR/public/data/listings.json)
  stats                            короткая сводка по базе
"""
import argparse
import time
from collections import Counter

from psycopg.types.json import Jsonb

from dotavto import db, fx
from dotavto.sources import telegram as tg


def cmd_tg(conn, channels: list[str], pages: int):
    usd_rate = fx.usd_rate(conn)
    with tg.client() as http:
        for ch in channels:
            sid = db.source_id(conn, f"tg:{ch.lower()}", "telegram", ch)
            run = conn.execute("INSERT INTO ingest_runs (source_id) VALUES (%s) RETURNING id", (sid,)).fetchone()[0]
            c, fill, fetched, before = Counter(), Counter(), 0, None
            marks, no_contact = {}, []  # проданные: ответы «сотилди»; объявления без контакта
            for _ in range(pages):
                try:
                    posts = tg.parse_page(tg.fetch_page(http, ch, before), ch)
                except Exception as e:  # noqa: BLE001 — ошибку пишем в прогон, идём дальше
                    c["errors"] += 1
                    print(f"  {ch}: {e}")
                    break
                if not posts:
                    break
                fetched += len(posts)
                for p in posts:
                    if (t := tg.sold_target(p)) is not None:
                        marks[t] = "reply"
                        continue
                    try:
                        d = tg.extract(p)
                        res = db.upsert_listing(conn, sid, d, usd_rate) if d else None
                    except Exception as e:  # noqa: BLE001 — один кривой пост не валит прогон
                        c["errors"] += 1
                        print(f"  {ch}/{p.id}: {type(e).__name__}: {e}")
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
                before = min(p.id for p in posts)
                time.sleep(1.0)  # вежливо
            n = max(1, c["created"] + c["updated"] + c["same"])
            # канал, где почти у всех есть номер: объявление без номера — номер закрыли после продажи
            if c["contact"] / n >= 0.9:
                marks.update({int(x): "no_contact" for x in no_contact})
            c["sold"] = sum(db.mark_sold(conn, sid, str(ext), why) for ext, why in marks.items())
            conn.execute(
                "UPDATE ingest_runs SET finished_at=now(), fetched=%s, created=%s, updated=%s, skipped=%s, errors=%s, fill_rates=%s WHERE id=%s",
                (fetched, c["created"], c["updated"], c["skipped"], c["errors"],
                 Jsonb({k: round(v / n, 2) for k, v in fill.items()}), run))
            print(f"{ch}: постов {fetched}, новых {c['created']}, обновлено {c['updated']}, пропущено {c['skipped']}, продано {c['sold']}")


def cmd_export(conn, out: str):
    """JSON для витрины v0. Дубли (тот же телефон + модель + год + цена) склеиваем, оставляя свежий."""
    import json
    from pathlib import Path
    rows = conn.execute("""
        SELECT l.id, s.code, l.url, l.title, mk.name, md.name, md.slug, l.year, l.mileage_km, l.price_usd, l.price_note,
               l.fuel, l.transmission, l.engine_l, l.paint, l.region, l.city, l.photos, l.published_at, l.description,
               l.phone_hash
        FROM listings l JOIN sources s ON s.id = l.source_id
        LEFT JOIN catalog_makes mk ON mk.id = l.make_id LEFT JOIN catalog_models md ON md.id = l.model_id
        WHERE l.status = 'active' AND s.enabled AND l.model_id IS NOT NULL
          AND l.published_at > now() - interval '90 days'  -- старые посты в каналах почти всегда уже проданы
        ORDER BY l.published_at DESC NULLS LAST""").fetchall()
    # та же машина (телефон + модель + год), проданная в любом канале, уходит в архив и из остальных
    sold = {(ph, md, y): at for ph, md, y, at in conn.execute("""
        SELECT l.phone_hash, md.slug, l.year, max(COALESCE(l.removed_at, l.published_at)) FROM listings l
        JOIN catalog_models md ON md.id = l.model_id WHERE l.status = 'sold' AND l.phone_hash IS NOT NULL GROUP BY 1,2,3""")}
    sold7 = conn.execute("SELECT count(DISTINCT COALESCE(phone_hash || model_id::text || year::text, id::text)) FROM listings "
                         "WHERE status='sold' AND removed_at > now() - interval '7 days'").fetchone()[0]
    seen, items = {}, []
    for r in rows:
        at = sold.get((r[20], r[6], r[7])) if r[20] else None
        if at and r[18] and r[18] <= at:
            continue
        key = (r[20], r[6], r[7], r[9]) if r[20] else None
        if key and key in seen:
            seen[key]["n"] += 1  # то же объявление в другом канале
            continue
        price = float(r[9]) if r[9] and 300 <= float(r[9]) <= 500_000 else None
        it = {"id": r[0], "src": r[1].removeprefix("tg:"), "url": r[2], "t": r[3], "mk": r[4], "md": r[5], "y": r[7],
              "km": r[8], "p": price, "pn": r[10], "f": r[11], "tr": r[12], "e": float(r[13]) if r[13] else None,
              "pt": r[14], "rg": r[15], "ct": r[16], "ph": r[17][:6], "d": r[18].isoformat() if r[18] else None,
              "tx": (r[19] or "")[:900], "n": 1}
        if key:
            seen[key] = it
        items.append(it)
    # full.json — для сборки страниц машин (не публикуется), listings.json — лёгкая лента без текстов
    updated = __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(timespec="minutes")
    dump = lambda path, its: (Path(path).parent.mkdir(parents=True, exist_ok=True),  # noqa: E731
                              Path(path).write_text(json.dumps({"updated": updated, "sold7": sold7, "items": its}, ensure_ascii=False, separators=(",", ":"))))
    dump(Path(out) / "full.json", items)
    dump(Path(out) / "public/data/listings.json", [{k: v for k, v in it.items() if k not in ("tx", "pt", "url")} | {"ph": it["ph"][:1], "pc": len(it["ph"])} for it in items])
    size = lambda f: (Path(out) / f).stat().st_size // 1024  # noqa: E731
    print(f"экспорт: {len(items)} объявлений (из {len(rows)}); лента {size('public/data/listings.json')} КБ, полный {size('full.json')} КБ")


def cmd_reparse(conn):
    """Перепарсить сохранённые тексты текущей версией парсера (без сети). Хэш телефона сохраняем:
    вне UZ текст хранится маскированным, и телефона в нём уже нет."""
    from dotavto.sources import telegram as tg
    rows = conn.execute("""SELECT l.id, l.source_id, s.code, l.external_id, l.published_at, l.description, l.photos, l.phone_hash
                           FROM listings l JOIN sources s ON s.id = l.source_id WHERE s.kind = 'telegram'""").fetchall()
    usd_rate = fx.usd_rate(conn)
    c = {"created": 0, "updated": 0, "same": 0, "dropped": 0}
    for lid, sid, code, ext, date, text, photos, ph in rows:
        d = tg.extract(tg.Post(code.removeprefix("tg:"), int(ext), date, text or "", photos or []))
        if d is None:
            conn.execute("UPDATE listings SET status='removed', removed_at=COALESCE(removed_at, now()) WHERE id=%s", (lid,))
            c["dropped"] += 1
            continue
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
    p = sub.add_parser("export")
    p.add_argument("--out", default="../apps/web")
    a = ap.parse_args()
    conn = db.connect()
    if a.cmd == "migrate":
        print("применено:", db.migrate(conn) or "ничего нового")
    elif a.cmd == "tg":
        cmd_tg(conn, a.channels.split(","), a.pages)
    elif a.cmd == "reparse":
        cmd_reparse(conn)
    elif a.cmd == "export":
        cmd_export(conn, a.out)
    else:
        cmd_stats(conn)


if __name__ == "__main__":
    main()
