-- dot.avto: имя, ник и фото из dot ID. Из почты имя не делаем: почту показываем только как почту.
-- Человек меняет их в dot ID; у нас копия, обновляется при входе и раз в минуту, пока он на сайте. photo — ссылка dot ID.
ALTER TABLE users ADD COLUMN name text, ADD COLUMN nick text, ADD COLUMN photo text;
ALTER TABLE admin_users ADD COLUMN name text, ADD COLUMN photo text;
