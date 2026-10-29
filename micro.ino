#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>

// ===================================
// KONFIGURASI WIFI & MQTT BROKER
// ===================================
// Silakan ganti dengan SSID dan Password WiFi Anda:
const char* WIFI_SSID     = "Skyyy";
const char* WIFI_PASSWORD = "        ";

// MQTT Broker (sesuai MQTT_CONFIG di src/constants/index.ts)
const char* MQTT_BROKER   = "broker.hivemq.com";
const int   MQTT_PORT     = 1883;

// Topics (sesuai TOPICS di src/constants/index.ts)
const char* TOPIC_TELEMETRY = "ardan/porch/telemetry";
const char* TOPIC_COMMAND   = "ardan/porch/command";
const char* TOPIC_CONFIG    = "ardan/porch/config";

// Client ID unik untuk MQTT
String mqttClientId = "esp32_smartporch_" + String((uint32_t)ESP.getEfuseMac(), HEX);

WiFiClient espClient;
PubSubClient mqttClient(espClient);
Preferences preferences;

// ===================================
// PIN HARDWARE
// ===================================
#define LDR_AO 34
#define LDR_DO 27

#define TRIG1 5
#define ECHO1 18

#define TRIG2 25
#define ECHO2 26

#define LED 22
#define BUZZER 23

// ===================================
// STATUS & MODE SISTEM
// ===================================
String systemMode = "AUTO"; // "AUTO" atau "MANUAL"
bool manualRelayState = false;
bool panicBuzzer = false;

// BATAS JARAK & CAHAYA (Dapat diubah via app Settings)
float batas1 = 60.0;
float batas2 = 60.0;
int thresholdLight = 400;

// KALIBRASI SENSOR
float koreksi1 = 0.0;
float koreksi2 = 0.0;

// PENYIMPANAN DATA SENSOR
float jarak1 = -1;
float jarak2 = -1;
int nilaiLDR = 0;
bool isNight = false;
bool relayState = false;
bool buzzerActive = false;

// TIMER
unsigned long waktuSensor = 0;
unsigned long waktuSerial = 0;
unsigned long waktuTelemetry = 0;
unsigned long waktuLDR = 0;
unsigned long waktuLastMqttRetry = 0;
unsigned long waktuLastWifiRetry = 0;

bool giliranSensor1 = true;

// Forward declaration
void kirimTelemetri();

// Helper untuk membaca detail status WiFi
String statusWiFiStr(wl_status_t status) {
  switch (status) {
    case WL_NO_SSID_AVAIL:   return "SSID TIDAK DITEMUKAN (Pastikan 2.4GHz)";
    case WL_CONNECT_FAILED:  return "GAGAL KONEK (Password Salah?)";
    case WL_CONNECTION_LOST: return "KONEKSI HILANG";
    case WL_DISCONNECTED:    return "SEDANG MENGHUBUNGKAN...";
    case WL_CONNECTED:       return "TERKONEKSI (" + WiFi.localIP().toString() + ")";
    case WL_IDLE_STATUS:     return "IDLE";
    default:                 return "STATUS KODE: " + String(status);
  }
}

// ===================================
// FUNGSI MEMBACA LDR STABIL & ANTI-GLITCH
// ===================================
int bacaLDRStabil() {
  const int SAMPLES = 8;
  int sum = 0;
  int validCount = 0;

  for (int i = 0; i < SAMPLES; i++) {
    int v = analogRead(LDR_AO);
    // ADC ESP32 terkadang mengalami glitch 0 saat context switch / WiFi interrupt
    if (v > 0) {
      sum += v;
      validCount++;
    }
    delayMicroseconds(50); // Memberikan waktu settling untuk kapasitor ADC
  }

  // Jika ada sampel valid, ambil rata-ratanya
  if (validCount > 0) {
    return sum / validCount;
  }

  return analogRead(LDR_AO);
}

