import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { SMARTPORCH_LAPTOP_TEST } from '@/constants';
import { useTheme } from '@/hooks/useTheme';
import type { LampColor, LampSettings, PorchTelemetry } from '@/types';

const RGB_CHANNELS = [
  { key: 'r', label: 'Merah' },
  { key: 'g', label: 'Hijau' },
  { key: 'b', label: 'Biru' },
] as const;

interface LightSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled: boolean;
  onChange: (value: number) => void;
  onComplete?: (value: number) => void;
}

function LightSlider({
  label, value, min, max, step = 1, unit = '', disabled, onChange, onComplete,
}: LightSliderProps) {
  const { colors } = useTheme();
  const sliderValue = Math.max(min, Math.min(max, value));
  return (
    <View className="mt-2">
      <View className="flex-row justify-between">
        <Text className="text-xs font-medium" style={{ color: colors.textSecondary }}>{label}</Text>
        <Text className="text-xs font-bold" style={{ color: colors.textPrimary }}>{value}{unit}</Text>
      </View>
      <Slider
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: sliderValue, text: `${value}${unit}` }}
        style={{ width: '100%', height: 36 }}
        minimumValue={min}
        maximumValue={max}
        step={step}
        value={sliderValue}
        onValueChange={onChange}
        onSlidingComplete={onComplete}
        minimumTrackTintColor={colors.accent}
        maximumTrackTintColor={colors.border}
        thumbTintColor={colors.accent}
        disabled={disabled}
      />
    </View>
  );
}

interface WizLightControlsProps {
  telemetry: PorchTelemetry;
  isDeviceOnline: boolean;
  onSet: (settings: LampSettings) => void;
}

function powerLabel(value: boolean | null | undefined) {
  if (value === true) return 'Menyala';
  if (value === false) return 'Mati';
  return 'Status aktual belum diketahui';
}

