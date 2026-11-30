# USI IoT Platform

Самодостаточная платформа управления устройствами (аналог RemoteXY / Blynk) на собственном сервере.
Весь код, данные и прошивки хранятся у вас — никаких сторонних облаков.

```
                                 HTTPS / WSS
   +---------------+                    +------------------+
   |   Браузер     |<------------------>|   Nginx          |
   |  (React+TS)   |    /api            |  + Backend       |
   +---------------+                    |  (FastAPI)       |
                                        +--------+---------+
                                                 | JWT, REST, MQTT-клиент
                                                 v
   +---------------+       MQTT (1883/9001)   +--------+---------+     +--------+
   | ESP32/ESP8266 |<========================>|  Mosquitto      |     | Postgres |
   | (MyIoTDevice) |      device/<token>/... |  (Last Will)    |     +--------+
   +---------------+                          +--------+---------+
                                                 |
                                                 v
                                          +----+----+
                                          | Redis   |
                                          +---------+
```

## Возможности

- **Собственный сервер**: пользователи, устройства, конфигурации виджетов, токены, история телеметрии — в PostgreSQL на вашем сервере.
- **Два способа прошивки**:
  - **Wi-Fi (OTA)** — загрузка `.bin`/`.hex` на сервер, команда через MQTT, устройство качает и прошивает себя через `Update.h` (ESP32, двойной OTA-раздел — защита от кирпича).
  - **USB (Serial/COM)** — Python-агент `usb-flasher/flasher.py` с `esptool.py` (прямая прошивка через COM-порт); альтернатива — Web Serial API из браузера.
- **Визуальный редактор дашборда**: drag-and-drop виджетов (кнопка, слайдер, график, индикатор), привязка к пинам (V1…), генерация и сохранение конфигурации.
- **Связь устройств**: MQTT (Eclipse Mosquitto), топики `device/<token>/command` (в=device), `device/<token>/telemetry` (из=device), Last Will для статуса онлайн/оффлайн.
- **REST API (JWT)**: логин, устройства, виджеты, загрузка/скачивание прошивки, триггер OTA, терминал логов.

## ERD (схема базы данных)

```
users                      devices
-------                    -------
id (PK)                    id (PK)
email (unique)             owner_id (FK -> users.id)
password_hash              name
created_at                 device_token (unique)
                           last_seen
                           firmware_version
                           firmware_file  (путь к .bin на сервере)
                           online
                           created_at
                              | 1..*
                              v
                           widgets                 telemetry
                           ------                  ----------
                           id (PK)                 id (PK)
                           device_id (FK)          device_id (FK)
                           type (button|slider|..) widget_id (FK -> widgets.id, NULL)
                           config (JSON)           value
                           position_x/y            timestamp
                           width/height
                           z_index
                           created_at/updated_at
```

## Стек

| Слой | Инструмент |
|------|------------|
| Backend | Python 3.11, FastAPI, SQLAlchemy 2.0, Alembic, PyJWT, passlib(bcrypt), paho-mqtt |
| БД | PostgreSQL 15 |
| Кэш/состояния | Redis 7 |
| MQTT broker | Eclipse Mosquitto 2.0 (TCP 1883 + WebSocket 9001) |
| Фронтенд | React 18 + TypeScript, Vite, Tailwind CSS, @dnd-kit, Recharts, react-router-dom, Axios |
| Прошивка | Arduino-ESP32, PubSubClient, ArduinoJson, HTTPClient + Update.h |
| USB-флашер | Python, esptool.py, pyserial, requests |

## Структура репозитория

