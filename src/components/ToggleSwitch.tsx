/**
 * ToggleSwitch — Labeled toggle with on/off styling
 *
 * Dumb component: receives state and callback as props.
 */

import React from 'react';
import { View, Text, Switch } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface ToggleSwitchProps {
  label:    string;
  value:    boolean;
  onToggle: (value: boolean) => void;
  disabled?: boolean;
  hint?:    string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  label,
  value,
  onToggle,
  disabled = false,
  hint,
}) => {
  const { colors } = useTheme();

  return (
    <View
      className="flex-row items-center justify-between py-3.5 px-4 rounded-xl"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
      }}
    >
      {/* Label + hint */}
      <View className="flex-1 mr-4">
        <Text
          className="text-sm font-semibold"
          style={{ color: disabled ? colors.textMuted : colors.textPrimary }}
        >
          {label}
        </Text>
        {hint && (
          <Text
            className="text-xs mt-0.5"
            style={{ color: colors.textMuted }}
          >
            {hint}
          </Text>
        )}
      </View>

      {/* Switch */}
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onToggle}
        disabled={disabled}
        trackColor={{ false: colors.border, true: colors.accentDark }}
        thumbColor={value ? colors.accent : colors.textMuted}
        ios_backgroundColor={colors.border}
      />
    </View>
  );
};
