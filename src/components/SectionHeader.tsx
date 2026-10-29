/**
 * SectionHeader — Consistent section label across screens
 */

import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface SectionHeaderProps {
  title: string;
  icon?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, icon }) => {
  const { colors } = useTheme();

  return (
    <View className="flex-row items-center gap-x-2 mb-3">
      {icon && <Text className="text-base">{icon}</Text>}
      <Text
        className="text-xs font-bold uppercase tracking-widest"
        style={{ color: colors.textSecondary }}
      >
        {title}
      </Text>
      <View
        className="flex-1 h-px ml-2"
        style={{ backgroundColor: colors.border }}
      />
    </View>
  );
};
