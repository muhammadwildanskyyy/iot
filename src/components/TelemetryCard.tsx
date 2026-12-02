/**
 * TelemetryCard — A single sensor data display card
 *
 * Dumb component: receives all data as props, no business logic.
 */

import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface TelemetryCardProps {
  icon:        string;
  title:       string;
  value:       string;
  subtitle?:   string;
  isAlert?:    boolean;   // Red border when true (e.g., guest detected)
  alertLabel?: string;    // Optional label shown when isAlert is true
  compact?:    boolean;   // Compact layout for 3-column sensor grids
  className?:  string;
}

export const TelemetryCard: React.FC<TelemetryCardProps> = ({
  icon,
  title,
  value,
  subtitle,
  isAlert = false,
  alertLabel,
  compact = false,
  className = 'flex-1',
}) => {
  const { isDark, colors } = useTheme();

  return (
    <View
      className={`${className} rounded-2xl ${compact ? 'p-3' : 'p-4'}`}
      style={{
        backgroundColor: colors.surface,
        borderColor: isAlert ? colors.danger : colors.border,
        borderWidth: isAlert ? 2 : 1,
        shadowColor: colors.cardShadow,
        shadowOpacity: isDark ? 0.3 : 0.06,
        shadowOffset: { width: 0, height: 3 },
        shadowRadius: 8,
        elevation: isDark ? 1 : 2,
        minHeight: compact ? 108 : 115,
      }}
    >
      {/* Top row: Icon + optional Alert badge */}
      <View className="flex-row items-start justify-between mb-2">
        <Text className={compact ? 'text-2xl' : 'text-3xl'}>{icon}</Text>
        {isAlert && alertLabel && (
          <View
            className="rounded-full px-1.5 py-0.5"
            style={{ backgroundColor: colors.dangerLight }}
          >
            <Text
              className="text-[9px] font-bold"
              style={{ color: colors.danger }}
            >
              {alertLabel}
            </Text>
          </View>
        )}
      </View>

      {/* Title */}
      <Text
        className={`${compact ? 'text-[10px]' : 'text-xs'} font-semibold uppercase tracking-wider mb-1`}
        numberOfLines={1}
        style={{ color: colors.textSecondary }}
      >
        {title}
      </Text>

      {/* Value */}
      <Text
        className={`${compact ? 'text-lg' : 'text-2xl'} font-black`}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ color: isAlert ? colors.danger : colors.textPrimary }}
      >
        {value}
      </Text>

      {/* Subtitle */}
      {subtitle && (
        <Text
          className={`${compact ? 'text-[10px]' : 'text-xs'} mt-1 font-medium`}
          numberOfLines={1}
          style={{ color: colors.textMuted }}
        >
          {subtitle}
        </Text>
      )}
    </View>
  );
};
