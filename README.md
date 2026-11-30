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

### Переменные окружения (.env)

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
