#include "WizController.h"

#include <cctype>
#include <cstring>

namespace {
constexpr uint16_t kPort = 38899;
constexpr uint32_t kResponseTimeout = 800;
constexpr uint32_t kReceiveInterval = 10;
constexpr uint32_t kRetryInterval = 750;
constexpr uint32_t kVerifyDelay = 150;
constexpr uint32_t kPollInterval = 5000;
constexpr uint32_t kDiscoveryInterval = 5000;
constexpr uint32_t kRegistrationGrace = 500;
constexpr uint32_t kDiscoveryWindow = 1200;
constexpr uint32_t kRetryCooldown = 20000;
constexpr uint8_t kMaxMisses = 2;
constexpr uint8_t kMaxApplyAttempts = 3;
constexpr char kGetPilot[] = R"({"method":"getPilot","params":{}})";

bool reached(uint32_t now, uint32_t deadline) {
  return static_cast<int32_t>(now - deadline) >= 0;
}

bool normalizeMac(const char *input, char (&mac)[13]) {
  if (input == nullptr) return false;

  size_t length = 0;
  for (; *input != '\0'; ++input) {
    if (*input == ':' || *input == '-') continue;
    const unsigned char ch = static_cast<unsigned char>(*input);
    if (!std::isxdigit(ch) || length == 12) return false;
    mac[length++] = static_cast<char>(std::tolower(ch));
  }
  mac[length] = '\0';
  return length == 12;
}

bool matchesValue(JsonVariantConst value, int expected) {
  return value.is<int>() && value.as<int>() == expected;
}
}  // namespace

void WizController::begin(const WizLampConfig *config, size_t count) {
  resetNetwork(millis());
  localIp_ = IPAddress();
  subnet_ = IPAddress();
  count_ = 0;
  for (size_t i = 0; i < count && count_ < kMaxLamps; ++i) {
    if (config[i].mac == nullptr || config[i].mac[0] == '\0') continue;

    Lamp lamp;
    if (!normalizeMac(config[i].mac, lamp.mac)) {
      Serial.printf("[WiZ] Ignoring invalid MAC in lamp slot %u\n", static_cast<unsigned>(i + 1));
      continue;
    }
    if (count_ == 1 && strcmp(lamp.mac, lamps_[0].mac) == 0) {
      Serial.printf("[WiZ] Ignoring duplicate lamp MAC %s\n", lamp.mac);
      continue;
    }
    lamp.fallback = config[i].fallback;
    lamps_[count_++] = lamp;
  }
  Serial.printf("[WiZ] Configured lamps: %u\n", static_cast<unsigned>(count_));
}

void WizController::setDesired(const WizDesiredState &state) {
  if (state.on == desired_.on && state.brightness == desired_.brightness && state.colorMode == desired_.colorMode &&
      state.red == desired_.red && state.green == desired_.green && state.blue == desired_.blue &&
      state.temperature == desired_.temperature) return;

  desired_ = state;
  desiredChanged_ = true;
}

size_t WizController::lampCount() const {
  return count_;
}

bool WizController::isOnline(size_t index) const {
  return index < count_ && lamps_[index].online;
}

bool WizController::hasActualState(size_t index) const {
  return isOnline(index);
}

bool WizController::actualOn(size_t index) const {
  return isOnline(index) && lamps_[index].actualOn;
}

void WizController::resetNetwork(uint32_t now) {
  if (bound_) udp_.stop();
  if (discoveryBound_) discoveryUdp_.stop();
  bound_ = false;
  discoveryBound_ = false;
  pilotDiscoveryPending_ = false;
  nextBind_ = now;
  for (size_t i = 0; i < count_; ++i) {
    Lamp &lamp = lamps_[i];
    if (lamp.online) Serial.printf("[WiZ] %s offline (network changed)\n", lamp.mac);
    lamp.address = IPAddress();
    lamp.phase = Phase::Idle;
    lamp.nextAction = now;
    lamp.applyAfter = now;
    lamp.misses = 0;
    lamp.attempts = 0;
    lamp.online = false;
  }
}

