# Развёртывание «МоиРасходы» для работы в РФ без VPN и без сторонних бейджей

Проект полностью готов к запуску на любом российском облачном хостинге (Timeweb Cloud, Amvera) или собственном VPS через Docker. При первом подключении к пустой базе PostgreSQL таблицы, 5 стартовых карт, категории и правила создаются **автоматически**.

---

## Вариант 1 — Timeweb Cloud Apps (через GitHub, без VPN)

1. Загрузите проект в приватный репозиторий на GitHub:
   ```bash
   git remote add origin https://github.com/<ваш-логин>/moiraskhody-pwa.git
   git push -u origin main
   ```
2. В панели **Timeweb Cloud** создайте базу **Managed PostgreSQL** (или используйте готовую) и скопируйте строку подключения `DATABASE_URL`.
3. Нажмите **Apps → Создать App** → подключите ваш репозиторий GitHub → тип **Docker** (`Dockerfile` уже в корне).
4. В разделе **Переменные окружения** добавьте:
   - `DATABASE_URL` = строка подключения к PostgreSQL
   - `DATABASE_SSL` = `true` (если облачная БД требует SSL)
   - `SESSION_SECRET` = любая случайная строка от 32 символов
   - `INGEST_API_TOKEN` = ваш секретный токен для вебхука `/api/ingest`
5. Получите бесплатный `*.twc1.net` HTTPS-адрес (или привяжите свой домен) и установите PWA на iPhone / Android / ПК.

---

## Вариант 2 — Amvera Cloud (1 команда `git push`, без VPN)

1. Создайте проект в **Amvera**, файл `amvera.yml` уже настроен.
2. Добавьте сервис **PostgreSQL** в этом же проекте и скопируйте `DATABASE_URL`.
3. В переменных окружения приложения задайте `DATABASE_URL`, `SESSION_SECRET`, `INGEST_API_TOKEN`.
4. Сделайте `git push amvera main` — приложение соберётся из `Dockerfile` и сразу станет доступно по HTTPS.

---

## Вариант 3 — Свой VPS (Docker Compose за 1 команду)

```bash
docker compose up -d --build
```
Приложение запустится на порту `3000` вместе с PostgreSQL 16 (`pgdata` volume). Для HTTPS достаточно поставить перед ним Caddy или Nginx с Let's Encrypt.
