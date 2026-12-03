#include "MqttTransport.h"

#include <PubSubClient.h>
#include <WiFi.h>
#include <atomic>
#include <cstring>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <freertos/task.h>

namespace PorchMqtt {
namespace {
constexpr char broker[] = "broker.hivemq.com";
constexpr uint16_t brokerPort = 1883;
constexpr char telemetryTopic[] = "ardan/porch/telemetry";
constexpr char commandTopic[] = "ardan/porch/command";
constexpr char configTopic[] = "ardan/porch/config";

struct Telemetry {
  unsigned int length;
  uint8_t payload[maxTelemetryBytes];
};

WiFiClient networkClient;
PubSubClient mqttClient(networkClient);
QueueHandle_t inbox = nullptr;
QueueHandle_t outbox = nullptr;
std::atomic<bool> online{false};

void onMessage(char* topic, uint8_t* payload, unsigned int length) {
  Message message{};
  if (strcmp(topic, commandTopic) == 0) {
    message.topic = Topic::Command;
  } else if (strcmp(topic, configTopic) == 0) {
    message.topic = Topic::Config;
  } else {
    return;
  }
  if (length > sizeof(message.payload)) {
    Serial.println("[MQTT] Payload masuk terlalu panjang");
    return;
  }
  message.length = length;
  memcpy(message.payload, payload, length);
  if (xQueueSend(inbox, &message, 0) != pdPASS) {
    Serial.println("[MQTT] Antrean perintah penuh");
  }
}

// DNS, TCP, dan CONNACK PubSubClient bisa menunggu beberapa detik.
// Hanya task ini yang memakai klien agar loop sensor dan UDP tetap berjalan.
void mqttTask(void*) {
  const String clientId = "esp32_smartporch_" + String(ESP.getEfuseMac(), HEX);
  constexpr uint32_t retryMs = 5000;
  uint32_t lastAttempt = millis() - retryMs;
  bool wifiWasConnected = false;

  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      if (wifiWasConnected) networkClient.stop();
      online = false;
      wifiWasConnected = false;
    } else {
      const uint32_t now = millis();
      if (!wifiWasConnected) lastAttempt = now - retryMs;
      wifiWasConnected = true;
      if (!mqttClient.connected() && now - lastAttempt >= retryMs) {
        Serial.println("[MQTT] Menghubungkan ke HiveMQ");
        if (mqttClient.connect(clientId.c_str())) {
          if (mqttClient.subscribe(commandTopic) && mqttClient.subscribe(configTopic)) {
            Serial.println("[MQTT] Terhubung dan berlangganan command/config");
          } else {
            mqttClient.disconnect();
            Serial.println("[MQTT] Gagal berlangganan topic");
          }
        } else {
          Serial.printf("[MQTT] Koneksi gagal (rc=%d)\n", mqttClient.state());
        }
        lastAttempt = millis();
      }

      online = mqttClient.loop();
      Telemetry telemetry;
      if (online && xQueueReceive(outbox, &telemetry, 0) == pdPASS) {
        mqttClient.publish(telemetryTopic, telemetry.payload, telemetry.length);
      }
    }
    vTaskDelay(pdMS_TO_TICKS(20));
  }
}
}  // namespace

void begin() {
  inbox = xQueueCreate(12, sizeof(Message));
  outbox = xQueueCreate(1, sizeof(Telemetry));
  networkClient.setConnectionTimeout(1500);
  mqttClient.setSocketTimeout(2);
  mqttClient.setServer(broker, brokerPort);
  mqttClient.setCallback(onMessage);
  if (inbox == nullptr || outbox == nullptr || !mqttClient.setBufferSize(640) ||
      xTaskCreatePinnedToCore(mqttTask, "porch-mqtt", 6144, nullptr, 1, nullptr, 0) != pdPASS) {
    if (inbox != nullptr) vQueueDelete(inbox);
    if (outbox != nullptr) vQueueDelete(outbox);
    inbox = nullptr;
    outbox = nullptr;
    Serial.println("[MQTT] Gagal memulai task. Sensor dan kontrol WiZ lokal tetap berjalan.");
  }
}

bool connected() {
  return online.load();
}

bool receive(Message& message) {
  return inbox != nullptr && xQueueReceive(inbox, &message, 0) == pdPASS;
}

void publish(const char* payload, size_t length) {
  if (outbox == nullptr || length > maxTelemetryBytes) return;
  Telemetry telemetry{};
  telemetry.length = length;
  memcpy(telemetry.payload, payload, length);
  xQueueOverwrite(outbox, &telemetry);
}
}  // namespace PorchMqtt