bool WizController::isPeer(IPAddress ip) const {
  if (ip == IPAddress() || ip == localIp_ || ip == broadcast_) return false;

  bool networkAddress = true;
  for (size_t i = 0; i < 4; ++i) {
    if ((ip[i] & subnet_[i]) != (localIp_[i] & subnet_[i])) return false;
    if ((ip[i] & static_cast<uint8_t>(~subnet_[i])) != 0) networkAddress = false;
  }
  return !networkAddress;
}

void WizController::loop(bool wifiConnected, IPAddress localIp, IPAddress subnet, uint32_t now) {
  if (count_ == 0) return;
  if (!wifiConnected || localIp == IPAddress() || subnet == IPAddress()) {
    if (localIp_ != IPAddress()) {
      resetNetwork(now);
      localIp_ = IPAddress();
    }
    return;
  }

  if (localIp_ != localIp || subnet_ != subnet) {
    resetNetwork(now);
    localIp_ = localIp;
    subnet_ = subnet;
    for (size_t i = 0; i < 4; ++i) {
      broadcast_[i] = localIp_[i] | static_cast<uint8_t>(~subnet_[i]);
    }
  }
  if (!bound_) {
    if (!reached(now, nextBind_)) return;
    // Keep discovery replies away from unicast status and verification traffic.
    if (!udp_.begin(0)) {
      Serial.println("[WiZ] Control UDP bind failed; retrying");
      nextBind_ = now + kDiscoveryInterval;
      return;
    }
    bound_ = true;
    nextReceive_ = now;
    boundAt_ = now;
    lastDiscovery_ = now - kDiscoveryInterval;
  }

  if (desiredChanged_) {
    for (size_t i = 0; i < count_; ++i) {
      Lamp &lamp = lamps_[i];
      lamp.attempts = 0;
      lamp.applyAfter = now;
      if (lamp.online && lamp.phase == Phase::Idle) lamp.nextAction = now;
    }
    desiredChanged_ = false;
  }

  if (reached(now, nextReceive_)) {
    nextReceive_ = now + kReceiveInterval;
    if (discoveryBound_) receive(discoveryUdp_, true, now);
    receive(udp_, false, now);
  }
  for (size_t i = 0; i < count_; ++i) {
    const Lamp &lamp = lamps_[i];
    if (lamp.online) continue;
    const uint32_t sinceDiscovery = now - lastDiscovery_;
    if (sinceDiscovery >= kDiscoveryInterval) {
      discover(now);
      break;
    }
    if (pilotDiscoveryPending_ && sinceDiscovery >= kRegistrationGrace && sinceDiscovery < kDiscoveryWindow &&
        (lamp.address == IPAddress() || lamp.address == lamp.fallback)) {
      pilotDiscoveryPending_ = false;
      if (send(discoveryUdp_, broadcast_, kGetPilot, sizeof(kGetPilot) - 1)) {
        Serial.printf("[WiZ] Backup getPilot discovery to %s\n", broadcast_.toString().c_str());
      } else {
        Serial.println("[WiZ] Backup getPilot discovery failed");
      }
      break;
    }
  }
  for (size_t i = 0; i < count_; ++i) {
    serviceLamp(lamps_[i], now);
  }
}

bool WizController::send(WiFiUDP &transport, IPAddress ip, const char *payload, size_t length) {
  if (!transport.beginPacket(ip, kPort)) return false;
  if (transport.write(reinterpret_cast<const uint8_t *>(payload), length) != length) return false;
  return transport.endPacket() == 1;
}

void WizController::discover(uint32_t now) {
  lastDiscovery_ = now;
  if (broadcast_ == localIp_) return;
  if (!discoveryBound_) {
    discoveryBound_ = discoveryUdp_.begin(kPort);
    if (!discoveryBound_) {
      Serial.println("[WiZ] Discovery UDP bind failed; manual fallback remains available");
      return;
    }
  }
  pilotDiscoveryPending_ = true;

  // WiZ discovery uses a registration query with register=false and a placeholder identity.
  char packet[160];
  const int length = snprintf(packet, sizeof(packet),
      R"({"method":"registration","params":{"phoneMac":"AAAAAAAAAAAA","register":false,"phoneIp":"%s","id":"1"}})",
      localIp_.toString().c_str());
  if (length > 0 && static_cast<size_t>(length) < sizeof(packet) &&
      send(discoveryUdp_, broadcast_, packet, length)) {
    Serial.printf("[WiZ] Discovery broadcast to %s\n", broadcast_.toString().c_str());
  } else {
    Serial.println("[WiZ] Discovery broadcast failed");
  }
}

