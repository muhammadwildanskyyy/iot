/**
 * porchStore.ts — Zustand Global State for Smart Porch
 *
 * Responsibilities:
 *  1. Hold MQTT connection status and live telemetry data.
 *  2. Register itself with mqttService so it receives telemetry callbacks.
 *  3. Expose publishCommand / publishConfig actions that delegate to mqttService.
 *
 * Components and hooks must NEVER import mqttService directly.
 * They interact exclusively through this store's actions.
 */

import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { mqttService } from '@/services/mqttClient';
import { porchDemo, type DemoScene } from '@/services/porchDemo';
import { DEFAULT_TELEMETRY, DEFAULT_CONFIG, SMARTPORCH_DEMO } from '@/constants';
import type {
  PorchStore,
  PorchTelemetry,
  PorchCommand,
  PorchConfig,
  MqttConnectionStatus,
  SystemMode,
} from '@/types';

// ─────────────────────────────────────────────────────────────────────────────
// Initial state & In-flight anti-jitter locks
// ─────────────────────────────────────────────────────────────────────────────

const STORAGE_KEY_CALIBRATION = 'smartporch_calibration_config_v1';
const transport = SMARTPORCH_DEMO ? porchDemo : mqttService;

const initialState = {
  connectionStatus: 'disconnected' as MqttConnectionStatus,
  errorMessage:     null,
  telemetry:        DEFAULT_TELEMETRY,   // Dummy data — UI works without broker
  savedConfig:      DEFAULT_CONFIG,      // Actively confirmed / implemented calibration
  pendingConfig:    DEFAULT_CONFIG,      // Draft calibration in Settings sliders
  lastUpdated:      null,
};

// Guard against in-flight stale telemetry packets from the network overriding user clicks
let pendingRelayLock: { target: boolean; expiry: number } | null = null;
let pendingModeLock:  { target: SystemMode; expiry: number } | null = null;

// ─────────────────────────────────────────────────────────────────────────────
// Store creation
// ─────────────────────────────────────────────────────────────────────────────