// ===================================
// FUNGSI MEMBACA JARAK ULTRASONIK
// ===================================
float bacaJarak(int trig, int echo) {
  digitalWrite(trig, LOW);
  delayMicroseconds(2);

  digitalWrite(trig, HIGH);
  delayMicroseconds(10);
  digitalWrite(trig, LOW);

  unsigned long durasi = pulseIn(echo, HIGH, 25000);

  if (durasi == 0) {
    return -1;
  }

  return durasi * 0.0343 / 2.0;
}

// ===================================
// FUNGSI SUARA ALARM
// ===================================
void suaraAlarm(bool deteksi1, bool deteksi2, bool panic) {
  unsigned long sekarang = millis();
  int frekuensi = 0;

  // PANIC BUTTON DARI APP
  if (panic) {
    unsigned long fase = sekarang % 400;
    frekuensi = (fase < 200) ? 2200 : 1500;
  }
  // KEDUA SENSOR: SIRENE NAIK TURUN
  else if (deteksi1 && deteksi2) {
    unsigned long fase = sekarang % 1200;
    int langkah = (fase < 600) ? (fase / 30) : ((1200 - fase) / 30);
    frekuensi = 900 + langkah * 70;
  }
  // SENSOR 1 (FRONT DOOR): DUA BUNYI PENDEK
  else if (deteksi1) {
    unsigned long fase = sekarang % 900;
    if (fase < 120) {
      frekuensi = 900;
    } else if (fase >= 200 && fase < 330) {
      frekuensi = 1200;
    }
  }
  // SENSOR 2 (SIDE AREA): TIGA NADA MENINGKAT
  else if (deteksi2) {
    unsigned long fase = sekarang % 1000;
    if (fase < 120) {
      frekuensi = 1300;
    } else if (fase >= 190 && fase < 310) {
      frekuensi = 1600;
    } else if (fase >= 380 && fase < 500) {
      frekuensi = 2000;
    }
  }

  static int frekuensiTerakhir = -1;
  if (frekuensi != frekuensiTerakhir) {
    if (frekuensi > 0) {
      tone(BUZZER, frekuensi);
      buzzerActive = true;
    } else {
      noTone(BUZZER);
      buzzerActive = false;
    }
    frekuensiTerakhir = frekuensi;
  }
}

// ===================================
// PUBLISH TELEMETRI KE APP
// ===================================
void kirimTelemetri() {
  if (!mqttClient.connected()) return;
  waktuTelemetry = millis(); // Reset timer agar tidak dobel kirim dalam loop

  JsonDocument doc;
  doc["dist_front"] = (jarak1 >= 0) ? round(jarak1 * 10.0) / 10.0 : -1;
  doc["dist_side"]  = (jarak2 >= 0) ? round(jarak2 * 10.0) / 10.0 : -1;
  doc["light_val"]  = nilaiLDR;
  doc["is_night"]   = isNight;
  doc["mode"]       = systemMode;
  doc["relay_on"]   = relayState;
  doc["buzzer_on"]  = buzzerActive;
  doc["th_dist"]    = batas1;
  doc["th_light"]   = thresholdLight;

  char buffer[256];
  serializeJson(doc, buffer);

  mqttClient.publish(TOPIC_TELEMETRY, buffer);
}

