# Источники: разведка (декабрь 2026)

| Источник | Доступ из облака (не UZ IP) | Как брать | Статус |
|---|---|---|---|
| OLX.uz | ✅ 01.01.2027 раздел легковых открывается и из-за рубежа (200); раньше был 403 от CloudFront, может вернуться | `/api/v1/offers/` (JSON), с зарубежного IP не проверяли | ждёт разрешения OLX |
| Avtoelon.uz | ❌ главная открывается, а объявления и каталог отдают 404 (гео-фильтр, проверено и в Chromium; повторно 01.01.2027 — то же) | HTML `/a/show/<id>`, каталог `/avto/<марка>/`. Фото на `kluz-photos-*.kcdn.online` (группа Kolesa). На сайте ~42 тыс. объявлений | ждёт разрешения и UZ-сервера |
| **A-bozor.uz** | ✅ открывается отовсюду | Страница каталога `/ru/filter/autos/<марка>[/<модель>]?page=N` — 40 машин со всеми полями (листать разрешает robots.txt; `/api/` закрыт, туда не ходим). Дальше 250-й страницы каталог не отдаёт, поэтому обход по маркам. Живые объявления — по карте сайта. Телефон скрыт, кроме написанного в описании (~5%). Фото не протухают. Соглашение сайта запрещает заходить программой, копировать и публиковать объявления и фото без письменного разрешения; номер виден только после входа, с лимитом на аккаунт | **написан, выключен** (`ABOZOR` в `refresh-data.yml`), ждёт решения владельца; ~23 тыс. |
| turbom.uz | ✅ | HTML, карта сайта `?page=...&id=` | ~750 страниц, часть — мотоциклы и посты из их же канала @tturbom_uz; телефон открыт; не берём (решение владельца) |
| auto.uz | ✅ | Nuxt, `/ru/cars/used?page=N` по 20, номер объявления `o_911`; карта сайта неполная | не меньше 160 живых, в описании поля полные, на очереди |
| e-auksion.uz | страница на скриптах | нужна разведка | отдельный раздел |
| Telegram-каналы | ✅ `t.me/s/<канал>` без аккаунта, листаем назад через `?before=<id>` | Парсер `workers/dotavto/sources/telegram.py` | **работает** |
| Telegram-группы (чаты) | превью нет | Telethon с аккаунтом, только с сервера | позже |

**Вывод:** UZ-сервер точно нужен для Avtoelon; OLX с 01.01.2027 открывается и без него. Обоим мешают правила сайтов (см. `PLAN.md`). Telegram-каналы можно собирать откуда угодно.

## Telegram: найденные каналы

Посты в основном по шаблону (узбекская кириллица): «#Модель сотилади / Йили / Пробег / Краска / Ёқилғи / 💰 цена$ / ☎️ / 🏠 регион». Хватает разбора правилами, LLM пока не нужна.

| Канал | Подписчики | Примечание |
|---|---|---|
| `mashinabozor` (=`namangan`) | 203K | Наманган, крупнейший |
| `moshinabozor` (=`mashina_bozori`) | 35.9K | вся страна |
| `avtobozor` | 20K | Фергана |
| `avto_bozor` (=`shopirlar_xaydovchilar`) | 16.8K | |
| `avto_elon` | 2.15K | |
| `moshin_bozor_buxoro` | 1.43K | Бухара |
| `avtobozor_qashqadaryo` | 1.36K | Кашкадарья |
| `Avtosalon` | 1.62K | |
| Сеть каналов по моделям: `CobaltR4bozor`, `LacettiGentraBozor`, `NexiaR3bozor`, `SparkR2bozor`, `DamasLabo_Bozor`, `MatizBozorUZB`, `TrackerBozori`, `MalibuBozorUZ`, `CaptivaBozorUZ`, `OnixBozori`, `EpicaBozori`, `OrlandoBozor`, `EquinoxBozor`, `TicoBozoriUz`, `LadaVAZbozor`, `RusAvtoBozor`, `InomarkaAvtoBozor`, `InomarkaBozorMercedesBMW`, `AvariyaMoshinalar` | 60–600 | мало подписчиков, но постят много и всегда по шаблону |

Не объявления (исключены): `chevroletUzbekistan`, `uzautomotorscom` (официальные новости), `avtoelon` (канал сайта).

**Как искать дальше:** каналы почти не ссылаются друг на друга, поэтому путь по упоминаниям даёт мало. Нужен поиск Telegram и похожие каналы (`channels.getChannelRecommendations`) через аккаунт (Telethon) на сервере. Это следующий шаг, когда будет сервер.

## Первый прогон (8 каналов × 10 страниц)

1214 объявлений. Заполненность полей: год 90–100%, модель 84–100%, цена 67–97%, пробег 80–90%, регион 78–100%. Нераспознанные модели — пробелы справочника (Chery Arrizo с опечатками, Changan, Jetour, Nissan, Kia Bongo) → фаза 3.

## Проверка живости (2026-12-03)
Живые (посты за последние 90 дней): moshinabozor, mashinabozor, avto_bozor, avto_elon, moshin_bozor_buxoro,
avtobozor_qashqadaryo, avto_bozor_chirchiq, Avtosalon, mashinalar — они в `workers/channels.txt`.
Затихли с весны 2026 и раньше (из сбора убраны): сеть «<Модель>Bozor» (CobaltR4bozor, LacettiGentraBozor, NexiaR3bozor,
SparkR2bozor, DamasLabo_Bozor, MatizBozorUZB, TrackerBozori, MalibuBozorUZ, CaptivaBozorUZ, OnixBozori, EpicaBozori,
OrlandoBozor, EquinoxBozor, TicoBozoriUz), LadaVAZbozor, RusAvtoBozor, InomarkaAvtoBozor, InomarkaBozorMercedesBMW,
AvtoMarketUZBEK, avtobozor, AvariyaMoshinalar, avtosavdo_namangan, sergeli_avtobozor, avtouz_bozor.
Витрина показывает только объявления не старше 90 дней. Новые живые каналы — через поиск Telethon.
