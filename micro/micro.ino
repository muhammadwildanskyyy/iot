#include <WiFi.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include "MqttTransport.h"
#include "WizController.h"

#if __has_include("SmartPorchLocal.h")
#include "SmartPorchLocal.h"
#else
#include "SmartPorchLocal.example.h"
#endif

WizController wiz;
Preferences preferences;

// ===================================
// PIN HARDWARE & PANDUAN WIRING ENCLOSURE TRAPESIUM (ESP32 DevKit V1)
// ===================================
// Posisi ESP32 di tutup belakang: HORIZONTAL, port USB di KIRI (X=-64),
// pin menghadap ke depan (ke dalam box). Semua jalur urut Kiri -> Kanan
// sehingga tidak ada kabel sensor yang saling menyilang:
//
// [BARIS ATAS ESP32 (Urutan fisik dari KIRI/USB ke KANAN/Antena)]
//   VIN(5V) -> Project Board Mini (Rail +5V untuk 3x VCC HC-SR04)
//   GND     -> Project Board Mini (Rail GND bersama semua sensor & aktuator)
//   GPIO 14 -> US Kiri   TRIG  (paling kiri, lurus ke panel miring Kiri "L")
//   GPIO 27 -> US Kiri   ECHO
//   GPIO 26 -> US Tengah TRIG  (tengah, lurus ke panel depan Tengah)
//   GPIO 25 -> US Tengah ECHO
//   GPIO 33 -> US Kanan  TRIG  (kanan, arah ke panel miring Kanan "R")
//   GPIO 32 -> US Kanan  ECHO
//   GPIO 35 -> LDR DO          (ujung kanan, dekat posisi LDR di X=0)
//   GPIO 34 -> LDR AO          (ADC1 - aman saat WiFi aktif)
//
// [BARIS BAWAH ESP32 (Urutan fisik dari KIRI/USB ke KANAN/Antena)]
//   3V3     -> VCC modul LDR   (langsung ke LDR atau rail 3.3V terpisah)
//   GND     -> Project Board Mini (Rail GND bersama)
//   GPIO 22 -> LED (+)         (ujung kanan, lurus naik ke LED di X=-2)
//   GPIO 23 -> BUZZER (+)      (paling kanan, lurus naik ke Buzzer di X=+18)
// ===================================
#define TRIG_LEFT   14
#define ECHO_LEFT   27

#define TRIG_CENTER 26
#define ECHO_CENTER 25

#define TRIG_RIGHT  33
#define ECHO_RIGHT  32

#define LDR_DO      35
#define LDR_AO      34

#define LED         22
#define BUZZER      23

// ===================================
// STATUS & MODE SISTEM
// ===================================
String systemMode = "AUTO"; // "AUTO" atau "MANUAL"
bool manualRelayState = false;
bool panicBuzzer = false;
WizDesiredState lampPreference;

// BATAS JARAK & CAHAYA (Dapat diubah via app Settings)
float batasKiri   = 60.0;
float batasTengah = 60.0;
float batasKanan  = 60.0;
int thresholdLight = 400;

// KALIBRASI SENSOR (Offset dalam cm)
float koreksiKiri   = 0.0;
float koreksiTengah = 0.0;
float koreksiKanan  = 0.0;

// PENYIMPANAN DATA SENSOR
float jarakKiri   = -1;
float jarakTengah = -1;
float jarakKanan  = -1;
int nilaiLDR = 0;
bool isNight = false;
bool candidateNight = false;
bool autoRelayState = false;
bool relayState = false;
bool buzzerActive = false;

// TIMER
unsigned long waktuSensor = 0;
unsigned long waktuSerial = 0;
unsigned long waktuTelemetry = 0;
unsigned long waktuLDR = 0;
unsigned long waktuKandidatLDR = 0;
unsigned long waktuSwitchAuto = 0;
unsigned long waktuLastWifiRetry = 0;
constexpr unsigned long debounceLdrMs = 750;
constexpr unsigned long minSwitchAutoMs = 5000;

// Urutan pembacaan bergantian: 0 = Kiri, 1 = Tengah, 2 = Kanan
uint8_t giliranSensor = 0;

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

