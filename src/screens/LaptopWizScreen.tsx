import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { StatusBadge } from '@/components/StatusBadge';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { WizLightControls } from '@/components/WizLightControls';
import { usePorchControls } from '@/hooks/usePorchControls';
import { usePorchTelemetry } from '@/hooks/usePorchTelemetry';
import { useTheme } from '@/hooks/useTheme';

export function LaptopWizScreen() {
  const { colors } = useTheme();
  const { telemetry, connectionStatus, isDeviceOnline } = usePorchTelemetry();
  const { setLampSettings, toggleRelay } = usePorchControls();
  const lampReady = isDeviceOnline
    && telemetry.lamp_online === true
    && typeof telemetry.lamp_actual_on === 'boolean';

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.background }}>
      <ScrollView className="flex-1" contentContainerClassName="px-4 pt-4 pb-8">
        <View className="flex-row flex-wrap items-center justify-between gap-3 mb-6">
          <View>
            <Text className="text-2xl font-black" style={{ color: colors.textPrimary }}>
              Smart Porch
            </Text>
            <Text className="text-sm font-semibold mt-1" style={{ color: colors.textSecondary }}>
              Lampu fisik via laptop
            </Text>
          </View>
          <StatusBadge status={connectionStatus} isDeviceOnline={lampReady} />
        </View>

        <View className="mb-4">
          <ToggleSwitch
            label="Lampu teras"
            value={lampReady && telemetry.lamp_actual_on === true}
            onToggle={toggleRelay}
            disabled={!lampReady}
            hint={lampReady ? 'Sakelar lampu WiZ di jaringan lokal' : 'Menunggu respons dari lampu WiZ'}
          />
        </View>

        <WizLightControls telemetry={telemetry} isDeviceOnline={isDeviceOnline} onSet={setLampSettings} />
      </ScrollView>
    </SafeAreaView>
  );
}
