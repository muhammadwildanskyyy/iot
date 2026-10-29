/**
 * usePorchSettings — Settings / calibration hook
 *
 * Manages local slider state and publishes config when user saves.
 */

import { useCallback } from 'react';
import { usePorchStore } from '@/store/porchStore';
import type { PorchConfig } from '@/types';

export interface PorchSettingsHook {
  pendingConfig:     PorchConfig;
  savedConfig:       PorchConfig;
  connectionStatus:  string;
  hasUnsavedChanges: boolean;

  // Actions
  updateDistThreshold:  (value: number) => void;
  updateLightThreshold: (value: number) => void;
  saveConfig:           () => Promise<void>;
  revertConfig:         () => void;
}

export function usePorchSettings(): PorchSettingsHook {
  const pendingConfig       = usePorchStore((s) => s.pendingConfig);
  const savedConfig         = usePorchStore((s) => s.savedConfig);
  const setPendingConfig    = usePorchStore((s) => s.setPendingConfig);
  const saveCalibration     = usePorchStore((s) => s.saveCalibration);
  const revertPendingConfig = usePorchStore((s) => s.revertPendingConfig);
  const connectionStatus    = usePorchStore((s) => s.connectionStatus);

  const hasUnsavedChanges =
    pendingConfig.threshold_dist !== savedConfig.threshold_dist ||
    pendingConfig.threshold_light !== savedConfig.threshold_light;

  const updateDistThreshold = useCallback(
    (value: number) => setPendingConfig({ threshold_dist: Math.round(value) }),
    [setPendingConfig],
  );

  const updateLightThreshold = useCallback(
    (value: number) => setPendingConfig({ threshold_light: Math.round(value) }),
    [setPendingConfig],
  );

  const saveConfig = useCallback(async () => {
    await saveCalibration();
  }, [saveCalibration]);

  return {
    pendingConfig,
    savedConfig,
    connectionStatus,
    hasUnsavedChanges,
    updateDistThreshold,
    updateLightThreshold,
    saveConfig,
    revertConfig: revertPendingConfig,
  };
}
