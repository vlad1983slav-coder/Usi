#include "MyIoTDevice.h"

MyIoTDevice* MyIoTDevice::_instance = nullptr;

MyIoTDevice::MyIoTDevice(const char* ssid, const char* password,
                         const char* mqttHost, uint16_t mqttPort,
                         const char* mqttUser, const char* mqttPass,
                         const char* deviceToken, const char* firmwareVersion)
    : _ssid(ssid), _password(password), _mqttHost(mqttHost), _mqttPort(mqttPort),
      _mqttUser(mqttUser), _mqttPass(mqttPass), _deviceToken(deviceToken),
      _firmwareVersion(firmwareVersion), _mqtt(_wifiClient) {
    _instance = this;
    // Большой буфер, чтобы вMQTT помещались JSON-команды и ответы OTA
    _mqtt.setBufferSize(1024);
}

void MyIoTDevice::begin() {
    log("=== USI Device start ===");
    connectWiFi();
    connectMqtt();
}

void MyIoTDevice::loop() {
    // Поддерживаем Wi-Fi
    if (WiFi.status() != WL_CONNECTED) {
        connectWiFi();
    }
    // Поддерживаем MQTT
    if (!_mqtt.connected()) {
        unsigned long now = millis();
        if (now - _lastReconnectAttempt > 5000) {
            _lastReconnectAttempt = now;
            connectMqtt();
        }
    } else {
        _mqtt.loop();
    }

    // Периодическая демонстрационная телеметрия (uptime в секундах на пин "uptime")
    unsigned long now = millis();
    if (now - _lastTelemetry > 5000 && _mqtt.connected()) {
        _lastTelemetry = now;
        sendTelemetry("uptime", (int)(now / 1000));
    }
}

void MyIoTDevice::connectWiFi() {
    WiFi.mode(WIFI_STA);
    WiFi.begin(_ssid.c_str(), _password.c_str());
    log("Wi-Fi: подключение...");
    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) {
        delay(500);
        Serial.print(".");
    }
    if (WiFi.status() == WL_CONNECTED) {
        Serial.println();
        Serial.printf("Wi-Fi: подключён, IP %s\n", WiFi.localIP().toString().c_str());
    } else {
        Serial.println();
        log("Wi-Fi: не удалось подключиться, повтор через цикл loop()");
    }
}

void MyIoTDevice::connectMqtt() {
    _mqtt.setServer(_mqttHost.c_str(), _mqttPort);
    // Last Will: если устройство отключится некорректно, брокер сам publish "offline" с retain.
    // Веб-интерфейс подписан на device/+/status и отображает Оффлайн.
    String clientId = "esp32-" + _deviceToken;
    bool ok;
    if (_mqttUser.length() > 0) {
        ok = _mqtt.connect(clientId.c_str(), _mqttUser.c_str(), _mqttPass.c_str(),
                           topicStatus().c_str(), 1, true, "offline");
    } else {
        ok = _mqtt.connect(clientId.c_str(),
                           topicStatus().c_str(), 1, true, "offline");
    }
    if (ok) {
        _mqtt.setCallback(mqttCallbackTrampoline);
        _mqtt.subscribe(topicCommand().c_str(), 1);
        // Сообщаем, что мы в сети (retain — novo подключившиеся подписчики получат последнее значение)
        _mqtt.publish(topicStatus().c_str(), "online", true);
        log("MQTT: подключён, подписка на команды оформлена");
    } else {
        log("MQTT: ошибка подключения");
    }
}

void MyIoTDevice::mqttCallbackTrampoline(char* topic, byte* payload, unsigned int length) {
    if (_instance) {
        _instance->onMqttMessage(String(topic), String((char*)payload, length));
    }
}

void MyIoTDevice::onMqttMessage(const String& topic, const String& payload) {
    log(("MQTT <- " + topic + ": " + payload).c_str());
    // Ожидаемая структура: device/<token>/command
    if (topic.endsWith("/command")) {
        handleCommandPayload(payload);
    }
}