// ===================================
// MQTT CALLBACK (MENERIMA DARI APP)
// ===================================
void mqttCallback(char* topic, byte* payload, unsigned int length) {
  Serial.print("[MQTT In] Topic: ");
  Serial.println(topic);

  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, payload, length);

  if (error) {
    Serial.print("Gagal parse JSON: ");
    Serial.println(error.f_str());
    return;
  }

  // TOPIC COMMAND: ardan/porch/command
  if (String(topic) == TOPIC_COMMAND) {
    bool stateChanged = false;

    // 1. Ganti Mode Operasi (AUTO / MANUAL)
    if (doc["mode"].is<const char*>()) {
      systemMode = doc["mode"].as<String>();
      preferences.putString("mode", systemMode);
      Serial.println(">> Mode diubah ke: " + systemMode);

      // Sinkronkan state lampu saat pindah ke MANUAL jika tidak ada perintah relay spesifik
      if (systemMode == "MANUAL" && !doc["relay"].is<const char*>()) {
        manualRelayState = relayState;
      }
      stateChanged = true;
    }

    // 2. Kontrol Relay / Lampu (Otomatis beralih ke mode MANUAL jika perintah kontrol diterima)
    if (doc["relay"].is<const char*>()) {
      String r = doc["relay"].as<String>();
      manualRelayState = (r == "ON");
      systemMode = "MANUAL";
      preferences.putString("mode", systemMode);
      preferences.putBool("relay", manualRelayState);
      Serial.println(">> Relay manual diubah ke: " + r + " (Mode set to MANUAL)");
      stateChanged = true;
    }

    // 3. Tombol Darurat (Panic Button)
    if (doc["buzzer"].is<const char*>()) {
      String b = doc["buzzer"].as<String>();
      panicBuzzer = (b == "ON");
      Serial.println(">> Buzzer / Panic diubah ke: " + b);
      stateChanged = true;
    }

    if (stateChanged) {
      if (systemMode == "MANUAL") {
        relayState = manualRelayState;
      } else {
        relayState = isNight;
      }
      digitalWrite(LED, relayState ? HIGH : LOW);
      kirimTelemetri(); // Respon instan ke aplikasi dengan reset timer
    }
  }

  // TOPIC CONFIG: ardan/porch/config
  else if (String(topic) == TOPIC_CONFIG) {
    bool configChanged = false;

    // Kalibrasi Ambang Batas Jarak Tamu
    if (doc["threshold_dist"].is<float>()) {
      float d = doc["threshold_dist"].as<float>();
      batas1 = d;
      batas2 = d;
      preferences.putFloat("th_dist", d);
      Serial.print(">> Ambang batas jarak disimpan: ");
      Serial.println(d);
      configChanged = true;
    }

    // Kalibrasi Ambang Batas Sensor Cahaya Malam
    if (doc["threshold_light"].is<int>()) {
      thresholdLight = doc["threshold_light"].as<int>();
      preferences.putInt("th_light", thresholdLight);
      Serial.print(">> Ambang batas cahaya disimpan: ");
      Serial.println(thresholdLight);
      configChanged = true;
    }

    if (configChanged) {
      kirimTelemetri(); // Respon instan ke aplikasi
    }
  }
}

// ===================================
// KONEKSI MQTT (NON-BLOCKING)
// ===================================
void hubungkanMqtt() {
  if (mqttClient.connected()) return;

  if (WiFi.status() != WL_CONNECTED) return;

  unsigned long sekarang = millis();
  if (sekarang - waktuLastMqttRetry >= 5000) {
    waktuLastMqttRetry = sekarang;
    Serial.print("Menghubungkan ke MQTT Broker: ");
    Serial.print(MQTT_BROKER);
    Serial.print("... ");

    if (mqttClient.connect(mqttClientId.c_str())) {
      Serial.println("TERHUBUNG!");
      mqttClient.subscribe(TOPIC_COMMAND);
      mqttClient.subscribe(TOPIC_CONFIG);
      Serial.println("Subscribed ke topic command & config");
      kirimTelemetri(); // Kirim data awal ke app
    } else {
      Serial.print("Gagal, rc=");
      Serial.println(mqttClient.state());
    }
  }
}

