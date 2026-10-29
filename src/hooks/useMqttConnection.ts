/**
 * useMqttConnection — MQTT lifecycle hook
 *
 * Bootstraps the MQTT connection on mount and tears it down on unmount.
 * Should be called ONCE in the root component tree (e.g., inside _layout.tsx
 * via <MqttProvider>).
 */

import { useEffect } from 'react';
import { bootstrapMqttService, teardownMqttService } from '@/store/porchStore';

export function useMqttConnection(): void {
  useEffect(() => {
    bootstrapMqttService();
    return () => {
      teardownMqttService();
    };
  }, []);
}