void WizController::receive(WiFiUDP &transport, bool fromDiscovery, uint32_t now) {
  // Bound work so ultrasonic ranging and the buzzer stay responsive during broadcasts.
  for (uint8_t packet = 0; packet < 4; ++packet) {
    const int packetSize = transport.parsePacket();
    if (packetSize <= 0) return;

    const IPAddress source = transport.remoteIP();
    const uint16_t port = transport.remotePort();
    uint8_t buffer[512];
    const int length = transport.read(buffer, sizeof(buffer));
    if (packetSize > static_cast<int>(sizeof(buffer))) {
      while (transport.available() > 0 && transport.read(buffer, sizeof(buffer)) > 0) {}
      continue;
    }
    if (length != packetSize || port != kPort || !isPeer(source)) continue;

    JsonDocument response;
    if (deserializeJson(response, buffer, length, DeserializationOption::NestingLimit(5))) continue;

    const char *method = response["method"] | "";
    const JsonObjectConst result = response["result"].as<JsonObjectConst>();
    const bool registration = strcmp(method, "registration") == 0;
    const bool pilot = strcmp(method, "getPilot") == 0 && result["state"].is<bool>();
    char mac[13];
    const bool hasMac = normalizeMac(result["mac"].as<const char *>(), mac);
    for (size_t i = 0; i < count_; ++i) {
      Lamp &lamp = lamps_[i];
      const bool matchingMac = hasMac && strcmp(lamp.mac, mac) == 0;
      if (fromDiscovery) {
        if ((!registration && !pilot) || now - lastDiscovery_ >= kDiscoveryWindow ||
            !matchingMac || lamp.address == source) continue;
        lamp.address = source;
        lamp.phase = Phase::Idle;
        lamp.nextAction = now;
        lamp.applyAfter = now;
        lamp.online = false;
        lamp.attempts = 0;
        lamp.misses = 0;
        Serial.printf("[WiZ] Found %s at %s; checking status\n", lamp.mac, source.toString().c_str());
        break;
      }
      if (lamp.address != source || reached(now, lamp.nextAction)) continue;
      if (pilot && matchingMac &&
          (lamp.phase == Phase::AwaitProbe || lamp.phase == Phase::AwaitVerify)) {
        handlePilot(lamp, result, now);
        break;
      }
      if (strcmp(method, "setPilot") == 0 && lamp.phase == Phase::AwaitSet &&
          (result["mac"].isNull() || matchingMac)) {
        if (!result["success"].is<bool>() || !result["success"].as<bool>() || !response["error"].isNull()) {
          Serial.printf("[WiZ] %s setPilot reply did not confirm success\n", lamp.mac);
        }
        lamp.phase = Phase::VerifyDelay;
        lamp.nextAction = now + kVerifyDelay;
        break;
      }
    }
  }
}

void WizController::serviceLamp(Lamp &lamp, uint32_t now) {
  if (!reached(now, lamp.nextAction)) return;

  switch (lamp.phase) {
    case Phase::AwaitProbe:
    case Phase::AwaitVerify:
      statusMissed(lamp, now);
      return;
    case Phase::AwaitSet:
      // A lost acknowledgment does not tell us whether the bulb applied the command.
      Serial.printf("[WiZ] %s setPilot timed out; checking actual state\n", lamp.mac);
      lamp.phase = Phase::VerifyDelay;
      break;
    case Phase::Idle:
    case Phase::VerifyDelay:
      break;
  }

  if (lamp.address == IPAddress()) {
    if (now - boundAt_ < kDiscoveryWindow || !isPeer(lamp.fallback)) return;
    lamp.address = lamp.fallback;
    Serial.printf("[WiZ] Checking fallback %s for %s\n", lamp.address.toString().c_str(), lamp.mac);
  }

  if (!send(udp_, lamp.address, kGetPilot, sizeof(kGetPilot) - 1)) {
    statusMissed(lamp, now);
    return;
  }
  lamp.phase = (lamp.phase == Phase::VerifyDelay) ? Phase::AwaitVerify : Phase::AwaitProbe;
  lamp.nextAction = now + kResponseTimeout;
}

