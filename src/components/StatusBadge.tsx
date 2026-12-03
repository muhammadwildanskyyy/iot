/**
 * StatusBadge — MQTT connection status indicator
 *
 * Dumb component: receives status as a prop, renders accordingly.
 */

import React from 'react';
import { View, Text } from 'react-native';
import { SMARTPORCH_DEMO, SMARTPORCH_LAPTOP_TEST } from '@/constants';
import type { MqttConnectionStatus } from '@/types';

import { useTheme } from '@/hooks/useTheme';

interface StatusBadgeProps {
  status: MqttConnectionStatus;
  isDeviceOnline?: boolean;
  errorMessage?: string | null;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  isDeviceOnline,
  errorMessage,
}) => {
  const { colors } = useTheme();

  let dotColor = 'bg-yellow-400';
  let labelColor = 'text-yellow-500';
  let labelText = 'Connecting…';

  if (SMARTPORCH_DEMO) {
    dotColor = 'bg-emerald-500';
    labelColor = 'text-emerald-500';
    labelText = 'Simulasi';
  } else if (status === 'connected') {
    if (isDeviceOnline === true) {
      dotColor = 'bg-emerald-500';
      labelColor = 'text-emerald-500';
      labelText = SMARTPORCH_LAPTOP_TEST ? 'WiZ terhubung' : 'ESP32 Online';
    } else if (isDeviceOnline === false) {
      dotColor = 'bg-amber-400';
      labelColor = 'text-amber-500';
      labelText = SMARTPORCH_LAPTOP_TEST ? 'Menunggu WiZ' : 'ESP32 Offline';
    } else {
      dotColor = 'bg-emerald-500';
      labelColor = 'text-emerald-500';
      labelText = 'Online';
    }
  } else if (status === 'disconnected' || status === 'error') {
    dotColor = 'bg-red-500';
    labelColor = 'text-red-500';
    labelText = status === 'error' ? 'Error' : 'Offline';
  }

  return (
    <View
      className="flex-row items-center gap-x-2 rounded-full px-3 py-1.5"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
      }}
    >
      {/* Dot indicator */}
      <View className={`w-2 h-2 rounded-full ${dotColor}`} />

      {/* Label */}
      <Text className={`text-xs font-bold ${labelColor}`}>
        {labelText}
      </Text>
    </View>
  );
};
