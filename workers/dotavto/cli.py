"""CLI: python -m dotavto.cli <команда>.

  migrate                          применить db/migrations
  tg <ch1,ch2,...> [--pages N]     собрать каналы (N страниц по ~20 постов назад)
  stats                            короткая сводка по базе
"""
import argparse
import time
from collections import Counter

from psycopg.types.json import Jsonb

from dotavto import db
from dotavto.sources import telegram as tg


def cmd_tg(conn, channels: list[str], pages: int):
    with tg.client() as http:
        for ch in channels:
            sid = db.source_id(conn, f"tg:{ch.lower()}", "telegram", ch)
            run = conn.execute("INSERT INTO ingest_runs (source_id) VALUES (%s) RETURNING id", (sid,)).fetchone()[0]
            c, fill, fetched, before = Counter(), Counter(), 0, None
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
                    d = tg.extract(p)
                    if d is None:
                        c["skipped"] += 1
                        continue
                    c[db.upsert_listing(conn, sid, d)] += 1
                    for k in ("model", "price_amount", "year", "mileage_km", "region"):
                        fill[k] += d.get(k) is not None
                before = min(p.id for p in posts)
                time.sleep(1.0)  # вежливо
            n = max(1, c["created"] + c["updated"] + c["same"])
            conn.execute(
                "UPDATE ingest_runs SET finished_at=now(), fetched=%s, created=%s, updated=%s, skipped=%s, errors=%s, fill_rates=%s WHERE id=%s",
                (fetched, c["created"], c["updated"], c["skipped"], c["errors"],
                 Jsonb({k: round(v / n, 2) for k, v in fill.items()}), run))
            print(f"{ch}: постов {fetched}, новых {c['created']}, обновлено {c['updated']}, пропущено {c['skipped']}")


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
    a = ap.parse_args()
    conn = db.connect()
    if a.cmd == "migrate":
        print("применено:", db.migrate(conn) or "ничего нового")
    elif a.cmd == "tg":
        cmd_tg(conn, a.channels.split(","), a.pages)
    else:
        cmd_stats(conn)


if __name__ == "__main__":
    main()
