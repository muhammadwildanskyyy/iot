#pragma once

#include <ArduinoJson.h>
#include <WiFiUdp.h>

enum class WizColorMode : uint8_t { None, Rgb, Temperature };

struct WizDesiredState {
  bool on = false;
  uint8_t brightness = 0;
  WizColorMode colorMode = WizColorMode::None;
  uint8_t red = 0;
  uint8_t green = 0;
  uint8_t blue = 0;
  uint16_t temperature = 0;
};

struct WizLampConfig {
  const char *mac;
  IPAddress fallback;
};

class WizController {
 public:
  void begin(const WizLampConfig *config, size_t count);
  void setDesired(const WizDesiredState &state);
  void loop(bool wifiConnected, IPAddress localIp, IPAddress subnet, uint32_t now);

  size_t lampCount() const;
  bool isOnline(size_t index) const;
  bool hasActualState(size_t index) const;
  bool actualOn(size_t index) const;

 private:
  enum class Phase : uint8_t { Idle, AwaitProbe, AwaitSet, VerifyDelay, AwaitVerify };

  struct Lamp {
    char mac[13] = {};
    IPAddress fallback;
    IPAddress address;
    Phase phase = Phase::Idle;
    uint32_t nextAction = 0;
    uint32_t applyAfter = 0;
    uint8_t misses = 0;
    uint8_t attempts = 0;
    bool online = false;
    bool actualOn = false;
  };

  static constexpr size_t kMaxLamps = 2;
  Lamp lamps_[kMaxLamps];
  size_t count_ = 0;
  WizDesiredState desired_;
  bool desiredChanged_ = false;
  WiFiUDP udp_;
  WiFiUDP discoveryUdp_;
  bool bound_ = false;
  bool discoveryBound_ = false;
  bool pilotDiscoveryPending_ = false;
  IPAddress localIp_;
  IPAddress subnet_;
  IPAddress broadcast_;
  uint32_t nextBind_ = 0;
  uint32_t nextReceive_ = 0;
  uint32_t boundAt_ = 0;
  uint32_t lastDiscovery_ = 0;

  void resetNetwork(uint32_t now);
  bool isPeer(IPAddress ip) const;
  bool send(WiFiUDP &transport, IPAddress ip, const char *payload, size_t length);
  void discover(uint32_t now);
  void receive(WiFiUDP &transport, bool fromDiscovery, uint32_t now);
  void serviceLamp(Lamp &lamp, uint32_t now);
  void statusMissed(Lamp &lamp, uint32_t now);
  void handlePilot(Lamp &lamp, JsonObjectConst result, uint32_t now);
  bool matchesDesired(JsonObjectConst result) const;
  void sendDesired(Lamp &lamp, uint32_t now);
};