export const usePorchStore = create<PorchStore>()(
  subscribeWithSelector((set, get) => ({
    ...initialState,

    // ── Connection ──────────────────────────────────────────────────────────
    setConnectionStatus: (status: MqttConnectionStatus, error?: string) => {
      set({
        connectionStatus: status,
        errorMessage: error ?? null,
      });
    },

    // ── Telemetry ───────────────────────────────────────────────────────────
    updateTelemetry: (data: Partial<PorchTelemetry>) => {
      set((state) => {
        const nextTelemetry = {
          ...state.telemetry,
          ...data,
          // WiZ fields describe one firmware snapshot. An omitted field can
          // indicate a reboot, a different color mode, or older firmware.
          lamp_online: data.lamp_online,
          lamp_actual_on: data.lamp_actual_on,
          lamp_count: data.lamp_count,
          lamps: data.lamps,
          brightness: data.brightness,
          color: data.color,
          temperature: data.temperature,
        };
        const now = Date.now();

        // 1. Guard against relay switch jitter ("kedut-kedut")
        if (pendingRelayLock) {
          if (data.relay_on !== undefined) {
            if (data.relay_on === pendingRelayLock.target) {
              // The ESP32 accepted the desired state: release lock early.
              pendingRelayLock = null;
            } else if (now < pendingRelayLock.expiry) {
              // Stale in-flight packet with old relay status: suppress flicker
              nextTelemetry.relay_on = pendingRelayLock.target;
            } else {
              // Expiry reached without confirmation: release lock
              pendingRelayLock = null;
            }
          }
        }

        // 2. Guard against mode toggle jitter
        if (pendingModeLock) {
          if (data.mode !== undefined) {
            if (data.mode === pendingModeLock.target) {
              pendingModeLock = null;
            } else if (now < pendingModeLock.expiry) {
              nextTelemetry.mode = pendingModeLock.target;
            } else {
              pendingModeLock = null;
            }
          }
        }

        return {
          telemetry:   nextTelemetry,
          lastUpdated: new Date(),
        };
      });
    },

    // ── Publish Command ──────────────────────────────────────────────────────
    publishCommand: (cmd: PorchCommand) => {
      const now = Date.now();

      // Register anti-jitter lock for 2500ms
      if (cmd.relay !== undefined) {
        pendingRelayLock = { target: cmd.relay === 'ON', expiry: now + 2500 };
      }
      if (cmd.mode !== undefined) {
        pendingModeLock = { target: cmd.mode, expiry: now + 2500 };
      }

      // Optimistically update local telemetry so the UI responds immediately
      set((state) => {
        const nextTelemetry = { ...state.telemetry };
        if (cmd.mode !== undefined) {
          nextTelemetry.mode = cmd.mode;
        }
        if (cmd.relay !== undefined) {
          nextTelemetry.relay_on = cmd.relay === 'ON';
        }
        if (cmd.buzzer !== undefined) {
          nextTelemetry.buzzer_on = cmd.buzzer === 'ON';
        }
        return { telemetry: nextTelemetry };
      });

      const status = get().connectionStatus;
      if (status === 'connected') {
        transport.publishCommand(cmd);
      } else {
        console.warn('[PorchStore] publishCommand: updated locally (MQTT not connected:', status, ')');
      }
    },

    // ── Publish Config (Raw MQTT) ─────────────────────────────────────────────
    publishConfig: (cfg: PorchConfig) => {
      const status = get().connectionStatus;
      if (status !== 'connected') {
        console.warn('[PorchStore] publishConfig called while not connected:', status);
        return;
      }
      transport.publishConfig(cfg);
    },

    // ── Pending config local draft mutations ─────────────────────────────────
    setPendingConfig: (cfg: Partial<PorchConfig>) => {
      set((state) => ({
        pendingConfig: { ...state.pendingConfig, ...cfg },
      }));
    },

    // ── Revert draft config back to saved config ─────────────────────────────
    revertPendingConfig: () => {
      set((state) => ({
        pendingConfig: { ...state.savedConfig },
      }));
    },

    // ── Save Calibration: Save to storage, apply to system, and publish ──────
    saveCalibration: async () => {
      const configToSave = { ...get().pendingConfig };

      // 1. Instantly apply as the active savedConfig
      set({ savedConfig: configToSave });

      if (SMARTPORCH_DEMO) {
        transport.publishConfig(configToSave);
        return;
      }

      // 2. Persist to AsyncStorage so reloads remember it
      try {
        await AsyncStorage.setItem(STORAGE_KEY_CALIBRATION, JSON.stringify(configToSave));
        console.log('[PorchStore] Persisted calibration to storage:', configToSave);
      } catch (err) {
        console.warn('[PorchStore] Failed to save calibration to storage:', err);
      }

      // 3. Publish to ESP32 via MQTT
      const status = get().connectionStatus;
      if (status === 'connected') {
        transport.publishConfig(configToSave);
      } else {
        console.warn('[PorchStore] saveCalibration: Saved locally. MQTT not connected:', status);
      }
    },

    // ── Load Saved Calibration from Storage on Startup ────────────────────────
    loadSavedCalibration: async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY_CALIBRATION);
        if (stored) {
          const parsed = JSON.parse(stored) as PorchConfig;
          if (
            parsed &&
            typeof parsed.threshold_dist === 'number' &&
            typeof parsed.threshold_light === 'number'
          ) {
            set({
              savedConfig:   parsed,
              pendingConfig: parsed,
            });
            console.log('[PorchStore] Loaded persisted calibration from storage:', parsed);
          }
        }
      } catch (err) {
        console.warn('[PorchStore] Error loading persisted calibration:', err);
      }
    },

    // ── Reset ────────────────────────────────────────────────────────────────
    resetStore: () => {
      pendingRelayLock = null;
      pendingModeLock = null;
      set(initialState);
    },
  })),
);

// ─────────────────────────────────────────────────────────────────────────────
// Bootstrap: wire the MQTT service callbacks to the store
// ─────────────────────────────────────────────────────────────────────────────
export function bootstrapMqttService(): void {
  // Restore persisted calibration immediately on startup
  if (!SMARTPORCH_DEMO) usePorchStore.getState().loadSavedCalibration();

  transport.registerCallbacks(
    // onTelemetry
    (data: PorchTelemetry) => {
      usePorchStore.getState().updateTelemetry(data);
    },
    // onStatusChange
    (status: MqttConnectionStatus, errorMsg?: string) => {
      usePorchStore.getState().setConnectionStatus(status, errorMsg);
    },
  );

  transport.connect();
}

export function teardownMqttService(): void {
  transport.disconnect();
}

export function setDemoScene(scene: DemoScene): void {
  if (SMARTPORCH_DEMO) porchDemo.setScene(scene);
}