void WizController::statusMissed(Lamp &lamp, uint32_t now) {
  Serial.printf("[WiZ] %s no valid getPilot response from %s\n", lamp.mac, lamp.address.toString().c_str());
  lamp.phase = Phase::Idle;
  lamp.nextAction = now + kRetryInterval;
  if (++lamp.misses < kMaxMisses) return;

  if (lamp.online) Serial.printf("[WiZ] %s offline; resuming discovery\n", lamp.mac);
  lamp.online = false;
  lamp.address = IPAddress();
  lamp.nextAction = now + kDiscoveryInterval;
  lamp.applyAfter = now;
  lamp.attempts = 0;
  lamp.misses = 0;
}

void WizController::handlePilot(Lamp &lamp, JsonObjectConst result, uint32_t now) {
  if (!lamp.online) Serial.printf("[WiZ] %s online at %s\n", lamp.mac, lamp.address.toString().c_str());
  lamp.online = true;
  lamp.misses = 0;
  lamp.actualOn = result["state"].as<bool>();

  const bool verifying = lamp.phase == Phase::AwaitVerify;
  lamp.phase = Phase::Idle;
  lamp.nextAction = now + kPollInterval;
  if (matchesDesired(result)) {
    lamp.attempts = 0;
    lamp.applyAfter = now;
    return;
  }

  if (!reached(now, lamp.applyAfter)) {
    if (reached(lamp.nextAction, lamp.applyAfter)) lamp.nextAction = lamp.applyAfter;
    if (verifying && lamp.attempts == kMaxApplyAttempts) {
      Serial.printf("[WiZ] %s desired state still differs after retries; cooling down\n", lamp.mac);
    }
    return;
  }
  if (verifying) {
    // A new write is always preceded by its own getPilot from the chosen address.
    lamp.nextAction = now;
    return;
  }
  sendDesired(lamp, now);
}

bool WizController::matchesDesired(JsonObjectConst result) const {
  if (result["state"].as<bool>() != desired_.on) return false;
  if (!desired_.on) return true;

  if (desired_.brightness && !matchesValue(result["dimming"], desired_.brightness)) return false;
  if (desired_.colorMode == WizColorMode::Rgb) {
    return matchesValue(result["r"], desired_.red) && matchesValue(result["g"], desired_.green) &&
        matchesValue(result["b"], desired_.blue);
  }
  if (desired_.colorMode == WizColorMode::Temperature) {
    return matchesValue(result["temp"], desired_.temperature);
  }
  return true;
}

void WizController::sendDesired(Lamp &lamp, uint32_t now) {
  if (lamp.attempts >= kMaxApplyAttempts) lamp.attempts = 0;
  ++lamp.attempts;
  lamp.applyAfter = now + (lamp.attempts == kMaxApplyAttempts ? kRetryCooldown : kRetryInterval);

  JsonDocument request;
  request["method"] = "setPilot";
  JsonObject params = request["params"].to<JsonObject>();
  params["state"] = desired_.on;
  if (desired_.on) {
    if (desired_.brightness) params["dimming"] = desired_.brightness;
    if (desired_.colorMode == WizColorMode::Rgb) {
      params["r"] = desired_.red;
      params["g"] = desired_.green;
      params["b"] = desired_.blue;
    } else if (desired_.colorMode == WizColorMode::Temperature) {
      params["temp"] = desired_.temperature;
    }
  }

  char packet[128];
  const size_t length = serializeJson(request, packet, sizeof(packet));
  if (length != 0 && length < sizeof(packet) && send(udp_, lamp.address, packet, length)) {
    lamp.phase = Phase::AwaitSet;
    lamp.nextAction = now + kResponseTimeout;
    return;
  }
  Serial.printf("[WiZ] %s could not send setPilot\n", lamp.mac);
  lamp.phase = Phase::VerifyDelay;
  lamp.nextAction = now + kVerifyDelay;
}
