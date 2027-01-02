-- dot.avto: просьбы убрать объявление, фото или номер. Ответить обязаны по закону о персональных данных (ЗРУ-547, ст. 17, 29–31).
CREATE TABLE removals (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  car_id    bigint,                          -- машина на сайте; пусто — написали о канале или о другом
  who       text NOT NULL CHECK (who IN ('seller', 'photo', 'channel', 'other')),
  note      text NOT NULL DEFAULT '',
  contact   text NOT NULL DEFAULT '',        -- куда ответить, если человек оставил
  status    text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'done', 'no')),
  by_id     bigint REFERENCES admin_users(id) ON DELETE SET NULL,
  at        timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE INDEX ON removals (status, at);
-- removed: убрали по просьбе владельца. В отличие от sold новый пост машину не вернёт.
ALTER TABLE car_marks DROP CONSTRAINT car_marks_state_check;
ALTER TABLE car_marks ADD CONSTRAINT car_marks_state_check CHECK (state IN ('sold', 'ok', 'removed'));