export function WizLightControls({ telemetry, isDeviceOnline, onSet }: WizLightControlsProps) {
  const { colors } = useTheme();
  const { lamp_count, lamp_online, lamp_actual_on, lamps, brightness, color, temperature } = telemetry;
  const [expanded, setExpanded] = useState(false);
  const [whiteMode, setWhiteMode] = useState(color === undefined);
  const [brightnessDraft, setBrightnessDraft] = useState(brightness ?? 100);
  const [colorDraft, setColorDraft] = useState<LampColor>(color ?? { r: 255, g: 0, b: 0 });
  const [temperatureDraft, setTemperatureDraft] = useState(temperature ?? 4000);

  const red = color?.r;
  const green = color?.g;
  const blue = color?.b;
  const reportsRgb = color !== undefined;
  useEffect(() => {
    if (SMARTPORCH_LAPTOP_TEST) setWhiteMode(!reportsRgb);
  }, [reportsRgb]);
  useEffect(() => {
    setBrightnessDraft(brightness ?? 100);
  }, [brightness]);
  useEffect(() => {
    setColorDraft({ r: red ?? 255, g: green ?? 0, b: blue ?? 0 });
  }, [red, green, blue]);
  useEffect(() => {
    setTemperatureDraft(temperature ?? 4000);
  }, [temperature]);

  const hasLamps = lamp_count !== 0;
  const disabled = !isDeviceOnline || !hasLamps || (SMARTPORCH_LAPTOP_TEST && lamp_online !== true);
  const lampList = Array.isArray(lamps) ? lamps : [];
  const showIndividualStatus = lampList.length > 1;
  let connectionLabel = 'Status belum tersedia';
  if (isDeviceOnline) {
    if (!hasLamps) connectionLabel = 'Belum dikonfigurasi';
    else if (showIndividualStatus) connectionLabel = `${lampList.filter((lamp) => lamp?.online).length}/${lampList.length} online`;
    else if (lamp_online === true) connectionLabel = 'Online';
    else if (lamp_online === false) connectionLabel = 'Offline';
  }

  const applyColor = () => {
    onSet(whiteMode ? { temperature: temperatureDraft } : { color: colorDraft });
  };

  return (
    <View className="rounded-xl border px-4 py-3 mb-6" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
      <View className="flex-row justify-between items-center gap-2">
        <Text className="text-sm font-bold" style={{ color: colors.textPrimary }}>Lampu WiZ</Text>
        <Text className="text-xs font-bold" style={{ color: isDeviceOnline && lamp_online ? colors.success : colors.textSecondary }}>
          {connectionLabel}
        </Text>
      </View>

      {isDeviceOnline && hasLamps && !showIndividualStatus && (
        <Text className="text-xs mt-1" style={{ color: colors.textSecondary }}>
          {powerLabel(lamp_online === true ? lamp_actual_on : null)}
        </Text>
      )}
      {SMARTPORCH_LAPTOP_TEST && isDeviceOnline && lamp_online === true && lamp_actual_on === true && (
        <Text className="text-xs mt-1" style={{ color: colors.textSecondary }}>
          {[
            brightness === undefined ? null : `${brightness}%`,
            color ? `RGB ${color.r}, ${color.g}, ${color.b}` : temperature === undefined ? null : `${temperature} K`,
          ].filter(Boolean).join(' · ')}
        </Text>
      )}
      {isDeviceOnline && showIndividualStatus && lampList.map((lamp, index) => (
        <Text key={index} className="text-xs mt-1" style={{ color: colors.textSecondary }}>
          {`Lampu ${index + 1} · ${lamp?.online ? powerLabel(lamp.actual_on) : 'Offline'}`}
        </Text>
      ))}

      {hasLamps && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          className="py-2 mt-1"
          onPress={() => setExpanded((open) => !open)}
        >
          <Text className="text-sm font-bold" style={{ color: colors.accent }}>
            {expanded ? 'Tutup pengaturan lampu' : 'Atur kecerahan dan warna'}
          </Text>
        </Pressable>
      )}

      {expanded && hasLamps && (
        <View className="border-t pt-2" style={{ borderColor: colors.border }}>
          <Text className="text-xs" style={{ color: colors.textSecondary }}>
            {disabled
              ? SMARTPORCH_LAPTOP_TEST
                ? 'Tunggu respons dari lampu WiZ untuk mengirim pengaturan.'
                : 'Tunggu ESP32 tersambung untuk mengirim pengaturan.'
              : `Pengaturan ini menyalakan ${showIndividualStatus ? 'kedua lampu' : 'lampu'} dalam mode MANUAL.`}
          </Text>
          <LightSlider
            label="Kecerahan"
            value={brightnessDraft}
            min={10}
            max={100}
            unit="%"
            disabled={disabled}
            onChange={setBrightnessDraft}
            onComplete={(value) => {
              setBrightnessDraft(value);
              if (!disabled) onSet({ brightness: value });
            }}
          />
          <View className="flex-row gap-2 mt-2 mb-1">
            {[true, false].map((white) => (
              <Pressable
                key={white ? 'white' : 'rgb'}
                accessibilityRole="button"
                accessibilityState={{ selected: whiteMode === white }}
                className="flex-1 rounded-lg items-center border py-2"
                style={{
                  backgroundColor: whiteMode === white ? colors.accentLight : colors.surface,
                  borderColor: whiteMode === white ? colors.accent : colors.border,
                }}
                onPress={() => setWhiteMode(white)}
              >
                <Text className="text-xs font-bold" style={{ color: colors.textPrimary }}>
                  {white ? 'Putih' : 'Warna RGB'}
                </Text>
              </Pressable>
            ))}
          </View>
          {whiteMode ? (
            <LightSlider
              label="Temperatur putih"
              value={temperatureDraft}
              min={2700}
              max={6500}
              step={100}
              unit=" K"
              disabled={disabled}
              onChange={setTemperatureDraft}
            />
          ) : (
            <>
              <View
                accessible
                accessibilityLabel={`Pratinjau warna, merah ${colorDraft.r}, hijau ${colorDraft.g}, biru ${colorDraft.b}`}
                className="h-6 mt-2 rounded border"
                style={{ backgroundColor: `rgb(${colorDraft.r}, ${colorDraft.g}, ${colorDraft.b})`, borderColor: colors.border }}
              />
              {RGB_CHANNELS.map(({ key, label }) => (
                <LightSlider
                  key={key}
                  label={label}
                  value={colorDraft[key]}
                  min={0}
                  max={255}
                  disabled={disabled}
                  onChange={(value) => setColorDraft((draft) => ({ ...draft, [key]: value }))}
                />
              ))}
            </>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            className="rounded-lg items-center py-2.5 mt-2"
            style={{ backgroundColor: disabled ? colors.surfaceAlt : colors.accent }}
            disabled={disabled}
            onPress={applyColor}
          >
            <Text className="text-xs font-bold" style={{ color: disabled ? colors.textMuted : '#ffffff' }}>
              {whiteMode ? 'Terapkan temperatur' : 'Terapkan warna'}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
