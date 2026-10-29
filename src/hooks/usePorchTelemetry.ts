/**
 * usePorchTelemetry — Read-only telemetry data hook
 *
 * Provides the UI with:
 *  - Live telemetry values from the Zustand store
 *  - Derived flags (isGuestNearFront, isGuestNearSide, isConnected, etc.)
 *  - Formatted display strings
 *
 * The UI imports this hook; it never imports the store or service directly.
 */

import { useState, useEffect } from 'react';
import { usePorchStore } from '@/store/porchStore';
import { GUEST_ALERT_THRESHOLD_CM } from '@/constants';
import type { MqttConnectionStatus, PorchTelemetry, SystemMode } from '@/types';

export interface PorchTelemetryHook {
  // Raw telemetry
  telemetry: PorchTelemetry;

  // Derived booleans
  isConnected:      boolean;
  isDeviceOnline:   boolean;
  isGuestNearFront: boolean;
  isGuestNearSide:  boolean;
  isNight:          boolean;

  // Connection
  connectionStatus: MqttConnectionStatus;
  errorMessage:     string | null;
  lastUpdated:      Date | null;

  // Formatted strings for display
  frontDistLabel: string;
  sideDistLabel:  string;
  lightLabel:     string;
  modeLabel:      string;
  alertLabel:     string;
  envIcon:        string;
  envLabel:       string;
  envSubtitle:    string;
}

export function usePorchTelemetry(): PorchTelemetryHook {
  const connectionStatus = usePorchStore((s) => s.connectionStatus);
  const errorMessage     = usePorchStore((s) => s.errorMessage);
  const telemetry        = usePorchStore((s) => s.telemetry);
  const lastUpdated      = usePorchStore((s) => s.lastUpdated);

  // CRITICAL: Use savedConfig (confirmed/persisted), NOT pendingConfig (un-saved slider draft)
  const savedConfig      = usePorchStore((s) => s.savedConfig);
  const thresholdDist    = savedConfig?.threshold_dist ?? GUEST_ALERT_THRESHOLD_CM;

  const isConnected      = connectionStatus === 'connected';

  // Tick every second to detect if telemetry stops arriving from ESP32
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Device is considered online if connected to broker AND telemetry was received in the last 3.5 seconds
  const isDeviceOnline = Boolean(
    isConnected && lastUpdated && (now - lastUpdated.getTime()) < 3500
  );

  const frontDist        = telemetry?.dist_front ?? -1;
  const sideDist         = telemetry?.dist_side ?? -1;

  // Guest alert triggers only if distance is positive, valid, and within threshold
  const isGuestNearFront = frontDist > 0 && frontDist <= thresholdDist;
  const isGuestNearSide  = sideDist > 0 && sideDist <= thresholdDist;

  const isNight          = Boolean(telemetry?.is_night);

  const frontDistLabel = frontDist > 0 && frontDist < 999 ? `${frontDist} cm` : 'Clear (> 2m)';
  const sideDistLabel  = sideDist > 0 && sideDist < 999 ? `${sideDist} cm` : 'Clear (> 2m)';
  const lightLabel     = `${telemetry?.light_val ?? 0}`;
  const modeLabel      = telemetry?.mode ?? 'AUTO';
  const alertLabel     = 'GUEST!';
  const envIcon        = isNight ? '🌙' : '☀️';
  const envLabel       = isNight ? 'Night' : 'Day';
  const envSubtitle    = `LDR: ${telemetry?.light_val ?? 0} (Batas: ${savedConfig?.threshold_light ?? 400})`;

  return {
    telemetry,
    isConnected,
    isDeviceOnline,
    isGuestNearFront,
    isGuestNearSide,
    connectionStatus,
    errorMessage,
    lastUpdated,
    frontDistLabel,
    sideDistLabel,
    lightLabel,
    modeLabel,
    alertLabel,
    isNight,
    envIcon,
    envLabel,
    envSubtitle,
  };
}
