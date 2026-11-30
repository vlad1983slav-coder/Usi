"""MQTT-сервис бэкенда (paho-mqtt).

Подписки:
  device/+/telemetry  — приём телеметрии от устройств, запись в БД
  device/+/status     — онлайн/офлайн статус (Last Will + online при коннекте)
  device/+/logs       — отладочные логи устройств (в памяти, для терминала)

Публикации:
  device/<token>/command — команды от веб-интерфейса к устройству
"""

import json
import threading
import time
from collections import deque
from datetime import datetime, timezone

import paho.mqtt.client as mqtt

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.device import Device
from app.models.widget import Widget
from app.models.telemetry import Telemetry


class MqttService:
    def __init__(self):
        self.client = mqtt.Client(client_id="usi-backend", protocol=mqtt.MQTTv311)
        if settings.MQTT_USER:
            self.client.username_pw_set(settings.MQTT_USER, settings.MQTT_PASSWORD)
        self.client.on_connect = self._on_connect
        self.client.on_message = self._on_message
        self.client.on_disconnect = self._on_disconnect
        self._connected = False
        self._lock = threading.Lock()
        # token -> последние строки логов (дек limited)
        self._logs: dict[str, deque] = {}

    # ------------------------------------------------------------------ #
    # Жизненный цикл
    # ------------------------------------------------------------------ #
    def start(self):
        # Соединяемся с брокером_best effort — если брокер пока недоступен,
        # фоновый поток будет пытаться подключиться повторно.
        self._connect()
        self.client.loop_start()
        self._stopped = False
        self._retry_thread = threading.Thread(target=self._reconnect_loop, daemon=True)
        self._retry_thread.start()

    def stop(self):
        self._stopped = True
        self.client.loop_stop()
        try:
            self.client.disconnect()
        except Exception:  # pragma: no cover
            pass

    def _connect(self):
        try:
            self.client.connect(settings.MQTT_HOST, settings.MQTT_PORT, keepalive=60)
            print(f"[mqtt] connected to {settings.MQTT_HOST}:{settings.MQTT_PORT}")
        except Exception as exc:  # брокер ещё не поднят — повторим позже
            print(f"[mqtt] connect failed: {exc}; retrying in background")

    def _reconnect_loop(self):
        while not self._stopped:
            if not self._connected:
                try:
                    self.client.connect(settings.MQTT_HOST, settings.MQTT_PORT, keepalive=60)
                except Exception:
                    pass
            time.sleep(5)

    # ------------------------------------------------------------------ #
    # Публикация
    # ------------------------------------------------------------------ #
    def publish(self, topic: str, payload, qos: int = 1, retain: bool = False):
        if isinstance(payload, (dict, list)):
            payload = json.dumps(payload, ensure_ascii=False)
        self.client.publish(topic, payload, qos=qos, retain=retain)

    # ------------------------------------------------------------------ #
    # Колбэки paho-mqtt
    # ------------------------------------------------------------------ #
    def _on_connect(self, client, userdata, flags, rc):
        self._connected = rc == 0
        # Подписываемся на все топики устройств (подстановочный знак +)
        client.subscribe("device/+/telemetry", qos=1)
        client.subscribe("device/+/status", qos=1)
        client.subscribe("device/+/logs", qos=1)
        print(f"[mqtt] connected rc={rc}, subscribed to device/+/telemetry|status|logs")

    def _on_disconnect(self, client, userdata, rc):
        self._connected = False
        print(f"[mqtt] disconnected rc={rc}")

    def _on_message(self, client, userdata, msg: mqtt.MQTTMessage):
        try:
            topic = msg.topic
            payload = msg.payload.decode("utf-8", errors="replace")
            parts = topic.split("/")
            # Ожидаемая структура: device/<token>/<kind>
            if len(parts) != 3 or parts[0] != "device":
                return
            token = parts[1]
            kind = parts[2]

            db = SessionLocal()
            try:
                device = db.query(Device).filter(Device.device_token == token).first()
                if not device:
                    return  # неизвестный токен — игнорируем

                now = datetime.now(timezone.utc)
                device.last_seen = now

                if kind == "telemetry":
                    device.online = True
                    try:
                        data = json.loads(payload)
                    except json.JSONDecodeError:
                        data = {"pin": "raw", "value": payload}

                    pin = data.get("pin")
                    value = data.get("value")

                    # Подсоединим телеметрию к виджету по совпадению pin
                    widget_id = None
                    for widget in device.widgets:
                        if isinstance(widget.config, dict) and str(widget.config.get("pin")) == str(pin):
                            widget_id = str(widget.id)
                            break

                    db.add(
                        Telemetry(
                            device_id=str(device.id),
                            widget_id=widget_id,
                            value=str(value),
                        )
                    )

                elif kind == "status":
                    device.online = str(payload).strip().lower() == "online"

                elif kind == "logs":
                    with self._lock:
                        dq = self._logs.setdefault(token, deque(maxlen=500))
                        dq.appendleft(f"{now.isoformat()} {payload}")

                db.commit()
            finally:
                db.close()

        except Exception as exc:  # pragma: no cover — не даём одному сообщению убить поток MQTT
            print(f"[mqtt] error processing message: {exc}")

    # ------------------------------------------------------------------ #
    # Публичный API для роутеров
    # ------------------------------------------------------------------ #
    def get_logs(self, token: str):
        with self._lock:
            return list(self._logs.get(token, deque()))


# Единый экземпляр сервиса (инициализируется при импорте, стартует в lifespan)
mqtt_service = MqttService()
