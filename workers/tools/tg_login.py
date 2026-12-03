"""Вход в Telegram для dot.avto. Запускать у себя на компьютере, не на сервере и не в чате.

    pip install telethon
    python tg_login.py

Спросит api_id и api_hash (my.telegram.org -> API development tools), номер и код из Telegram.
Напечатает строку сессии: её — в секрет GitHub TG_SESSION, api_id и api_hash — в TG_API_ID и TG_API_HASH.
Строка сессии = полный доступ к аккаунту: никому не пересылать, в чат не вставлять.
Отозвать: Telegram -> Настройки -> Устройства -> завершить сеанс «dot.avto».
"""
from telethon.sessions import StringSession
from telethon.sync import TelegramClient

api_id = int(input("api_id: ").strip())
api_hash = input("api_hash: ").strip()
with TelegramClient(StringSession(), api_id, api_hash, device_model="dot.avto", app_version="1.0") as client:
    me = client.get_me()
    print(f"\nВошли как {me.first_name}. Строка сессии для секрета TG_SESSION:\n")
    print(client.session.save())
