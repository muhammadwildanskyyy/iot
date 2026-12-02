// ─────────────────────────────────────────────────────────────────────────────
// MQTT Connection types
// ─────────────────────────────────────────────────────────────────────────────

export type MqttConnectionStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

export interface MqttConfig {
  brokerUrl: string;
  port: number;
  clientId: string;
  username: string;
  password: string;
  useSSL: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Telemetry — payload arriving on `ardan/porch/telemetry`
// ─────────────────────────────────────────────────────────────────────────────

export type SystemMode = 'AUTO' | 'MANUAL';

export interface PorchTelemetry {
  /** Distance from left ultrasonic sensor (cm), -1 when out of range */
  dist_left: number;
  /** Distance from center ultrasonic sensor (cm), -1 when out of range */
  dist_center: number;
  /** Distance from right ultrasonic sensor (cm), -1 when out of range */
  dist_right: number;
  /** Legacy front distance alias (cm) */
  dist_front?: number;
  /** Legacy closest side distance alias (cm) */
  dist_side?: number;
  /** Raw LDR value (0-1023) */
  light_val: number;
  /** True when LDR detects night conditions */
  is_night: boolean;
  /** Current system mode */
  mode: SystemMode;
  /** Whether the porch relay/light is currently ON */
  relay_on: boolean;
  /** Whether the buzzer is currently active */
  buzzer_on: boolean;
  /** Calibration saved on device (optional in telemetry) */
  th_dist?: number;
  th_light?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Commands — published to `ardan/porch/command`
// ─────────────────────────────────────────────────────────────────────────────

export interface PorchCommand {
  mode?: SystemMode;
  relay?: 'ON' | 'OFF';
  buzzer?: 'ON' | 'OFF';
}

// ─────────────────────────────────────────────────────────────────────────────
// Config — published to `ardan/porch/config`
// ─────────────────────────────────────────────────────────────────────────────

export interface PorchConfig {
  /** Guest detection threshold in cm */
  threshold_dist: number;
  /** Night-mode LDR threshold (0-1023) */
  threshold_light: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Zustand Store State Shape
// ─────────────────────────────────────────────────────────────────────────────

export interface PorchStoreState {
  // Connection
  connectionStatus: MqttConnectionStatus;
  errorMessage: string | null;

  // Live telemetry data
  telemetry: PorchTelemetry;

  // Confirmed / saved configuration (actively implemented)
  savedConfig: PorchConfig;

  // Local draft configuration (in Settings sliders before user clicks Save)
  pendingConfig: PorchConfig;

  // Last received timestamp
  lastUpdated: Date | null;
}

export interface PorchStoreActions {
  // Connection lifecycle
  setConnectionStatus: (status: MqttConnectionStatus, error?: string) => void;

  // Called by the MQTT service when a new telemetry payload arrives
  updateTelemetry: (data: Partial<PorchTelemetry>) => void;

  // Publish helpers — these call into the MqttService
  publishCommand: (cmd: PorchCommand) => void;
  publishConfig: (cfg: PorchConfig) => void;

  // Local UI pending config mutators
  setPendingConfig: (cfg: Partial<PorchConfig>) => void;
  revertPendingConfig: () => void;

  // Persistent save & load
  saveCalibration: () => Promise<void>;
  loadSavedCalibration: () => Promise<void>;

  // Reset
  resetStore: () => void;
}

export type PorchStore = PorchStoreState & PorchStoreActions;