```
usi/
├── docker-compose.yml              # все сервисы (db, redis, mqtt, backend, frontend, usb-flasher)
├── .env.example                    # шаблон переменных окружения
├── mqtt/mosquitto.conf             # конфиг Mosquitto
├── backend/                        # FastAPI API
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── alembic.ini / alembic/      # миграции БД
│   └── app/
│       ├── main.py                 # точка входа, CORS, жизненный цикл MQTT
│       ├── core/                   # config, security (JWT), database
│       ├── models/                 # User, Device, Widget, Telemetry
│       ├── schemas/                # Pydantic схемы
│       ├── api/                    # auth, devices, widgets, firmware, ota, usb
│       └── services/mqtt_service.py# MQTT-клиент бэкенда
├── frontend/                       # React + TS, раздаётся через Nginx
│   ├── Dockerfile / nginx.conf
│   ├── package.json / vite.config.ts
│   └── src/
│       ├── components/             # Canvas, WidgetPalette, виджеты, PropertiesPanel
│       ├── pages/                  # Login, Register, Devices, Dashboard, Terminal
│       ├── context/AuthContext.tsx # JWT-сессия
│       └── services/api.ts         # API-клиент
├── firmware/usi_device/            # скетч для ESP32 (MyIoTDevice.h/.cpp, .ino)
└── usb-flasher/                    # агент прошивки через COM-порт (esptool.py)
```

## Быстрый старт

```bash
# 1. Клонируйте и настройте окружение
cp .env.example .env
# отредактируйте .env (SECRET_KEY, BACKEND_URL и т.п.)

# 2. Поднимите стек
docker compose up -d --build

# 3. Откройте http://localhost:5173 — registreрйтесь, добавьте устройство.
```

Сервисы по портам (по умолчанию):
- Фронтенд: `http://localhost:5173`
- API: `http://localhost:8000` (Swagger-стиль эндпоинты под `/api`)
- MQTT: `1883`, WebSocket MQTT: `9001`
- PostgreSQL: `5432`, Redis: `6379`

## 🖥️ Установка на VPS сервер (пошаговая инструкция для начинающих)

Этот раздел поможет развернуть USI IoT Platform на своем виртуальном сервере (VPS), даже если вы никогда этого не делали. Все команды ниже нужно выполнять на сервере через терминал (SSH).

### Что вам понадобится

| Требование | Рекомендация |
|------------|--------------|
| Операционная система | Ubuntu 22.04 LTS или 24.04 LTS |
| Память (RAM) | минимум 2 ГБ (желательно 4 ГБ) |
| Диск | минимум 20 ГБ SSD |
| Процессор | 1–2 ядра |
| Доступ | SSH (пользователь `root` или с правами `sudo`) |
| Домен (опционально) | например, `iot.vashdomen.ru` — или просто используйте IP-адрес сервера |

> **sudo** — это команда, которая позволяет выполнять действия от имени администратора. Если вы вошли под пользователем, не являющимся root, ставьте `sudo` перед командами.

### Шаг 1. Подготовка сервера

Подключитесь к серверу по SSH:

```bash
ssh root@ВАШ_IP_СЕРВЕРА
```

Обновите список пакетов и установленное ПО:

```bash
apt update && apt upgrade -y
```

Установите полезные утилиты:

```bash
apt install -y curl wget git vim nano unzip ufw
```

Настройте базовый брандмауэр (откройте только нужные порты):

```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp        # SSH
ufw allow 80/tcp        # HTTP (для Certbot и фронтенда)
ufw allow 443/tcp       # HTTPS
ufw allow 1883/tcp      # MQTT (для устройств ESP32/ESP8266)
ufw allow 9001/tcp      # MQTT over WebSocket (опционально, для браузера)
ufw enable
```

### Шаг 2. Установка Docker и Docker Compose

Docker позволяет запускать backend, базу данных, MQTT-брокер и фронтенд в изолированных контейнерах, не конфликтуя с остальным ПО на сервере.

```bash
# 1. Добавьте официальный ключ и репозиторий Docker
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  tee /etc/apt/sources.list.d/docker.list > /dev/null

# 2. Установите Docker Engine и Compose plugin
apt update
apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# 3. Проверьте, что всё установилось
docker --version
docker compose version
```

### Шаг 3. Клонирование репозитория

