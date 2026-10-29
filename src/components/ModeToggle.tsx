/**
 * ModeToggle — AUTO / MANUAL mode selector
 *
 * Rich interactive selector with distinct background containers,
 * active status badges, and contextual mode descriptions.
 */

import React from 'react';
import { View, Text, Pressable } from 'react-native';
import type { SystemMode } from '@/types';

import { useTheme } from '@/hooks/useTheme';

interface ModeToggleProps {
  currentMode: SystemMode;
  onSelect:    (mode: SystemMode) => void;
}

export const ModeToggle: React.FC<ModeToggleProps> = ({ currentMode, onSelect }) => {
  const { colors, isDark } = useTheme();

  const isAuto = currentMode === 'AUTO';

  return (
    <View className="gap-y-2.5">
      {/* Container Pilihan Mode dengan Card Background */}
      <View
        className="flex-row gap-x-2.5 rounded-2xl p-2 border"
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
        }}
      >
        {/* Tombol AUTO */}
        <Pressable
          onPress={() => onSelect('AUTO')}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          className="flex-1 rounded-xl p-3"
          style={({ pressed }) => ({
            backgroundColor: isAuto
              ? colors.accent
              : isDark
              ? '#1e293b'
              : '#f1f5f9',
            borderColor: isAuto ? colors.accentDark : colors.border,
            borderWidth: isAuto ? 2 : 1,
            opacity: pressed ? 0.8 : 1,
            shadowColor: isAuto ? colors.accent : 'transparent',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: isAuto ? 0.35 : 0,
            shadowRadius: 6,
            elevation: isAuto ? 4 : 0,
          })}
        >
          {/* Inner Header Tombol & Status Badge */}
          <View className="flex-row items-center justify-between mb-1.5">
            <Text style={{ fontSize: 22 }}>🤖</Text>
            <View
              className="rounded-full px-2 py-0.5"
              style={{
                backgroundColor: isAuto
                  ? 'rgba(255, 255, 255, 0.25)'
                  : 'rgba(100, 116, 139, 0.2)',
              }}
            >
              <Text
                className="text-[10px] font-black uppercase tracking-wider"
                style={{
                  color: isAuto ? '#ffffff' : colors.textMuted,
                }}
              >
                {isAuto ? '● AKTIF' : 'PILIH'}
              </Text>
            </View>
          </View>

          <Text
            className="text-base font-black"
            style={{
              color: isAuto ? '#ffffff' : colors.textPrimary,
            }}
          >
            AUTO
          </Text>
          <Text
            className="text-[11px] mt-0.5 font-medium leading-4"
            style={{
              color: isAuto ? 'rgba(255, 255, 255, 0.9)' : colors.textMuted,
            }}
          >
            Sensor LDR
          </Text>
        </Pressable>

        {/* Tombol MANUAL */}
        <Pressable
          onPress={() => onSelect('MANUAL')}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          className="flex-1 rounded-xl p-3"
          style={({ pressed }) => ({
            backgroundColor: !isAuto
              ? isDark
                ? '#4338ca'
                : '#4f46e5'
              : isDark
              ? '#1e293b'
              : '#f1f5f9',
            borderColor: !isAuto ? '#312e81' : colors.border,
            borderWidth: !isAuto ? 2 : 1,
            opacity: pressed ? 0.8 : 1,
            shadowColor: !isAuto ? '#4f46e5' : 'transparent',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: !isAuto ? 0.35 : 0,
            shadowRadius: 6,
            elevation: !isAuto ? 4 : 0,
          })}
        >
          {/* Inner Header Tombol & Status Badge */}
          <View className="flex-row items-center justify-between mb-1.5">
            <Text style={{ fontSize: 22 }}>🕹️</Text>
            <View
              className="rounded-full px-2 py-0.5"
              style={{
                backgroundColor: !isAuto
                  ? 'rgba(255, 255, 255, 0.25)'
                  : 'rgba(100, 116, 139, 0.2)',
              }}
            >
              <Text
                className="text-[10px] font-black uppercase tracking-wider"
                style={{
                  color: !isAuto ? '#ffffff' : colors.textMuted,
                }}
              >
                {!isAuto ? '● AKTIF' : 'PILIH'}
              </Text>
            </View>
          </View>

          <Text
            className="text-base font-black"
            style={{
              color: !isAuto ? '#ffffff' : colors.textPrimary,
            }}
          >
            MANUAL
          </Text>
          <Text
            className="text-[11px] mt-0.5 font-medium leading-4"
            style={{
              color: !isAuto ? 'rgba(255, 255, 255, 0.9)' : colors.textMuted,
            }}
          >
            Kontrol dari HP
          </Text>
        </Pressable>
      </View>

      {/* Deskripsi Status Mode Terpilih */}
      <View
        className="flex-row items-center gap-x-2 rounded-xl px-3 py-2 border"
        style={{
          backgroundColor: isAuto ? colors.accentLight : 'rgba(99, 102, 241, 0.12)',
          borderColor: isAuto ? colors.accent : '#6366f1',
        }}
      >
        <Text style={{ fontSize: 14 }}>{isAuto ? '🤖' : '🕹️'}</Text>
        <Text
          className="text-xs flex-1 font-semibold"
          style={{
            color: isAuto ? colors.accent : '#6366f1',
          }}
        >
          {isAuto
            ? 'Mode AUTO aktif: Lampu otomatis menyala saat gelap (LDR).'
            : 'Mode MANUAL aktif: Anda memegang kendali penuh saklar lampu.'}
        </Text>
      </View>
    </View>
  );
};
