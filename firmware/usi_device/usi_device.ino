/**********************************************************************
 * USI IoT Device — przykładowый скетч для ESP32 с поддержкой MQTT и OTA
 * Аналог прошивки для RemoteXY / Blynk, но на собственном сервере USI.
 *
 * Перед компиляцией:
 *   1. Установите библиотеки (Arduino IDE -> библиотеки):
 *      - PubSubClient (Nick O'Leary)
 *      - ArduinoJson (Benoît Blanchon, v6)
 *   2. Выберите плату: ESP32 Dev Module (или вашу).
 *   3. Схема разделов с OTA (например, "Minimal SPIFFS (1.9MB APP)" или стандартная).
 *   4. Замените константы ниже на свои (Wi-Fi, MQTT, DEVICE_TOKEN).
 **********************************************************************/

#include <Arduino.h>
#include <WiFi.h>
#include <MyIoTDevice.h>

/* ============================ НАСТРОЙКИ ============================ */
static const char* WIFI_SSID     = "YOUR_WIFI_SSID";     // ваша Wi-Fi сеть
static const char* WIFI_PASS     = "YOUR_WIFI_PASSWORD"; // пароль Wi-Fi

static const char* MQTT_HOST     = "mqtt";               // хост брокера Mosquitto (или IP, например "192.168.1.50")
static const uint16_t MQTT_PORT  = 1883;
static const char* MQTT_USER     = "";                   // логин MQTT (если требуется)
static const char* MQTT_PASS     = "";                   // пароль MQTT

// Токен устройства должен совпадать с device_token в карточке устройства на сервере USI
static const char* DEVICE_TOKEN  = "YOUR_DEVICE_TOKEN";

static const char* FIRMWARE_VERSION = "1.0.0";

/* ============================ УСТРОЙСТВО =========================== */
MyIoTDevice device(WIFI_SSID, WIFI_PASS,
                   MQTT_HOST, MQTT_PORT,
                   MQTT_USER, MQTT_PASS,
                   DEVICE_TOKEN, FIRMWARE_VERSION);

/** Колбэк на команды с сервера: {"pin":"V1","value":255} */
void onCommand(const char* pin, int value) {
    Serial.printf("[CMD] pin=%s value=%d\n", pin, value);

    // Пример: управляем встроенным светодиодом по виртуальному пину V1 / LED_BUILTIN
    if (strcmp(pin, "LED_BUILTIN") == 0 || strcmp(pin, "V1") == 0) {
        digitalWrite(LED_BUILTIN, value ? HIGH : LOW);
        device.sendTelemetry("led_state", value ? 1 : 0);
    }

    // Здесь можно добавить обработку любых ваших пинов:
    // if (strcmp(pin, "V2") == 0) { analogWrite(25, value); } // PWM, 0..255
}

/** Колбэк на команду OTA: {"cmd":"ota","url":"...","version":"..."} */
void onOta(const char* url, const char* version) {
    Serial.printf("[OTA] команда получена: url=%s version=%s\n", url, version);
    device.performOTA(url);  // скачать и прошить (безопасно thanks to двойного OTA-раздела)
}

void setup() {
    Serial.begin(115200);
    pinMode(LED_BUILTIN, OUTPUT);
    digitalWrite(LED_BUILTIN, LOW);

    device.onCommand(onCommand);
    device.onOta(onOta);
    device.begin();
}

void loop() {
    device.loop();

    // Пример отправки телеметрии каждые 5 секунд уже реализован внутри device.loop() (пин "uptime").
    // Свои датчики читать здесь и отправлять: device.sendTelemetry("V2", analogRead(34));
}

/**********************************************************************
 * USB-прошивка (прямая через Serial/COM):
 *   Веб-интерфейс не имеет доступа к COM-порту браузера. Два варианта:
 *   a) Web Serial API (Chrome/Edge) — прошить прямо из браузера (требует esptool.js или
 *      аналогичной реализации на стороне клиента).
 *   b) Python-агент usb-flasher/flasher.py — сервер создаёт задачу на прошивку,
 *      агент скачивает .bin и прошивает esptool.py через esptool:
 *          esptool.py --port /dev/ttyUSB0 --baud 115200 write_flash 0x10000 firmware.bin
 *
 * OTA (Wi-Fi):
 *   1. На странице устройства загрузите .bin/.hex на сервер (POST /api/devices/{id}/firmware/upload).
 *   2. Нажмите "OTA обновление" (POST /api/devices/{id}/ota/trigger).
 *   3. Бэкенд публикует в device/<token>/command JSON {"cmd":"ota","url":...}.
 *   4. Устройство вызывает performOTA(url) и обновляет себя через HTTP + Update.h.
 **********************************************************************/
