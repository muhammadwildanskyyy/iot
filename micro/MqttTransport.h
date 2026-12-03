#pragma once

#include <stddef.h>
#include <stdint.h>

namespace PorchMqtt {
constexpr size_t maxTelemetryBytes = 512;

enum class Topic : uint8_t { Command, Config };

struct Message {
  Topic topic;
  unsigned int length;
  uint8_t payload[384];
};

void begin();
bool connected();
bool receive(Message& message);
void publish(const char* payload, size_t length);
}  // namespace PorchMqtt
