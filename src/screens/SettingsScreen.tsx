/**
 * SettingsScreen — Tab 2: Calibration & Appearance
 *
 * Layout-only screen. All logic is in custom hooks.
 *
 * Sections:
 *  1. Header
 *  2. Appearance (Theme Mode: Light / Dark / System)
 *  3. Distance threshold slider
 *  4. Light threshold slider
 *  5. Config Preview
 *  6. Save & Calibrate button
 */

import React from 'react';
import {
  View,
  Text,
  ScrollView,
  SafeAreaView,
  Platform,
  StatusBar,
  Pressable,
  Alert,
} from 'react-native';
import Slider from '@react-native-community/slider';

// Hooks
import { usePorchSettings }  from '@/hooks/usePorchSettings';
import { usePorchTelemetry } from '@/hooks/usePorchTelemetry';
import { useTheme }          from '@/hooks/useTheme';

// Components
import { SectionHeader }  from '@/components/SectionHeader';
import { StatusBadge }    from '@/components/StatusBadge';

// Constants
import { SLIDER_RANGES } from '@/constants';
import type { MqttConnectionStatus } from '@/types';
import type { ThemeMode } from '@/constants/theme';

// ─────────────────────────────────────────────────────────────────────────────

const SettingsScreen: React.FC = () => {
  const { colors, themeMode, setThemeMode } = useTheme();
  const { isDeviceOnline } = usePorchTelemetry();

  const {
    pendingConfig,
    savedConfig,
    connectionStatus,
    hasUnsavedChanges,
    updateDistThreshold,
    updateLightThreshold,
    saveConfig,
    revertConfig,
  } = usePorchSettings();

  const handleSave = async () => {
    await saveConfig();
    if (connectionStatus !== 'connected') {
      Alert.alert(
        '💾 Tersimpan di Perangkat',
        'Kalibrasi berhasil disimpan di memori aplikasi. Kalibrasi akan langsung dikirim ke ESP32 begitu MQTT terhubung.',
      );
      return;
    }
    if (!isDeviceOnline) {
      Alert.alert(
        '✅ Disimpan ke Cloud',
        'Konfigurasi berhasil disimpan dan dipublish ke broker MQTT. ESP32 akan langsung menerapkannya saat online.',
      );
    } else {
      Alert.alert('✅ Kalibrasi Diterapkan', 'Konfigurasi berhasil disimpan dan langsung aktif di ESP32.');
    }
  };

  const themeOptions: { mode: ThemeMode; label: string; icon: string }[] = [
    { mode: 'dark',   label: 'Dark',   icon: '🌙' },
    { mode: 'light',  label: 'Light',  icon: '☀️' },
    { mode: 'system', label: 'System', icon: '📱' },
  ];

  return (
    <SafeAreaView
      className="flex-1"
      style={{
        backgroundColor: colors.background,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
      }}
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 pb-12"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ─────────────────────────────────────────────────────── */}
        <View className="flex-row items-center justify-between pt-4 pb-6">
          <View>
            <Text
              className="text-2xl font-black"
              style={{ color: colors.textPrimary }}
            >
              Settings
            </Text>
            <Text
              className="text-xs mt-0.5"
              style={{ color: colors.textMuted }}
            >
              Preferences & Sensor Calibration
            </Text>
          </View>
          <StatusBadge
            status={connectionStatus as MqttConnectionStatus}
            isDeviceOnline={isDeviceOnline}
          />
        </View>

        {/* ── Appearance Section ───────────────────────────────────────────── */}
        <SectionHeader title="Appearance" icon="🎨" />

        <View
          className="rounded-2xl p-4 mb-6 border"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
        >
          <Text
            className="text-sm font-semibold mb-1"
            style={{ color: colors.textPrimary }}
          >
            App Theme
          </Text>
          <Text
            className="text-xs mb-3.5"
            style={{ color: colors.textMuted }}
          >
            Choose between Dark Mode, Light Mode, or follow your System settings.
          </Text>

          {/* Theme selector pills */}
          <View
            className="flex-row gap-x-2 rounded-xl p-1.5 border"
            style={{
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.border,
            }}
          >
            {themeOptions.map(({ mode, label, icon }) => {
              const isActive = themeMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setThemeMode(mode)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  className="flex-1 flex-row items-center justify-center py-2.5 rounded-lg gap-x-1.5"
                  style={({ pressed }) => ({
                    backgroundColor: isActive
                      ? colors.accent
                      : pressed
                      ? colors.borderLight
                      : 'transparent',
                  })}
                >
                  <Text style={{ fontSize: 13 }}>{icon}</Text>
                  <Text
                    className="text-xs font-bold"
                    style={{
                      color: isActive ? '#ffffff' : colors.textSecondary,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* ── Info Card ────────────────────────────────────────────────────── */}
        <View
          className="rounded-2xl p-4 mb-6 border"
          style={{
            backgroundColor: colors.accentLight,
            borderColor: colors.accent,
          }}
        >
          <Text
            className="text-xs font-bold mb-1"
            style={{ color: colors.accent }}
          >
            ℹ️  Cara Kerja Kalibrasi & Mode Keamanan
          </Text>
          <Text
            className="text-xs leading-5"
            style={{ color: colors.textSecondary }}
          >
            Ambang batas ini dikirim ke ESP32 via MQTT. Saat status "Ada Orang" (HOME), jarak terdeteksi dianggap sebagai tamu ramah. Saat status "Tidak Ada Orang" (AWAY), objek yang mendekati teras memicu peringatan penyusup.
          </Text>
        </View>

        {/* ── Distance Threshold ──────────────────────────────────────────── */}
        <SectionHeader title="Guest Detection" icon="📏" />

        <View
          className="rounded-2xl p-5 mb-4 border"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
        >
          {/* Label row */}
          <View className="flex-row items-center justify-between mb-1">
            <Text
              className="text-sm font-semibold"
              style={{ color: colors.textPrimary }}
            >
              Guest Distance Threshold
            </Text>
            <View
              className="rounded-lg px-3 py-1"
              style={{ backgroundColor: colors.accentLight }}
            >
              <Text
                className="text-base font-black"
                style={{ color: colors.accent }}
              >
                {pendingConfig.threshold_dist} cm
              </Text>
            </View>
          </View>

          <Text
            className="text-xs mb-4"
            style={{ color: colors.textMuted }}
          >
            Alert when object is closer than this value (Left, Center & Right sensors)
          </Text>

          <Slider
            style={{ width: '100%', height: 40 }}
            minimumValue={SLIDER_RANGES.DIST.min}
            maximumValue={SLIDER_RANGES.DIST.max}
            value={pendingConfig.threshold_dist}
            onValueChange={updateDistThreshold}
            step={1}
            minimumTrackTintColor={colors.accent}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.accent}
          />

          {/* Range labels */}
          <View className="flex-row justify-between">
            <Text className="text-xs" style={{ color: colors.textMuted }}>
              {SLIDER_RANGES.DIST.min} cm
            </Text>
            <Text className="text-xs" style={{ color: colors.textMuted }}>
              {SLIDER_RANGES.DIST.max} cm
            </Text>
          </View>
        </View>

        {/* ── Light Threshold ──────────────────────────────────────────────── */}
        <SectionHeader title="Night Mode" icon="🌙" />

        <View
          className="rounded-2xl p-5 mb-6 border"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
        >
          {/* Label row */}
          <View className="flex-row items-center justify-between mb-1">
            <Text
              className="text-sm font-semibold"
              style={{ color: colors.textPrimary }}
            >
              Night Light Threshold
            </Text>
            <View
              className="rounded-lg px-3 py-1"
              style={{ backgroundColor: colors.warningLight }}
            >
              <Text
                className="text-base font-black"
                style={{ color: colors.warning }}
              >
                {pendingConfig.threshold_light}
              </Text>
            </View>
          </View>

          <Text
            className="text-xs mb-4"
            style={{ color: colors.textMuted }}
          >
            LDR raw value (0 = dark, 1023 = bright). Night mode activates below this.
          </Text>

          <Slider
            style={{ width: '100%', height: 40 }}
            minimumValue={SLIDER_RANGES.LIGHT.min}
            maximumValue={SLIDER_RANGES.LIGHT.max}
            value={pendingConfig.threshold_light}
            onValueChange={updateLightThreshold}
            step={1}
            minimumTrackTintColor={colors.warning}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.warning}
          />

          {/* Range labels */}
          <View className="flex-row justify-between">
            <Text className="text-xs" style={{ color: colors.textMuted }}>
              0 (Dark)
            </Text>
            <Text className="text-xs" style={{ color: colors.textMuted }}>
              1023 (Bright)
            </Text>
          </View>
        </View>

        {/* ── Active vs Draft Calibration Status Card ────────────────────── */}
        <View
          className="rounded-2xl p-4 mb-6 border"
          style={{
            backgroundColor: colors.surface,
            borderColor: hasUnsavedChanges ? colors.warning : colors.border,
          }}
        >
          <View className="flex-row items-center justify-between mb-3">
            <Text
              className="text-xs font-bold uppercase tracking-widest"
              style={{ color: colors.textSecondary }}
            >
              📋 Status Kalibrasi
            </Text>
            {hasUnsavedChanges ? (
              <View
                className="rounded-full px-2.5 py-0.5"
                style={{ backgroundColor: colors.warningLight }}
              >
                <Text
                  className="text-[10px] font-black uppercase tracking-wider"
                  style={{ color: colors.warning }}
                >
                  ⚠️ DRAFT (BELUM DISIMPAN)
                </Text>
              </View>
            ) : (
              <View
                className="rounded-full px-2.5 py-0.5"
                style={{ backgroundColor: colors.successLight }}
              >
                <Text
                  className="text-[10px] font-black uppercase tracking-wider"
                  style={{ color: colors.success }}
                >
                  ✅ TERSIMPAN & AKTIF
                </Text>
              </View>
            )}
          </View>

          {/* Table perbandingan nilai aktif vs draft */}
          <View
            className="rounded-xl p-3 border mb-3"
            style={{
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.borderLight,
            }}
          >
            <View className="flex-row justify-between py-1 border-b" style={{ borderColor: colors.borderLight }}>
              <Text className="text-xs font-semibold" style={{ color: colors.textSecondary }}>Parameter</Text>
              <Text className="text-xs font-semibold" style={{ color: colors.textSecondary }}>Aktif (Tersimpan)</Text>
              <Text className="text-xs font-semibold" style={{ color: colors.accent }}>Draft Slider</Text>
            </View>
            <View className="flex-row justify-between py-1.5 border-b" style={{ borderColor: colors.borderLight }}>
              <Text className="text-xs" style={{ color: colors.textPrimary }}>Jarak Tamu</Text>
              <Text className="text-xs font-bold" style={{ color: colors.success }}>{savedConfig.threshold_dist} cm</Text>
              <Text className="text-xs font-bold" style={{ color: colors.accent }}>{pendingConfig.threshold_dist} cm</Text>
            </View>
            <View className="flex-row justify-between py-1.5">
              <Text className="text-xs" style={{ color: colors.textPrimary }}>Batas Malam LDR</Text>
              <Text className="text-xs font-bold" style={{ color: colors.success }}>{savedConfig.threshold_light}</Text>
              <Text className="text-xs font-bold" style={{ color: colors.warning }}>{pendingConfig.threshold_light}</Text>
            </View>
          </View>

          <Text
            className="text-[11px] leading-4"
            style={{ color: colors.textMuted }}
          >
            {hasUnsavedChanges
              ? 'Nilai slider di atas belum diimplementasikan. Tekan tombol di bawah untuk menyimpan dan menerapkannya.'
              : 'Kalibrasi saat ini sudah aktif dan akan selalu menjadi default saat aplikasi dibuka ulang.'}
          </Text>

          {/* Tombol Revert / Batal jika ada perubahan belum disimpan */}
          {hasUnsavedChanges && (
            <Pressable
              onPress={revertConfig}
              className="mt-3 py-2 rounded-xl items-center border"
              style={({ pressed }) => ({
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text className="text-xs font-bold" style={{ color: colors.textSecondary }}>
                ↺ Batal & Kembalikan ke Nilai Tersimpan
              </Text>
            </Pressable>
          )}
        </View>

        {/* ── Save Button ──────────────────────────────────────────────────── */}
        <Pressable
          onPress={handleSave}
          className="rounded-2xl overflow-hidden mb-6"
          style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
        >
          <View
            className="items-center py-4 rounded-2xl"
            style={{
              backgroundColor: hasUnsavedChanges ? colors.accent : colors.surfaceAlt,
              borderColor: hasUnsavedChanges ? colors.accentDark : colors.border,
              borderWidth: 1,
            }}
          >
            <Text
              className="text-base font-black tracking-wide"
              style={{
                color: hasUnsavedChanges ? '#ffffff' : colors.textPrimary,
              }}
            >
              {hasUnsavedChanges
                ? '💾  Simpan & Terapkan Kalibrasi'
                : '✅  Kalibrasi Tersimpan & Aktif'}
            </Text>
          </View>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

export default SettingsScreen;