```bash
cd /root
git clone https://github.com/vlad1983slav-coder/Usi.git
cd Usi
```

### Шаг 4. Настройка переменных окружения (.env)

Скопируйте пример файла настроек и отредактируйте его:

```bash
cp .env.example .env
nano .env
```

В редакторе `nano` отредактируйте следующие строки (оставьте остальные по умолчанию, если не уверены):

```ini
# Публичный адрес вашего сервера (домен или IP)
BACKEND_URL=http://ВАШ_ДОМЕН_ИЛИ_IP
VITE_API_BASE_URL=http://ВАШ_ДОМЕН_ИЛИ_IP/api

# Секрет JWT — ОБЯЗАТЕЛЬНО смените на случайную строку!
# Сгенерировать можно командой: openssl rand -hex 32
SECRET_KEY=ваш_длинный_секретный_ключ_из_32_байт

# Пароли базы данных (можете оставить дефолтные или придумать свои)
POSTGRES_PASSWORD=ваш_пароль_к_базе_данных

# Учётные данные MQTT (оставьте пустыми для простоты, или придумайте логин/пароль)
MQTT_USER=
MQTT_PASSWORD=

# Порты, которые будет занимать сервис на VPS
BACKEND_PORT=8000
FRONTEND_PORT=80        # фронтенд будет на стандартном HTTP-порту
```

Сохраните файл: `Ctrl+O`, затем `Enter`; выйдите: `Ctrl+X`.

> **Важно:** `SECRET_KEY` нужен для подписи токенов входа. Если оставить значение по умолчанию, вашу платформу смогут взломать. Сгенерируйте ключ командой `openssl rand -hex 32` прямо на сервере и вставьте его в `.env`.

### Шаг 5. Домен и HTTPS (Nginx + Let's Encrypt)

Чтобы токены и прошивки не передавались открыто, настройте HTTPS через бесплатный сертификат Let's Encrypt.

Если у вас **нет домена** — пропустите этот шаг, платформа будет работать по HTTP на IP-адресе сервера (не для продакшена!).

Если у вас **есть домен**:

1. У Create A-запись у своего регистратора доменов, указав IP-адрес вашего VPS. Запись должна выглядеть так:
   ```
   Тип: A
   Имя: @  (или iot)
   Значение: ВАШ_IP_СЕРВЕРА
   TTL: 3600
   ```
   Подождите 5–30 минут, пока запись размножится по DNS.

2. Установите Nginx и Certbot:

   ```bash
   apt install -y nginx certbot python3-certbot-nginx
   ```

3. Получите сертификат:

   ```bash
   certbot --nginx -d iot.vashdomen.ru
   ```
   Следуйте инструкциям мастера (введите email, согласитесь с условиями, выберите редирект с HTTP на HTTPS — опция 2).

4. Certbot сам добавит нужные правила в Nginx. Вам останется только убедиться, что в `.env` указан правильный `BACKEND_URL` с `https://`.

### Шаг 6. Запуск платформы

```bash
cd /root/Usi
docker compose up -d --build
```

Первый запуск может занять несколько минут (будут скачаны образы и собраны фронтенд/бэкенд). Проверьте, что контейнеры работают:

```bash
docker compose ps
```

Должно быть что-то вроде:

```
NAME                  STATUS
usi-db-1              Up (healthy)
usi-redis-1           Up (healthy)
usi-mqtt-1            Up (healthy)
usi-backend-1         Up (healthy)
usi-frontend-1        Up (healthy)
```

Откройте в браузере:

- **HTTP:** `http://ВАШ_IP_ИЛИ_ДОМЕН`
- **HTTPS:** `https://ВАШ_ДОМЕН` (если настраивали Certbot)

Зарегистрируйтесь, создайте устройство и приступайте к настройке дашборда.

### Шаг 7. Первые действия в веб-интерфейсе

