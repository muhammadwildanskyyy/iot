/**
 * usePorchControls — Command / write hook
 *
 * Provides the UI with action callbacks for sending MQTT commands.
 * Internally reads the current telemetry mode to enforce AUTO/MANUAL rules.
 *
 * Rules enforced here (business logic stays OUT of components):
 *  - The relay command switches to MANUAL when sent from AUTO
 *  - Mode toggle always works
 *  - Buzzer (panic) commands are always available
 */

import { useCallback } from 'react';
import { setDemoScene, usePorchStore } from '@/store/porchStore';
import type { LampSettings, SystemMode } from '@/types';

export interface PorchControlsHook {
  // Current mode
  currentMode: SystemMode;
  relayOn:     boolean;
  buzzerOn:    boolean;

  // Derived flags
  isRelayControllable: boolean;

  // Actions
  setMode:        (mode: SystemMode) => void;
  toggleRelay:    (nextVal?: boolean) => void;
  setLampSettings: (settings: LampSettings) => void;
  setDemoScene: typeof setDemoScene;
  pressPanic:     () => void;   // buzzer ON (onPressIn)
  releasePanic:   () => void;   // buzzer OFF (onPressOut)
}

export function usePorchControls(): PorchControlsHook {
  const publishCommand = usePorchStore((s) => s.publishCommand);
  const mode           = usePorchStore((s) => s.telemetry.mode);
  const relayOn        = usePorchStore((s) => s.telemetry.relay_on);
  const buzzerOn       = usePorchStore((s) => s.telemetry.buzzer_on);

  // In AUTO mode the ESP32 controls the light until a manual command arrives.
  const isRelayControllable = mode === 'MANUAL';

  const setMode = useCallback((newMode: SystemMode) => {
    publishCommand({ mode: newMode });
  }, [publishCommand]);

  const toggleRelay = useCallback((nextVal?: boolean) => {
    const targetState = typeof nextVal === 'boolean' ? nextVal : !relayOn;
    if (!isRelayControllable) {
      // If user toggles light while in AUTO, automatically activate MANUAL mode too
      publishCommand({ mode: 'MANUAL', relay: targetState ? 'ON' : 'OFF' });
    } else {
      publishCommand({ relay: targetState ? 'ON' : 'OFF' });
    }
  }, [publishCommand, isRelayControllable, relayOn]);

  const setLampSettings = useCallback((settings: LampSettings) => {
    publishCommand(settings);
  }, [publishCommand]);

  const pressPanic = useCallback(() => {
    publishCommand({ buzzer: 'ON' });
  }, [publishCommand]);

  const releasePanic = useCallback(() => {
    publishCommand({ buzzer: 'OFF' });
  }, [publishCommand]);

  return {
    currentMode:         mode,
    relayOn,
    buzzerOn,
    isRelayControllable,
    setMode,
    toggleRelay,
    setLampSettings,
    setDemoScene,
    pressPanic,
    releasePanic,
  };
}
