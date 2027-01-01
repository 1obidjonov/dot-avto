-- dot.avto: объявления, которые люди подают прямо у нас (сайт → /v1/ads, docs/api/account.md).
-- Имя и телефон продавца показываем на сайте открыто; хранить их за рубежом можно (ЗРУ-1125 от 26.03.2026).

ALTER TABLE users ADD COLUMN blocked boolean NOT NULL DEFAULT false;   -- закрыт админкой: объявлений не видно, новых не подать
ALTER TABLE user_sessions ADD COLUMN sess text;                        -- ключ входа dot ID, зашифрован
ALTER TABLE user_sessions ADD COLUMN checked_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE ads (
  id            int PRIMARY KEY,               -- случайный, от 1 000 000 000: не совпадает с машинами из каналов
  user_id       bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status        text NOT NULL DEFAULT 'review' CHECK (status IN ('review', 'live', 'rejected', 'hidden', 'sold')),
  reason        text,                          -- почему отклонили: видит продавец
  mk text NOT NULL, md text NOT NULL,
  y int NOT NULL, km int NOT NULL,
  price         bigint NOT NULL,               -- как назвал продавец, в валюте cur
  cur           text NOT NULL CHECK (cur IN ('usd', 'uzs')),
  f text NOT NULL, tr text NOT NULL, e numeric(3,1),
  rg text NOT NULL, ct text,
  x             jsonb NOT NULL DEFAULT '{}',   -- остальное: цвет, краска, позиция, торг (apps/web/lib/ad.ts)
  tx            text NOT NULL DEFAULT '',
  name text NOT NULL, phone text NOT NULL, tg text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  published_at  timestamptz,                   -- первый выход на сайт
  bumped_at     timestamptz,                   -- дата в ленте: публикация или продление
  expires_at    timestamptz                    -- после этого дня на сайте не видно, пока не продлят
);
CREATE INDEX ON ads (user_id);
CREATE INDEX ON ads (status, created_at);

-- Фото лежат в базе: отдельного хранилища пока нет. Сайт сам сжимает их перед отправкой (до 1600 точек, без геометок).
CREATE TABLE ad_photos (
  id          text PRIMARY KEY,                -- случайный: пока объявление не вышло, адрес знает только продавец
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ad_id       int REFERENCES ads(id) ON DELETE CASCADE,  -- NULL — загружено, но объявление ещё не отправлено
  pos         int NOT NULL DEFAULT 0,
  type        text NOT NULL,
  big         bytea NOT NULL,
  small       bytea NOT NULL,
  bytes       int NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON ad_photos (ad_id, pos);
CREATE INDEX ON ad_photos (user_id);
