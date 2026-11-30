#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <HTTPClient.h>
#include <Update.h>
#include <ArduinoJson.h>

#include <functional>

/**
 * MyIoTDevice — инкапсуляция подключения устройства (ESP32 / ESP8266) к Wi-Fi и MQTT,
 * приёма команд, отправки телеметрии и OTA-обновления по воздуху.
 *
 * Топики MQTT (все под префиксом device/<device_token>):
 *   device/<token>/command   (подписка)  — команды от сервера:
 *                                          {"pin":"V1","value":255}
 *                                          или {"cmd":"ota","url":"...","version":"..."}
 *   device/<token>/telemetry   (публикация) — телеметрия: {"pin":"V1","value":255,"ts":12345}
 *   device/<token>/status      (публикация, retain) — "online"/"offline" (Last Will сервера показывает офлайн)
 *   device/<token>/logs        (публикация) — отладочные строки для веб-терминала
 */
class MyIoTDevice {
public:
    /**
     * @param ssid,password      учётные данные Wi-Fi
     * @param mqttHost,mqttPort  адрес брокера Mosquitto
     * @param mqttUser,mqttPass  логин/пароль MQTT (может быть пустым)
     * @param deviceToken        уникальный токен устройства (из веб-интерфейса USI)
     * @param firmwareVersion    версия текущей прошивки (например, "1.0.0")
     */
    MyIoTDevice(const char* ssid, const char* password,
                const char* mqttHost, uint16_t mqttPort,
                const char* mqttUser, const char* mqttPass,
                const char* deviceToken, const char* firmwareVersion);

    /**
     * Инициализация: подключение к Wi-Fi, настройка MQTT (Last Will, подписка на команды),
     * публикация "online" с флагом retain.
     */
    void begin();

    /**
     * Вызывать из loop(). Обеспечивает реконнект Wi-Fi/MQTT и обрабатывает входящие
     * сообщения брокера.
     */
    void loop();

    bool isConnected() const { return _mqtt.connected(); }

    /** Отправить числовое значение телеметрии на виртуальный пин. */
    void sendTelemetry(const char* pin, int value);
    /** Отправить строковое значение телеметрии на виртуальный пин. */
    void sendTelemetry(const char* pin, const char* value);
    /** Отправить готовую JSON-строку как телеметрию. */
    void sendTelemetryJson(const char* json);

    /**
     * Установить колбэк на входящую команду.
     * Пример команды: {"pin":"V1","value":255} — вызвать колбэк с pin="V1", value=255.
     */
    void onCommand(std::function<void(const char* pin, int value)> callback);

    /**
     * Установить колбэк на OTA-команду.
     * Пример: {"cmd":"ota","url":"http://server/api/firmware/.../firmware.bin","version":"2.0.0"}
     */
    void onOta(std::function<void(const char* url, const char* version)> callback);

    /**
     * Выполнить OTA-обновление по URL.
     * Использует HTTPClient + Update.h (ESP32). Двойной раздел OTA (ota_0/ota_1)
     * означает, что при неудачной записи/потере питания загрузится старый рабочий раздел —
     * устройство не "окирпичится".
     */
    void performOTA(const char* url);

    /** Лог в Serial и (если подключено) в MQTT device/<token>/logs. */
    void log(const char* message);

private:
    String _ssid;
    String _password;
    String _mqttHost;
    uint16_t _mqttPort;
    String _mqttUser;
    String _mqttPass;
    String _deviceToken;
    String _firmwareVersion;

    WiFiClient _wifiClient;
    PubSubClient _mqtt;

    std::function<void(const char*, int)> _onCommand;
    std::function<void(const char*, const char*)> _onOta;

    unsigned long _lastReconnectAttempt = 0;
    unsigned long _lastTelemetry = 0;

    static MyIoTDevice* _instance;  // PubSubClient колбэк — статичная функция

    void connectWiFi();
    void connectMqtt();
    static void mqttCallbackTrampoline(char* topic, byte* payload, unsigned int length);
    void onMqttMessage(const String& topic, const String& payload);
    void handleCommandPayload(const String& payload);

    String topicCommand() const  { return String("device/") + _deviceToken + "/command"; }
    String topicTelemetry() const{ return String("device/") + _deviceToken + "/telemetry"; }
    String topicStatus() const   { return String("device/") + _deviceToken + "/status"; }
    String topicLogs() const     { return String("device/") + _deviceToken + "/logs"; }
};
