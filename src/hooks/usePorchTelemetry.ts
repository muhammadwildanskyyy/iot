/**
 * usePorchTelemetry — Read-only telemetry data hook
 *
 * Provides the UI with:
 *  - Live telemetry values from the Zustand store
 *  - Derived flags (isGuestNearLeft, isGuestNearCenter, isGuestNearRight, isConnected, etc.)
 *  - Formatted display strings
 *
 * The UI imports this hook; it never imports the store or service directly.
 */

import { useState, useEffect } from 'react';
import { usePorchStore } from '@/store/porchStore';
import { GUEST_ALERT_THRESHOLD_CM } from '@/constants';
import type { MqttConnectionStatus, PorchTelemetry } from '@/types';

export interface PorchTelemetryHook {
  // Raw telemetry
  telemetry: PorchTelemetry;

  // Derived booleans
  isConnected:       boolean;
  isDeviceOnline:    boolean;
  isGuestNearLeft:   boolean;
  isGuestNearCenter: boolean;
  isGuestNearRight:  boolean;
  isAnyGuestNear:    boolean;
  isNight:           boolean;

  // Connection
  connectionStatus: MqttConnectionStatus;
  errorMessage:     string | null;
  lastUpdated:      Date | null;

  // Formatted strings for display
  leftDistLabel:    string;
  centerDistLabel:  string;
  rightDistLabel:   string;
  detectedZones:    string[];
  lightLabel:       string;
  modeLabel:        string;
  alertLabel:       string;
  envIcon:          string;
  envLabel:         string;
  envSubtitle:      string;
}

function formatDistanceLabel(distance: number): string {
  return distance >= 0 && distance < 999 ? `${distance} cm` : 'Clear';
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

  const leftDist   = telemetry?.dist_left ?? -1;
  const centerDist = telemetry?.dist_center ?? telemetry?.dist_front ?? -1;
  const rightDist  = telemetry?.dist_right ?? -1;

  // Match ESP32 firmware detection rule: valid distance >= 2 cm and within threshold
  const isGuestNearLeft   = leftDist >= 2 && leftDist <= thresholdDist;
  const isGuestNearCenter = centerDist >= 2 && centerDist <= thresholdDist;
  const isGuestNearRight  = rightDist >= 2 && rightDist <= thresholdDist;
  const isAnyGuestNear    = isGuestNearLeft || isGuestNearCenter || isGuestNearRight;

  const detectedZones: string[] = [];
  if (isGuestNearLeft)   detectedZones.push('Left');
  if (isGuestNearCenter) detectedZones.push('Center');
  if (isGuestNearRight)  detectedZones.push('Right');

  const isNight          = Boolean(telemetry?.is_night);

  const leftDistLabel    = formatDistanceLabel(leftDist);
  const centerDistLabel  = formatDistanceLabel(centerDist);
  const rightDistLabel   = formatDistanceLabel(rightDist);
  const lightLabel       = `${telemetry?.light_val ?? 0}`;
  const modeLabel        = telemetry?.mode ?? 'AUTO';
  const alertLabel       = 'GUEST!';
  const envIcon          = isNight ? '🌙' : '☀️';
  const envLabel         = isNight ? 'Night' : 'Day';
  const envSubtitle      = `LDR: ${telemetry?.light_val ?? 0} (Batas: ${savedConfig?.threshold_light ?? 400})`;

  return {
    telemetry,
    isConnected,
    isDeviceOnline,
    isGuestNearLeft,
    isGuestNearCenter,
    isGuestNearRight,
    isAnyGuestNear,
    connectionStatus,
    errorMessage,
    lastUpdated,
    leftDistLabel,
    centerDistLabel,
    rightDistLabel,
    detectedZones,
    lightLabel,
    modeLabel,
    alertLabel,
    isNight,
    envIcon,
    envLabel,
    envSubtitle,
  };
}
