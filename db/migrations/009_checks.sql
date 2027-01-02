-- dot.avto: проверки объявлений в боте dot. Нужны, чтобы видеть, пользуются ли проверкой и возвращаются ли.
-- Ни текста, ни фото, ни Telegram человека здесь нет: who — хеш, по нему можно только понять, что это тот же человек.
CREATE TABLE checks (
  id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  who      text NOT NULL,
  kind     text NOT NULL CHECK (kind IN ('post', 'text', 'photo', 'link', 'video')),
  res      text NOT NULL,             -- ok — ответили о машине, иначе почему не вышло
  verdict  text,                      -- low, mid, high, odd, part, none
  mk       text,
  md       text,
  known    boolean NOT NULL DEFAULT false,  -- машина нашлась у нас
  at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON checks (at);
CREATE INDEX ON checks (who, at);
