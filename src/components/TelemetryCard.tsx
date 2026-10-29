/**
 * TelemetryCard — A single sensor data display card
 *
 * Dumb component: receives all data as props, no business logic.
 */

import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface TelemetryCardProps {
  icon:       string;
  title:      string;
  value:      string;
  subtitle?:  string;
  isAlert?:   boolean;   // Red border when true (e.g., guest detected)
  alertLabel?: string;   // Optional label shown when isAlert is true
  className?: string;
}

export const TelemetryCard: React.FC<TelemetryCardProps> = ({
  icon,
  title,
  value,
  subtitle,
  isAlert = false,
  alertLabel,
  className = 'flex-1',
}) => {
  const { isDark, colors } = useTheme();

  return (
    <View
      className={`${className} rounded-2xl p-4`}
      style={{
        backgroundColor: colors.surface,
        borderColor: isAlert ? colors.danger : colors.border,
        borderWidth: isAlert ? 2 : 1,
        shadowColor: colors.cardShadow,
        shadowOpacity: isDark ? 0.3 : 0.06,
        shadowOffset: { width: 0, height: 3 },
        shadowRadius: 8,
        elevation: isDark ? 1 : 2,
        minHeight: 115,
      }}
    >
      {/* Alert indicator */}
      {isAlert && alertLabel && (
        <View
          className="absolute top-2 right-2 rounded-full px-2 py-0.5"
          style={{ backgroundColor: colors.dangerLight }}
        >
          <Text
            className="text-[10px] font-bold"
            style={{ color: colors.danger }}
          >
            {alertLabel}
          </Text>
        </View>
      )}

      {/* Icon */}
      <Text className="text-3xl mb-2">{icon}</Text>

      {/* Title */}
      <Text
        className="text-xs font-semibold uppercase tracking-widest mb-1"
        style={{ color: colors.textSecondary }}
      >
        {title}
      </Text>

      {/* Value */}
      <Text
        className="text-2xl font-black"
        style={{ color: isAlert ? colors.danger : colors.textPrimary }}
      >
        {value}
      </Text>

      {/* Subtitle */}
      {subtitle && (
        <Text
          className="text-xs mt-1 font-medium"
          style={{ color: colors.textMuted }}
        >
          {subtitle}
        </Text>
      )}
    </View>
  );
};