// ===================================
// SETUP
// ===================================
void setup() {
  Serial.begin(115200);

  // Set resolusi ADC ESP32 ke 10-bit (0-1023), sesuai range slider aplikasi
  analogReadResolution(10);
  analogSetPinAttenuation(LDR_AO, ADC_11db); // Range input hingga ~3.3V

  // Baca preferensi tersimpan di Flash NVS
  preferences.begin("smartporch", false);
  systemMode = preferences.getString("mode", "AUTO");
  manualRelayState = preferences.getBool("relay", false);
  float savedDist = preferences.getFloat("th_dist", 60.0);
  batas1 = savedDist;
  batas2 = savedDist;
  thresholdLight = preferences.getInt("th_light", 400);

  pinMode(LDR_AO, INPUT);
  pinMode(LDR_DO, INPUT);

  pinMode(TRIG1, OUTPUT);
  pinMode(ECHO1, INPUT);

  pinMode(TRIG2, OUTPUT);
  pinMode(ECHO2, INPUT);

  pinMode(LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);

  digitalWrite(LED, LOW);
  noTone(BUZZER);

  Serial.println("\n=== SMART PORCH SYSTEM AKTIF ===");
  Serial.println("Mode awal: " + systemMode);
  Serial.print("Ambang Jarak: ");
  Serial.print(batas1);
  Serial.print(" cm | Ambang Cahaya: ");
  Serial.println(thresholdLight);

  // Pindai WiFi di sekitar untuk diagnosa
  Serial.println("\nMemindai jaringan WiFi 2.4 GHz di sekitar...");
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(100);

  int n = WiFi.scanNetworks();
  bool ssidDitemukan = false;
  Serial.printf("Ditemukan %d jaringan:\n", n);
  for (int i = 0; i < n; ++i) {
    Serial.printf("  [%d] %s (%d dBm)\n", i + 1, WiFi.SSID(i).c_str(), WiFi.RSSI(i));
    if (WiFi.SSID(i) == WIFI_SSID) {
      ssidDitemukan = true;
    }
  }

  if (!ssidDitemukan) {
    Serial.println("\n[!] PERINGATAN: SSID \"" + String(WIFI_SSID) + "\" TIDAK DITEMUKAN!");
    Serial.println("[!] Pastikan Hotspot Android Anda diatur ke pita \"2.4 GHz\" (bukan 5 GHz).");
  } else {
    Serial.println("\n[OK] SSID \"" + String(WIFI_SSID) + "\" Terdeteksi! Menghubungkan...");
  }
  WiFi.scanDelete();

  // Menghubungkan ke WiFi
  Serial.print("Mencoba login ke: ");
  Serial.println(WIFI_SSID);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  // Konfigurasi MQTT
  mqttClient.setBufferSize(512); // Buffer aman untuk payload JSON
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setCallback(mqttCallback);
}

