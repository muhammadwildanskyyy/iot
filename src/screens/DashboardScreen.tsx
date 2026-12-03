/**
 * DashboardScreen — Tab 1
 *
 * Layout-only screen. All data comes from custom hooks.
 * No business logic, no MQTT imports, no direct store mutations.
 *
 * Sections:
 *  1. Header (app title + connection status)
 *  2. Telemetry grid (3 sensor cards)
 *  3. Control section (mode toggle, relay toggle)
 *  4. Panic button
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
} from 'react-native';

// Hooks
import { usePorchTelemetry } from '@/hooks/usePorchTelemetry';
import { usePorchControls }  from '@/hooks/usePorchControls';
import { useTheme }          from '@/hooks/useTheme';
import { SMARTPORCH_DEMO, SMARTPORCH_LAPTOP_TEST } from '@/constants';

// Components
import { StatusBadge }     from '@/components/StatusBadge';
import { TelemetryCard }   from '@/components/TelemetryCard';
import { ModeToggle }      from '@/components/ModeToggle';
import { ToggleSwitch }    from '@/components/ToggleSwitch';
import { PanicButton }     from '@/components/PanicButton';
import { SectionHeader }   from '@/components/SectionHeader';
import { WizLightControls } from '@/components/WizLightControls';
import { PorchDemoControls } from '@/components/PorchDemoControls';
import { LaptopWizScreen } from '@/screens/LaptopWizScreen';

import type { SystemMode } from '@/types';

// ─────────────────────────────────────────────────────────────────────────────

const DashboardScreen: React.FC = () => {
  const { isDark, colors, toggleTheme } = useTheme();

  // ── Data (read-only) ──────────────────────────────────────────────────────
  const {
    telemetry,
    connectionStatus,
    isDeviceOnline,
    errorMessage,
    isGuestNearLeft,
    isGuestNearCenter,
    isGuestNearRight,
    isAnyGuestNear,
    leftDistLabel,
    centerDistLabel,
    rightDistLabel,
    detectedZones,
    alertLabel,
    envIcon,
    envLabel,
    envSubtitle,
    lastUpdated,
  } = usePorchTelemetry();

  // ── Controls (write) ──────────────────────────────────────────────────────
  const {
    currentMode,
    relayOn,
    isRelayControllable,
    setMode,
    toggleRelay,
    setLampSettings,
    setDemoScene,
    pressPanic,
    releasePanic,
  } = usePorchControls();

  const formattedTime = lastUpdated
    ? lastUpdated.toLocaleTimeString()
    : 'No data yet';
  const hasWizTelemetry = telemetry.lamp_count !== undefined || telemetry.lamp_online !== undefined;

  // ── Render ────────────────────────────────────────────────────────────────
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
        contentContainerClassName="px-4 pb-8"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ─────────────────────────────────────────────────────── */}
        <View className="flex-row items-center justify-between pt-4 pb-5">
          <View>
            <Text
              className="text-2xl font-black"
              style={{ color: colors.textPrimary }}
            >
              Smart Porch
            </Text>
            <Text
              className="text-xs mt-0.5"
              style={{ color: colors.textMuted }}
            >
              Updated {formattedTime}
            </Text>
          </View>

          <View className="flex-row items-center">
            {/* Quick Theme Toggle Button */}
            <Pressable
              onPress={toggleTheme}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="flex-row items-center gap-x-1.5 rounded-full px-3 py-1.5 mr-2"
              style={({ pressed }) => ({
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Text style={{ fontSize: 13 }}>{isDark ? '🌙' : '☀️'}</Text>
              <Text
                className="text-xs font-bold"
                style={{ color: colors.textSecondary }}
              >
                {isDark ? 'Dark' : 'Light'}
              </Text>
            </Pressable>

            <StatusBadge
              status={connectionStatus}
              isDeviceOnline={isDeviceOnline}
              errorMessage={errorMessage}
            />
          </View>
        </View>

        {/* ── Connection Banner ────────────────────────────────────────────── */}
        <View
          className="flex-row items-center justify-between rounded-2xl px-4 py-3 mb-6 border"
          style={{
            backgroundColor: isDeviceOnline ? colors.surface : colors.surfaceAlt,
            borderColor: isDeviceOnline ? '#10b981' : colors.border,
          }}
        >
          <View className="flex-row items-center gap-x-3 flex-1 pr-2">
            <View
              className={`w-3 h-3 rounded-full ${
                isDeviceOnline
                  ? 'bg-emerald-500'
                  : connectionStatus === 'connected'
                  ? 'bg-amber-400'
                  : 'bg-red-500'
              }`}
            />
            <View className="flex-1">
              <Text
                className="text-xs font-bold"
                style={{
                  color: isDeviceOnline
                    ? colors.success
                    : connectionStatus === 'connected'
                    ? colors.warning
                    : colors.danger,
                }}
              >
                {SMARTPORCH_DEMO
                  ? 'Mode simulasi'
                  : isDeviceOnline
                  ? '⚡ ESP32 Terhubung & Streaming'
                  : connectionStatus === 'connected'
                  ? '⏳ Menunggu Koneksi ESP32...'
                  : '❌ Cloud MQTT Terputus'}
              </Text>
              <Text
                className="text-[10px] mt-0.5"
                numberOfLines={1}
                style={{ color: colors.textMuted }}
              >
                {SMARTPORCH_DEMO
                  ? 'Data sensor dan lampu berasal dari simulasi lokal.'
                  : isDeviceOnline
                  ? `Data real-time aktif (${formattedTime})`
                  : connectionStatus === 'connected'
                  ? 'Cloud Broker OK. Hubungkan ESP32 ke WiFi.'
                  : 'Periksa koneksi internet perangkat ini.'}
              </Text>
            </View>
          </View>

          <View
            className="rounded-full px-2.5 py-1"
            style={{
              backgroundColor: isDeviceOnline
                ? 'rgba(16, 185, 129, 0.15)'
                : 'rgba(245, 158, 11, 0.15)',
            }}
          >
            <Text
              className="text-[10px] font-black uppercase tracking-wider"
              style={{
                color: isDeviceOnline ? colors.success : colors.warning,
              }}
            >
              {SMARTPORCH_DEMO ? 'LOKAL' : isDeviceOnline ? 'ONLINE' : 'OFFLINE'}
            </Text>
          </View>
        </View>

        {SMARTPORCH_DEMO && <PorchDemoControls telemetry={telemetry} onSceneChange={setDemoScene} />}

        {/* ── Sensor Grid ─────────────────────────────────────────────────── */}
        <SectionHeader title="Sensor Telemetry" icon="📡" />

        {/* Row 1: 3 Ultrasonic zones (Left, Center, Right) */}
        <View className="flex-row gap-x-2.5 mb-3">
          <TelemetryCard
            icon="⬅️"
            title="Left (L)"
            value={leftDistLabel}
            subtitle="Ultrasonic"
            isAlert={isGuestNearLeft}
            alertLabel={alertLabel}
            compact
          />
          <TelemetryCard
            icon="🚪"
            title="Center"
            value={centerDistLabel}
            subtitle="Ultrasonic"
            isAlert={isGuestNearCenter}
            alertLabel={alertLabel}
            compact
          />
          <TelemetryCard
            icon="➡️"
            title="Right (R)"
            value={rightDistLabel}
            subtitle="Ultrasonic"
            isAlert={isGuestNearRight}
            alertLabel={alertLabel}
            compact
          />
        </View>

        {/* Row 2: Environment card (full width) */}
        <View className="mb-6 w-full" style={{ width: '100%' }}>
          <TelemetryCard
            icon={envIcon}
            title="Environment"
            value={envLabel}
            subtitle={envSubtitle}
            className="w-full"
          />
        </View>

        {/* ── System Status Pills ──────────────────────────────────────────── */}
        <View className="flex-row flex-wrap gap-2 mb-6">

          <View
            className="flex-row items-center gap-x-1.5 rounded-full px-3 py-1.5"
            style={{
              backgroundColor: telemetry.relay_on ? colors.accentLight : colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
            }}
          >
            <Text className="text-sm">💡</Text>
            <Text
              className="text-xs font-bold"
              style={{
                color: telemetry.relay_on ? colors.accent : colors.textMuted,
              }}
            >
              {hasWizTelemetry ? 'Target lampu' : 'Light'} {telemetry.relay_on ? 'ON' : 'OFF'}
            </Text>
          </View>

          <View
            className="flex-row items-center gap-x-1.5 rounded-full px-3 py-1.5"
            style={{
              backgroundColor: telemetry.buzzer_on ? colors.dangerLight : colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
            }}
          >
            <Text className="text-sm">🔔</Text>
            <Text
              className="text-xs font-bold"
              style={{
                color: telemetry.buzzer_on ? colors.danger : colors.textMuted,
              }}
            >
              Buzzer {telemetry.buzzer_on ? 'ON' : 'OFF'}
            </Text>
          </View>

          <View
            className="flex-row items-center gap-x-1.5 rounded-full px-3 py-1.5"
            style={{
              backgroundColor: isAnyGuestNear ? colors.dangerLight : colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
            }}
          >
            <Text className="text-sm">{isAnyGuestNear ? '🚶' : '✅'}</Text>
            <Text
              className="text-xs font-bold"
              style={{
                color: isAnyGuestNear ? colors.danger : colors.textMuted,
              }}
            >
              {isAnyGuestNear ? `Guest: ${detectedZones.join(', ')}` : 'Area Clear'}
            </Text>
          </View>
        </View>

        {/* ── Control Section ──────────────────────────────────────────────── */}
        <SectionHeader title="Controls" icon="🕹️" />

        {/* Mode toggle */}
        <View className="mb-3">
          <Text
            className="text-xs mb-2 font-medium"
            style={{ color: colors.textSecondary }}
          >
            Mode Operasi Sistem
          </Text>
          <ModeToggle
            currentMode={currentMode}
            onSelect={(mode: SystemMode) => setMode(mode)}
          />
        </View>

        {/* Relay toggle */}
        <View className="mb-6">
          <ToggleSwitch
            label="Lampu teras"
            value={relayOn}
            onToggle={toggleRelay}
            disabled={connectionStatus !== 'connected'}
            hint={
              !isRelayControllable
                ? 'Mode AUTO (Geser untuk beralih ke MANUAL)'
                : 'Kontrol lampu teras manual'
            }
          />
        </View>

        {hasWizTelemetry && (
          <WizLightControls telemetry={telemetry} isDeviceOnline={isDeviceOnline} onSet={setLampSettings} />
        )}

        {/* ── Panic Button ─────────────────────────────────────────────────── */}
        <SectionHeader title="Emergency" icon="🚨" />
        <PanicButton onPressIn={pressPanic} onPressOut={releasePanic} />

      </ScrollView>
    </SafeAreaView>
  );
};

export default SMARTPORCH_LAPTOP_TEST ? LaptopWizScreen : DashboardScreen;