void updateLdr(unsigned long now) {
  if (now - waktuLDR < 100) return;
  waktuLDR = now;

  // DO HIGH tetap menjadi acuan malam. AO hanya untuk telemetri.
  const bool rawNight = digitalRead(LDR_DO) == HIGH;
  const int sample = bacaLDRStabil();
  if (nilaiLDR == 0 || (sample == 0 && rawNight)) {
    nilaiLDR = sample;
  } else if (sample > 0) {
    nilaiLDR = (nilaiLDR * 3 + sample) / 4;
  }

  if (candidateNight != rawNight) {
    candidateNight = rawNight;
    waktuKandidatLDR = now;
  } else if (now - waktuKandidatLDR >= debounceLdrMs) {
    isNight = candidateNight;
  }
  if (autoRelayState != isNight && now - waktuSwitchAuto >= minSwitchAutoMs) {
    autoRelayState = isNight;
    waktuSwitchAuto = now;
  }
}

void updateLamp() {
  const bool nextState = systemMode == "MANUAL" ? manualRelayState : autoRelayState;
  if (relayState != nextState) {
    relayState = nextState;
    digitalWrite(LED, relayState ? HIGH : LOW);  // Indikator lokal untuk target lampu.
  }
  WizDesiredState desired = lampPreference;
  desired.on = relayState;
  wiz.setDesired(desired);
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
// FUNGSI SUARA ALARM (3 SENSOR: KIRI, TENGAH, KANAN)
// ===================================
void suaraAlarm(bool deteksiKiri, bool deteksiTengah, bool deteksiKanan, bool panic) {
  unsigned long sekarang = millis();
  int frekuensi = 0;
  int jumlahDeteksi = (deteksiKiri ? 1 : 0) + (deteksiTengah ? 1 : 0) + (deteksiKanan ? 1 : 0);

  // PANIC BUTTON DARI APP
  if (panic) {
    unsigned long fase = sekarang % 400;
    frekuensi = (fase < 200) ? 2200 : 1500;
  }
  // MULTI SENSOR (>= 2 SENSOR TERDETEKSI): SIRENE NAIK TURUN
  else if (jumlahDeteksi >= 2) {
    unsigned long fase = sekarang % 1200;
    int langkah = (fase < 600) ? (fase / 30) : ((1200 - fase) / 30);
    frekuensi = 900 + langkah * 70;
  }
  // SENSOR TENGAH (FRONT CENTER): DUA BUNYI PENDEK
  else if (deteksiTengah) {
    unsigned long fase = sekarang % 900;
    if (fase < 120) {
      frekuensi = 900;
    } else if (fase >= 200 && fase < 330) {
      frekuensi = 1200;
    }
  }
  // SENSOR KIRI (LEFT AREA): TIGA NADA MENINGKAT
  else if (deteksiKiri) {
    unsigned long fase = sekarang % 1000;
    if (fase < 120) {
      frekuensi = 1300;
    } else if (fase >= 190 && fase < 310) {
      frekuensi = 1600;
    } else if (fase >= 380 && fase < 500) {
      frekuensi = 2000;
    }
  }
  // SENSOR KANAN (RIGHT AREA): TIGA NADA MENURUN
  else if (deteksiKanan) {
    unsigned long fase = sekarang % 1000;
    if (fase < 120) {
      frekuensi = 1900;
    } else if (fase >= 190 && fase < 310) {
      frekuensi = 1500;
    } else if (fase >= 380 && fase < 500) {
      frekuensi = 1100;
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

// Helper pembulatan jarak 1 desimal (mengembalikan -1 jika tidak valid)
float formatJarak(float jarak) {
  return (jarak >= 0) ? round(jarak * 10.0) / 10.0 : -1;
}

// ===================================
// PUBLISH TELEMETRI KE APP
// ===================================
void kirimTelemetri() {
  waktuTelemetry = millis(); // Reset timer agar tidak dobel kirim dalam loop

  // Jarak terdekat sisi kiri/kanan (untuk kompatibilitas field dist_side lama)
  float jarakSamping = -1;
  if (jarakKiri >= 0 && jarakKanan >= 0) {
    jarakSamping = min(jarakKiri, jarakKanan);
  } else if (jarakKiri >= 0) {
    jarakSamping = jarakKiri;
  } else if (jarakKanan >= 0) {
    jarakSamping = jarakKanan;
  }

  JsonDocument doc;
  doc["dist_left"]   = formatJarak(jarakKiri);
  doc["dist_center"] = formatJarak(jarakTengah);
  doc["dist_right"]  = formatJarak(jarakKanan);
  doc["dist_front"]  = formatJarak(jarakTengah);
  doc["dist_side"]   = formatJarak(jarakSamping);
  doc["light_val"]   = nilaiLDR;
  doc["is_night"]    = isNight;
  doc["mode"]        = systemMode;
  doc["relay_on"]    = relayState;
  doc["buzzer_on"]   = buzzerActive;
  doc["th_dist"]     = batasTengah;
  doc["th_light"]    = thresholdLight;

  const size_t count = wiz.lampCount();
  bool allOnline = count > 0;
  bool allAgree = count > 0;
  bool actual = false;
  doc["lamp_count"] = count;
  JsonArray lamps = doc["lamps"].to<JsonArray>();
  for (size_t i = 0; i < count; i++) {
    JsonObject lamp = lamps.add<JsonObject>();
    const bool online = wiz.isOnline(i);
    allOnline &= online;
    lamp["online"] = online;
    if (online && wiz.hasActualState(i)) {
      const bool on = wiz.actualOn(i);
      lamp["actual_on"] = on;
      if (i == 0) actual = on;
      allAgree &= actual == on;
    } else {
      lamp["actual_on"] = nullptr;
      allAgree = false;
    }
  }
  doc["lamp_online"] = allOnline;
  if (allOnline && allAgree) doc["lamp_actual_on"] = actual;
  else doc["lamp_actual_on"] = nullptr;

  if (lampPreference.brightness > 0) doc["brightness"] = lampPreference.brightness;
  if (lampPreference.colorMode == WizColorMode::Rgb) {
    JsonObject color = doc["color"].to<JsonObject>();
    color["r"] = lampPreference.red;
    color["g"] = lampPreference.green;
    color["b"] = lampPreference.blue;
  } else if (lampPreference.colorMode == WizColorMode::Temperature) {
    doc["temperature"] = lampPreference.temperature;
  }

  char buffer[PorchMqtt::maxTelemetryBytes];
  if (measureJson(doc) <= sizeof(buffer)) {
    const size_t length = serializeJson(doc, buffer, sizeof(buffer));
    PorchMqtt::publish(buffer, length);
  }
}

// ===================================
// PERINTAH DAN KONFIGURASI MQTT DARI APP
// ===================================
bool readLightPreferences(JsonVariantConst command) {
  bool changed = false;
  const auto brightness = command["brightness"];
  if (brightness.is<int>() && brightness.as<int>() >= 10 && brightness.as<int>() <= 100) {
    lampPreference.brightness = brightness.as<uint8_t>();
    changed = true;
  }

  const auto color = command["color"];
  const auto temperature = command["temperature"];
  // RGB dan putih adalah dua mode yang saling eksklusif.
  if (color.isNull() && temperature.is<int>() &&
      temperature.as<int>() >= 2700 && temperature.as<int>() <= 6500) {
    lampPreference.colorMode = WizColorMode::Temperature;
    lampPreference.temperature = temperature.as<uint16_t>();
    changed = true;
  }
  if (temperature.isNull() && color["r"].is<uint8_t>() &&
      color["g"].is<uint8_t>() && color["b"].is<uint8_t>()) {
    lampPreference.colorMode = WizColorMode::Rgb;
    lampPreference.red = color["r"].as<uint8_t>();
    lampPreference.green = color["g"].as<uint8_t>();
    lampPreference.blue = color["b"].as<uint8_t>();
    changed = true;
  }
  return changed;
}

void handleCommand(JsonVariantConst command) {
  const String oldMode = systemMode;
  const bool oldManualRelay = manualRelayState;
  const char* mode = command["mode"] | "";
  const char* relay = command["relay"] | "";
  const char* buzzer = command["buzzer"] | "";

  if (strcmp(mode, "AUTO") == 0) {
    systemMode = "AUTO";
  } else if (strcmp(mode, "MANUAL") == 0 && systemMode != "MANUAL") {
    systemMode = "MANUAL";
    manualRelayState = relayState;
  }
  if (readLightPreferences(command)) {
    systemMode = "MANUAL";
    manualRelayState = true;
  }
  // Relay lama tetap memaksa MANUAL dan bisa digabung dengan pengaturan cahaya.
  if (strcmp(relay, "ON") == 0 || strcmp(relay, "OFF") == 0) {
    systemMode = "MANUAL";
    manualRelayState = strcmp(relay, "ON") == 0;
  }
  if (manualRelayState != oldManualRelay) preferences.putBool("relay", manualRelayState);
  if (systemMode != oldMode) preferences.putString("mode", systemMode);

  if (strcmp(buzzer, "ON") == 0 || strcmp(buzzer, "OFF") == 0) {
    panicBuzzer = strcmp(buzzer, "ON") == 0;
  }
}

void handleConfig(JsonVariantConst config) {
  if (config["threshold_dist"].is<float>()) {
    const float distance = config["threshold_dist"].as<float>();
    if (distance != batasTengah) {
      batasKiri = batasTengah = batasKanan = distance;
      preferences.putFloat("th_dist", distance);
      Serial.printf("[NVS] Ambang jarak: %.1f cm\n", distance);
    }
  }
  const auto light = config["threshold_light"];
  if (light.is<int>() && light.as<int>() != thresholdLight) {
    thresholdLight = light.as<int>();
    preferences.putInt("th_light", thresholdLight);
    Serial.printf("[NVS] Referensi cahaya (AO): %d\n", thresholdLight);
  }
}

bool processMqttMessages() {
  bool received = false;
  PorchMqtt::Message message;
  // Batasi kerja per loop agar antrean MQTT tidak menunda sensor.
  for (int i = 0; i < 3 && PorchMqtt::receive(message); i++) {
    JsonDocument doc;
    if (deserializeJson(doc, message.payload, message.length) || !doc.is<JsonObject>()) {
      Serial.println("[MQTT] JSON masuk tidak valid");
      continue;
    }
    if (message.topic == PorchMqtt::Topic::Command) handleCommand(doc.as<JsonVariantConst>());
    else handleConfig(doc.as<JsonVariantConst>());
    received = true;
  }
  return received;
}

void maintainWifi(unsigned long now) {
  if (WIFI_SSID[0] == '\0' || WiFi.status() == WL_CONNECTED) return;
  if (now - waktuLastWifiRetry < 15000) return;
  waktuLastWifiRetry = now;
  Serial.println("[WiFi] Mencoba koneksi ulang");
  WiFi.reconnect();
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
  if (systemMode != "MANUAL") systemMode = "AUTO";
  manualRelayState = preferences.getBool("relay", false);
  float savedDist = preferences.getFloat("th_dist", 60.0);
  batasKiri   = savedDist;
  batasTengah = savedDist;
  batasKanan  = savedDist;
  thresholdLight = preferences.getInt("th_light", 400);

  pinMode(LDR_AO, INPUT);
  pinMode(LDR_DO, INPUT);

  pinMode(TRIG_LEFT, OUTPUT);
  pinMode(ECHO_LEFT, INPUT);
  digitalWrite(TRIG_LEFT, LOW);

  pinMode(TRIG_CENTER, OUTPUT);
  pinMode(ECHO_CENTER, INPUT);
  digitalWrite(TRIG_CENTER, LOW);

  pinMode(TRIG_RIGHT, OUTPUT);
  pinMode(ECHO_RIGHT, INPUT);
  digitalWrite(TRIG_RIGHT, LOW);

  pinMode(LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);

  digitalWrite(LED, LOW);
  noTone(BUZZER);

  Serial.println("\n=== SMART PORCH SYSTEM AKTIF (3 ULTRASONIK) ===");
  Serial.println("Mode awal: " + systemMode);
  Serial.print("Ambang Jarak: ");
  Serial.print(batasTengah);
  Serial.print(" cm | Ambang Cahaya: ");
  Serial.println(thresholdLight);

  const unsigned long now = millis();
  isNight = candidateNight = autoRelayState = digitalRead(LDR_DO) == HIGH;
  waktuKandidatLDR = now;
  waktuSwitchAuto = now - minSwitchAutoMs;
  waktuLastWifiRetry = now;

  IPAddress fallback1;
  IPAddress fallback2;
  fallback1.fromString(WIZ_FALLBACK_1);
  fallback2.fromString(WIZ_FALLBACK_2);
  const WizLampConfig lamps[] = {{WIZ_MAC_1, fallback1}, {WIZ_MAC_2, fallback2}};
  wiz.begin(lamps, sizeof(lamps) / sizeof(lamps[0]));
  updateLamp();

  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  if (WIFI_SSID[0] != '\0') {
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  } else {
    Serial.println("[WiFi] Isi SSID dalam SmartPorchLocal.h untuk mengaktifkan WiFi");
  }
  PorchMqtt::begin();
}

// ===================================
// LOOP UTAMA
// ===================================
void loop() {
  unsigned long sekarang = millis();

  maintainWifi(sekarang);
  updateLdr(sekarang);
  const bool commandReceived = processMqttMessages();
  updateLamp();

  const bool wifiConnected = WiFi.status() == WL_CONNECTED;
  wiz.loop(wifiConnected, WiFi.localIP(), WiFi.subnetMask(), sekarang);

  // Sensor ultrasonik bergantian setiap 60 ms untuk membatasi crosstalk.
  if (sekarang - waktuSensor >= 60) {
    waktuSensor = sekarang;

    if (giliranSensor == 0) {
      float hasil = bacaJarak(TRIG_LEFT, ECHO_LEFT);
      jarakKiri = (hasil >= 0) ? hasil + koreksiKiri : -1;
    } else if (giliranSensor == 1) {
      float hasil = bacaJarak(TRIG_CENTER, ECHO_CENTER);
      jarakTengah = (hasil >= 0) ? hasil + koreksiTengah : -1;
    } else {
      float hasil = bacaJarak(TRIG_RIGHT, ECHO_RIGHT);
      jarakKanan = (hasil >= 0) ? hasil + koreksiKanan : -1;
    }

    giliranSensor = (giliranSensor + 1) % 3;
  }

  // Deteksi objek dari kiri, tengah, dan kanan.
  bool deteksiKiri   = (jarakKiri >= 2 && jarakKiri <= batasKiri);
  bool deteksiTengah = (jarakTengah >= 2 && jarakTengah <= batasTengah);
  bool deteksiKanan  = (jarakKanan >= 2 && jarakKanan <= batasKanan);

  // Alarm sensor dan tombol panic berlaku di kedua mode.
  suaraAlarm(deteksiKiri, deteksiTengah, deteksiKanan, panicBuzzer);

  // Telemetri berkala dan setelah perintah MQTT diterima.
  if (commandReceived || sekarang - waktuTelemetry >= 1000) {
    kirimTelemetri();
  }

  // Diagnostik Serial Monitor setiap detik.
  if (sekarang - waktuSerial >= 1000) {
    waktuSerial = sekarang;

    Serial.println("---------------------------------");
    Serial.print("WiFi: ");
    Serial.print(statusWiFiStr(WiFi.status()));
    Serial.print(" | MQTT: ");
    Serial.println(PorchMqtt::connected() ? "CONNECTED" : "DISCONNECTED");

    Serial.print("Mode: ");
    Serial.print(systemMode);
    Serial.print(" | Target lampu: ");
    Serial.print(relayState ? "ON (MENYALA)" : "OFF (MATI)");
    Serial.print(" | Buzzer: ");
    Serial.println(buzzerActive ? "ON" : "OFF");

    Serial.print("Jarak -> Kiri: ");
    Serial.print(jarakKiri);
    Serial.print(" cm | Tengah: ");
    Serial.print(jarakTengah);
    Serial.print(" cm | Kanan: ");
    Serial.print(jarakKanan);
    Serial.println(" cm");

    Serial.print("Sensor LDR: ");
    Serial.print(nilaiLDR);
    Serial.print(" | Pin DO: ");
    Serial.print(digitalRead(LDR_DO) == HIGH ? "HIGH (Gelap)" : "LOW (Terang)");
    Serial.print(" -> Status: ");
    Serial.println(isNight ? "Malam" : "Siang");
  }
}