// ===================================
// LOOP UTAMA
// ===================================
void loop() {
  unsigned long sekarang = millis();

  // 1. Maintain WiFi & MQTT
  if (WiFi.status() == WL_CONNECTED) {
    if (!mqttClient.connected()) {
      hubungkanMqtt();
    } else {
      mqttClient.loop();
    }
  } else {
    // Auto retry WiFi setiap 8 detik jika belum terhubung
    if (sekarang - waktuLastWifiRetry >= 8000) {
      waktuLastWifiRetry = sekarang;
      Serial.print("Mencoba ulang koneksi WiFi ke: ");
      Serial.println(WIFI_SSID);
      WiFi.disconnect();
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    }
  }

  // 2. Sensor LDR (Dibaca setiap 100ms dengan filter anti-glitch)
  if (sekarang - waktuLDR >= 100) {
    waktuLDR = sekarang;
    int bacaan = bacaLDRStabil();

    // Filter lonjakan & anti-glitch
    if (nilaiLDR == 0) {
      nilaiLDR = bacaan;
    } else if (bacaan > 0) {
      // Exponential Moving Average untuk menghaluskan fluktuasi
      nilaiLDR = (nilaiLDR * 3 + bacaan) / 4;
    } else if (digitalRead(LDR_DO) == LOW) {
      // Jika pin digital DO menyatakan Terang (LOW), pembacaan 0 adalah glitch ADC sesaat, pertahankan nilai sebelumnya!
    } else {
      // Jika pin DO memang HIGH (Gelap), nilai 0 adalah valid gelap
      nilaiLDR = 0;
    }
  }

  int doState = digitalRead(LDR_DO);

  // Acuan utama: pin digital DO modul LDR (HIGH = Gelap / Malam, LOW = Terang / Siang).
  // Kalibrasi sensitivitas LDR dapat disesuaikan lewat baut potensiometer biru pada modul sensor.
  isNight = (doState == HIGH);

  // 3. Sensor Ultrasonik (Bergantian non-blocking setiap 70ms)
  if (sekarang - waktuSensor >= 70) {
    waktuSensor = sekarang;

    if (giliranSensor1) {
      float hasil = bacaJarak(TRIG1, ECHO1);
      jarak1 = (hasil >= 0) ? hasil + koreksi1 : -1;
    } else {
      float hasil = bacaJarak(TRIG2, ECHO2);
      jarak2 = (hasil >= 0) ? hasil + koreksi2 : -1;
    }

    giliranSensor1 = !giliranSensor1;
  }

  // 4. Deteksi Objek
  bool deteksi1 = (jarak1 >= 2 && jarak1 <= batas1);
  bool deteksi2 = (jarak2 >= 2 && jarak2 <= batas2);

  // 5. Kontrol Mode: AUTO vs MANUAL
  if (systemMode == "AUTO") {
    // Mode Otomatis: Lampu teras otomatis menyala saat gelap (LDR)
    relayState = isNight;
    digitalWrite(LED, relayState ? HIGH : LOW);

    // Alarm berbunyi saat mendeteksi tamu / objek atau tombol panic ditekan
    suaraAlarm(deteksi1, deteksi2, panicBuzzer);
  } else {
    // Mode Manual: Dikontrol manual dari tombol switch di aplikasi
    relayState = manualRelayState;
    digitalWrite(LED, relayState ? HIGH : LOW);

    // Buzzer dikontrol via Panic / Manual Buzzer
    if (panicBuzzer) {
      tone(BUZZER, 2000);
      buzzerActive = true;
    } else {
      noTone(BUZZER);
      buzzerActive = false;
    }
  }

  // 6. Kirim Telemetri ke App via MQTT (Setiap 1 detik)
  if (sekarang - waktuTelemetry >= 1000) {
    waktuTelemetry = sekarang;
    kirimTelemetri();
  }

  // 7. Serial Monitor Debugging (Setiap 1 detik)
  if (sekarang - waktuSerial >= 1000) {
    waktuSerial = sekarang;

    Serial.println("---------------------------------");
    Serial.print("WiFi: ");
    Serial.print(statusWiFiStr(WiFi.status()));
    Serial.print(" | MQTT: ");
    Serial.println(mqttClient.connected() ? "CONNECTED" : "DISCONNECTED");

    Serial.print("Mode: ");
    Serial.print(systemMode);
    Serial.print(" | Lampu (LED): ");
    Serial.print(relayState ? "ON (MENYALA)" : "OFF (MATI)");
    Serial.print(" | Buzzer: ");
    Serial.println(buzzerActive ? "ON" : "OFF");

    Serial.print("Jarak Depan (S1): ");
    Serial.print(jarak1);
    Serial.print(" cm | Jarak Samping (S2): ");
    Serial.print(jarak2);
    Serial.println(" cm");

    Serial.print("Sensor LDR: ");
    Serial.print(nilaiLDR);
    Serial.print(" | Pin DO: ");
    Serial.print(doState == HIGH ? "HIGH (Gelap)" : "LOW (Terang)");
    Serial.print(" -> Status: ");
    Serial.println(isNight ? "Malam (Lampu Nyala)" : "Siang (Lampu Mati)");
  }
}