1. Откройте фронтенд в браузере и создайте аккаунт (Регистрация).
2. На странице **«Устройства»** нажмите «Добавить устройство» — появится запись со статусом «Оффлайн» и сгенерированным `device_token`.
3. Скопируйте `device_token` — он понадобится в прошивке устройства.
4. Настройте дашборд: перетащите виджеты (кнопку, слайдер, график, индикатор) с панели слева на холст, укажите виртуальные пины (V1, V2 и т.д.) и сохраните конфигурацию.
5. Чтобы обновить прошивку по воздуху: загрузите `.bin` файл на странице устройства и нажмите «OTA обновление». Устройство получит команду по MQTT и прошивается само.

### Шаг 8. Подключение устройства (ESP32)

1. Откройте пример скетча: `firmware/usi_device/usi_device.ino` в Arduino IDE.
2. Установите библиотеки (Скетч → Подключить библиотеку → Управление библиотеками):
   - `PubSubClient` (Nick O'Leary)
   - `ArduinoJson` (Benoît Blanchon, v6)
3. Выберите плату: **ESP32 Dev Module** (или вашу модель).
4. В разделе «Инструменты» выберите схему разделов с OTA (например, **Minimal SPIFFS** или стандартную с大きным APP-разделом).
5. В начале скетча замените заглушки на свои данные:

   ```cpp
   static const char* WIFI_SSID     = "ВашWiFi";
   static const char* WIFI_PASS     = "ПарольWiFi";
   static const char* MQTT_HOST     = "ВАШ_IP_ИЛИ_ДОМЕН"; // адрес сервера USI
   static const uint16_t MQTT_PORT  = 1883;
   static const char* DEVICE_TOKEN  = "Вставьте_device_token_из_карточки_устройства";
   ```

6. Нажмите «Загрузить» в Arduino IDE. После перезагрузки устройство появится в веб-интерфейсе со статусом «Онлайн».

### Шаг 9. USB-прошивка (опционально, без OTA)

Если устройство подключено к вашему компьютеру по USB (COM-порт), а не к серверу напрямую:

1. На сервере загрузите `.bin` прошивку на странице устройства.
2. Нажмите кнопку «Запустить USB-флешинг» — на сервере появится задача в очереди.
3. Запустите Python-агент `usb-flasher/flasher.py` на компьютере, к которому подключено устройство:

   ```bash
   cd usb-flasher
   python -m venv .venv
   . .venv/bin/activate
   pip install -r requirements.txt
   USB_FLASHER_PORT=COM3 USB_FLASHER_BAUD=115200 python flasher.py
   ```
   Агент сам возьмет задачу с сервера, скачает прошивку и прошьет устройство через `esptool.py`.

   > Альтернатива без агента: Web Serial API прямо из браузера Chrome/Edge.

### Обслуживание и резервное копирование

| Задача | Команда |
|--------|---------|
| Посмотреть логи всех сервисов | `docker compose logs -f` |
| Логи только бэкенда | `docker compose logs -f backend` |
| Перезапустить после изменения `.env` | `docker compose up -d --build` |
| Остановить платформу | `docker compose down` |
| Обновить платформу из репозитория | `git pull && docker compose up -d --build` |

**Резервное копирование базы данных** (рекомендуется настроить через cron):

```bash
# Создать дамп базы
docker compose exec db pg_dump -U usi usi > usi_backup_$(date +%F).sql
```

Бэкенд хранит загруженные прошивки в卷UME `usi_firmware` — если переезжаете на новый сервер, скопируйте содержимое этой папки или настройте резервное копирование.

### Частые проблемы и решения

| Проблема | Решение |
|----------|---------|
| Не открывается сайт по IP | Проверьте, что `ufw` открыл порты 80/443 и что контейнер `usi-frontend-1` в статусе `Up`. |
| Устройство не подключается к MQTT | Убедитесь, что в скетче указан правильный `MQTT_HOST` (IP сервера, не `localhost`), порт `1883` открыт в `ufw`, и `device_token` совпадает с карточкой устройства. |
| OTA не работает / устройство кирпичится | Убедитесь, что в Arduino IDE выбрана схема разделов с OTA. Новая прошивка пишется во второй раздел, старый остаётся нетронутым — при обрыве загрузится старая версия. |
| Ошибка при загрузке .bin | Проверьте, что файл `.bin`/`.hex`, а не прочий формат, и что `BACKEND_URL` в `.env` соответствует реальному адресу сервера. |

## Безопасность (продакшен)

1. Измените `SECRET_KEY` и пароли в `.env`.
2. Включите TLS (Nginx + Let's Encrypt) — все токены и прошивки передаются открыто без HTTPS.
3. В Mosquitto (`mqtt/mosquitto.conf`) включите `allow_anonymous false` и `password_file`.
4. URL скачивания прошивки защищён только `device_token` — для высоких нагрузок замените на signé URL с ограниченным временем жизни.

## Лицензия

MIT — свободно используйте и модифицируйте.

| Переменная | Значение по умолчанию | Описание |
|------------|----------------------|----------|
| `POSTGRES_DB/USER/PASSWORD` | `usi` / `usi` / `usi_password` | БД |
| `MQTT_PORT`, `MQTT_WS_PORT` | `1883`, `9001` | Mosquitto |
| `MQTT_USER`, `MQTT_PASSWORD` | пусто | Учётные данные MQ broker (в продакшене включите `allow_anonymous false`) |
| `SECRET_KEY` | `change-me-in-production` | Секрет JWT (обязательно изменить!) |
| `BACKEND_URL` | `http://localhost:8000` | Публичный URL для ссылок на прошивку (OTA) |
| `CORS_ORIGINS` | `http://localhost:5173,...` | Разрешённые origines фронтенда |
| `VITE_API_BASE_URL` | `http://localhost:8000/api` | Базовый URL API для браузера |
| `USB_FLASHER_PORT/BAUD` | `/dev/ttyUSB0`, `115200` | COM-порт для USB-агента |

## REST API

Все эндпоинты под `/api`. Аутентификация: `Authorization: Bearer <JWT>`.

| Метод | Путь | Описание |
|-------|------|----------|
| `POST` | `/api/auth/register` | Регистрация пользователя |
| `POST` | `/api/auth/login` | JWT-токен |
| `GET` | `/api/auth/me` | Текущий пользователь |
| `GET` | `/api/devices` | Список устройств пользователя (с `online` из MQTT Last Will) |
| `POST` | `/api/devices` | Создать устройство (генерируется `device_token`) |
| `GET` | `/api/devices/{id}` | Устройство + конфигурация виджетов |
| `POST` | `/api/devices/{id}/command` | Команда в MQTT `device/<token>/command` |
| `GET/POST` | `/api/devices/{id}/widgets` | Получить/сохранить конфигурацию дашборда |
| `GET` | `/api/devices/{id}/telemetry` | История телеметрии |
| `GET` | `/api/devices/{id}/logs` | Отладочные логи устройства |
| `POST` | `/api/devices/{id}/firmware/upload` | Загрузить `.bin`/`.hex` на сервер → возвращает URL прошивки |
| `GET` | `/api/firmware/{token}/firmware.bin` | Скачивание прошивки устройством (auth по device_token) |
| `POST` | `/api/devices/{id}/ota/trigger` | ОТА: опубликовать `{"cmd":"ota","url":...}` в command-топик |
| `POST` | `/api/devices/{id}/firmware/usb/flash` | Задача USB-прошивки (для агента esptool) |
| `GET` | `/api/usb-flash/pending` | Агент забирает задачи |
| `POST` | `/api/usb-flash/{job_id}/result` | Агент отчитывается о результате |

### Пример OTA-команды, которую получает устройство (MQTT)

Топик: `device/<token>/command`, QoS 1:

```json
{
  "cmd": "ota",
  "url": "http://backend:8000/api/firmware/<token>/firmware.bin",
  "version": "2.0.0"
}
```

Пример обычной команды (кнопка/слайдер из веб-интерфейса):

```json
{"pin": "V1", "value": 255}
```

## Логика OTA (Wi-Fi)

1. Пользователь загружает `.bin` на страницу устройства — файл сохраняется в `static/firmware/<device_id>/firmware.bin`.
2. `POST /api/devices/{id}/ota/trigger` публикует в MQTT команду с URL прошивки.
3. ESP32 получает команду, вызывает `MyIoTDevice::performOTA(url)`:
   - `HTTPClient.GET()` загружает бинарник потоком.
   - `Update.begin(size)` подготавливает неактивный OTA-раздел.
   - `Update.writeStream` пишет прошивку прямо из HTTP-потока.
   - `Update.end(true)` + `ESP.restart()`.
4. Благодаря двум OTA-разделам (ota_0/ota_1) при обрыве связи/питания запись отменяется (`Update.abort()`) и загружается старая рабочая прошивка — устройство не кирпичится.

## USB-прошивка

Браузер не может открыть COM-порт напрямую, поэтому:

- **Python-агент** (`usb-flasher/flasher.py`): опрашивает `/api/usb-flash/pending`, скачивает `.bin`, выполняет
  `esptool.py --port <PORT> --baud <BAUD> write_flash 0x10000 firmware.bin` и отчитывается через `/api/usb-flash/{id}/result`.
  Запускается на ПК с подключённым устройством (в docker-compose сервис `usb-flasher` с пробросом `/dev/ttyUSB0`).
- **Web Serial API** (Chrome/Edge): прошивка прямо из браузера — вариант для самостоятельной реализации на стороне клиента (см. `frontend` комментарии).

## Прошивка устройства (ESP32)

Класс `MyIoTDevice` (`firmware/usi_device/MyIoTDevice.{h,cpp}`):

- `begin()` — Wi-Fi + MQTT + Last Will (`device/<token>/status` = "offline") + публикация "online".
- `loop()` — реконнект, `mqtt.loop()`, периодическая телеметрия.
- `sendTelemetry(pin, value)` — JSON в `device/<token>/telemetry`.
- `onCommand(cb)` / `onOta(cb)` — колбэки на команды `{"pin","value"}` и `{"cmd","ota","url"}`.
- `performOTA(url)` — OTA через HTTP + `Update.h` (см. выше).

Пример скетча: `firmware/usi_device/usi_device.ino` (замените `YOUR_*` на свои значения).

## Frontend

- **Визуальный редактор** (`Canvas`): перетаскивайте виджеты с панели на холст, меняйте位置, настраивайте pin/label/min/max/color в панели свойств.
- **Виджеты**: кнопка (импульс 1→0), слайдер (0..max), график (история telemetry через Recharts), индикатор LED (состояние по последней телеметрии).
- **Страница устройств**: онлайн-статус, загрузка прошивки, кнопка OTA, задача USB-флеширования.
- **Терминал**: логи устройства из MQTT, ручная отправка команд JSON.

## Разработка без Docker

Backend (требуется Python 3.11 + пакеты из `backend/requirements.txt`):

```bash
cd backend
pip install -r requirements.txt
alembic upgrade head          # или укажите DATABASE_URL=sqlite:///./usi.db в .env
uvicorn app.main:app --reload
```

Frontend:

```bash
cd frontend
npm install
npm run dev   # http://localhost:5173, прокси /api -> localhost:8000
```

Без Docker по умолчанию используется SQLite (`usi.db` в корне backend).

## Безопасность (продакшен)

1. Измените `SECRET_KEY` и пароли в `.env`.
2. Включите TLS (Nginx + Let's Encrypt) — все токены и прошивки передаются открыто без HTTPS.
3. В Mosquitto включите `allow_anonymous false` и `password_file`.
4. URL скачивания прошивки защищён только `device_token` — для высоких нагрузок замените на signé URL с ограниченным временем жизни.

## Лицензия

MIT — свободно используйте и модифицируйте.
