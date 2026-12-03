import type { MqttConfig, PorchConfig, PorchTelemetry } from '@/types';

export const SMARTPORCH_LAPTOP_TEST = process.env.EXPO_PUBLIC_SMARTPORCH_LAPTOP_TEST === '1';
export const SMARTPORCH_DEMO = !SMARTPORCH_LAPTOP_TEST && process.env.EXPO_PUBLIC_SMARTPORCH_DEMO === '1';

// ─────────────────────────────────────────────────────────────────────────────
// MQTT Broker credentials — replace with your real Cloud MQTT credentials
// ─────────────────────────────────────────────────────────────────────────────
export const MQTT_CONFIG: MqttConfig = {
  brokerUrl: SMARTPORCH_LAPTOP_TEST ? '127.0.0.1' : 'broker.hivemq.com',
  port: SMARTPORCH_LAPTOP_TEST ? 8092 : 8884,
  clientId: `smartporch_${Math.random().toString(16).slice(2, 8)}`,
  username: '',                    // Your MQTT username
  password: '',                    // Your MQTT password
  useSSL: !SMARTPORCH_LAPTOP_TEST,
};

// ─────────────────────────────────────────────────────────────────────────────
// MQTT Topics
// ─────────────────────────────────────────────────────────────────────────────
export const TOPICS = {
  TELEMETRY: 'ardan/porch/telemetry',
  COMMAND:   'ardan/porch/command',
  CONFIG:    'ardan/porch/config',
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// Default / dummy telemetry data — used as initial store state
// Lets you preview the UI without a live MQTT connection.
// ─────────────────────────────────────────────────────────────────────────────
export const DEFAULT_TELEMETRY: PorchTelemetry = {
  dist_left:   120,
  dist_center: 45,
  dist_right:  140,
  dist_front:  45,
  dist_side:   120,
  light_val:   800,
  is_night:    true,
  mode:        'AUTO',
  relay_on:    true,
  buzzer_on:   false,
};

// ─────────────────────────────────────────────────────────────────────────────
// Default calibration thresholds
// ─────────────────────────────────────────────────────────────────────────────
export const DEFAULT_CONFIG: PorchConfig = {
  threshold_dist:  60,
  threshold_light: 400,
};

// ─────────────────────────────────────────────────────────────────────────────
// Slider ranges (used in SettingsScreen)
// ─────────────────────────────────────────────────────────────────────────────
export const SLIDER_RANGES = {
  DIST:  { min: 10,  max: 200  },
  LIGHT: { min: 0,   max: 1023 },
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// Guest proximity alert threshold (visual indicator on card)
// ─────────────────────────────────────────────────────────────────────────────
export const GUEST_ALERT_THRESHOLD_CM = 60;
