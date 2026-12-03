import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import type { DemoScene, DemoZone } from '@/services/porchDemo';
import type { PorchTelemetry } from '@/types';

const zones: { zone: DemoZone; label: string }[] = [
  { zone: 'left', label: 'Kiri' },
  { zone: 'center', label: 'Tengah' },
  { zone: 'right', label: 'Kanan' },
];

interface PorchDemoControlsProps {
  telemetry: PorchTelemetry;
  onSceneChange: (scene: DemoScene) => void;
}

export function PorchDemoControls({ telemetry, onSceneChange }: PorchDemoControlsProps) {
  const { colors } = useTheme();
  const { lamp_actual_on: isOn, brightness = 100, color, temperature = 4000 } = telemetry;
  const lampColor = color
    ? `rgb(${color.r}, ${color.g}, ${color.b})`
    : temperature >= 5600 ? '#deefff' : temperature <= 3300 ? '#ffd5a1' : '#fff4df';
  const lampSetting = color ? `RGB ${color.r}, ${color.g}, ${color.b}` : `${temperature} K`;
  const controls = [
    { label: 'Terang', selected: !telemetry.is_night, scene: { night: false } },
    { label: 'Gelap', selected: telemetry.is_night, scene: { night: true } },
    ...zones.map(({ zone, label }) => ({
      label,
      selected: telemetry[`dist_${zone}`] <= 10,
      scene: { zone },
    })),
  ];

  return (
    <View className="rounded-xl border px-4 py-3 -mt-3 mb-6" style={{ borderColor: colors.border, backgroundColor: colors.surface }}>
      <View className="flex-row items-center gap-3 mb-3">
        <View className="w-6 h-6 rounded-full border" style={{ borderColor: colors.border, backgroundColor: colors.surfaceAlt }}>
          {isOn && <View className="flex-1 rounded-full" style={{ backgroundColor: lampColor, opacity: brightness / 100 }} />}
        </View>
        <Text className="text-xs font-semibold" style={{ color: colors.textPrimary }}>
          {isOn ? `Lampu simulasi menyala · ${brightness}% · ${lampSetting}` : 'Lampu simulasi mati'}
        </Text>
      </View>
      <Text className="text-xs mb-2" style={{ color: colors.textSecondary }}>Simulasikan cahaya atau ketuk posisi objek</Text>
      <View className="flex-row flex-wrap gap-2">
        {controls.map(({ label, selected, scene }) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            className="rounded-lg border px-3 py-2"
            style={{ borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? colors.accentLight : colors.surface }}
            onPress={() => onSceneChange(scene)}
          >
            <Text className="text-xs font-bold" style={{ color: colors.textPrimary }}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