void MyIoTDevice::handleCommandPayload(const String& payload) {
    StaticJsonDocument<256> doc;
    DeserializationError error = deserializeJson(doc, payload);
    if (error) {
        log("Команда: невалидный JSON");
        return;
    }

    // OTA-команда: сервер просит обновить прошивку по HTTP
    if (doc.containsKey("cmd") && String(doc["cmd"]) == "ota") {
        const char* url = doc["url"] | "";
        const char* version = doc["version"] | _firmwareVersion.c_str();
        log("Команда: OTA обновление");
        if (_onOta) {
            _onOta(url, version);
        } else {
            performOTA(url);
        }
        return;
    }

    // Обычная команда на пин: {"pin":"V1","value":255}
    if (doc.containsKey("pin") && doc.containsKey("value")) {
        const char* pin = doc["pin"] | "";
        int value = doc["value"] | 0;
        log(("Команда: pin=" + String(pin) + " value=" + String(value)).c_str());

        // Встроенный светодиод отвечает на пин LED_BUILTIN / V1 (демо)
        if (strcmp(pin, "LED_BUILTIN") == 0 || strcmp(pin, "V1") == 0) {
            digitalWrite(LED_BUILTIN, value ? HIGH : LOW);
        }

        if (_onCommand) {
            _onCommand(pin, value);
        }
    }
}

void MyIoTDevice::sendTelemetry(const char* pin, int value) {
    StaticJsonDocument<128> doc;
    doc["pin"] = pin;
    doc["value"] = value;
    doc["ts"] = millis();
    String out;
    serializeJson(doc, out);
    sendTelemetryJson(out.c_str());
}

void MyIoTDevice::sendTelemetry(const char* pin, const char* value) {
    StaticJsonDocument<128> doc;
    doc["pin"] = pin;
    doc["value"] = value;
    doc["ts"] = millis();
    String out;
    serializeJson(doc, out);
    sendTelemetryJson(out.c_str());
}

void MyIoTDevice::sendTelemetryJson(const char* json) {
    if (_mqtt.connected()) {
        _mqtt.publish(topicTelemetry().c_str(), json);
    }
}

void MyIoTDevice::log(const char* message) {
    Serial.println(message);
    if (_mqtt.connected()) {
        _mqtt.publish(topicLogs().c_str(), message);
    }
}

/**
 * performOTA — скачивание и прошивка бинарника по HTTP.
 *
 * Алгоритм (ESP32, Update.h):
 *   1. HTTP GET по URL прошивки (отдан бэкендом под аутентификацией device_token).
 *   2. Update.begin(contentLength) — готовит неактивный OTA-раздел.
 *   3. Update.writeStream — пишем поток прямо из HTTP-ответа (без промежуточного файла во флеше).
 *   4. Update.end(true) — помечаем новый раздел загрузочным.
 *   5. ESP.restart().
 *
 * Защита от "кирпича":
 *   ESP32 имеет два OTA-раздела (ota_0 / ota_1). Новая прошивка пишется в неактивный;
 *   старый остаётся нетронутым до окончательного успешного завершения. При потере питания
 *   или ошибке записи Update.abort() отменяет изменения, и при следующей перезагрузке
 *   загрузится предыдущая рабочая прошивка.
 *
 * Важно: в Arduino IDE выбрать плату ESP32 со схемой разделов, содержащей OTA
 * (например, "Minimal SPIFFS" или стандартная "Huge APP"), иначе у Update не будет
 * целевого раздела.
 */
void MyIoTDevice::performOTA(const char* url) {
    log("OTA: начало загрузки прошивки");
    Serial.printf("OTA URL: %s\n", url);

    HTTPClient http;
    http.setTimeout(15000);
    http.begin(url);

    int httpCode = http.GET();
    if (httpCode != HTTP_CODE_OK) {
        log("OTA: ошибка HTTP-ответа");
        http.end();
        return;
    }

    int contentLength = http.getSize();
    if (contentLength <= 0) {
        log("OTA: размер прошивки неизвестен");
        http.end();
        return;
    }
    Serial.printf("OTA: размер прошивки %d байт\n", contentLength);

    if (!Update.begin(contentLength)) {
        log("OTA: Update.begin не удался (проверьте схему разделов платы)");
        Serial.println(Update.errorString());
        http.end();
        return;
    }

    // Потоковая запись прямо из HTTP-ответа — не хранит whole .bin в оперативной памяти
    WiFiClient* stream = http.getStreamPtr();
    size_t written = Update.writeStream(*stream);

    bool ok = (written == contentLength) && Update.end(true);
    if (ok) {
        log("OTA: прошивка успешно записана в неактивный раздел");
        log("OTA: перезагрузка через 1 секунду...");
        delay(1000);
        ESP.restart();
    } else {
        Update.abort();
        log("OTA: ошибка записи — активен остаётся старый раздел (устройство живо)");
        Serial.println(Update.errorString());
    }

    http.end();
}
