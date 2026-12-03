import { DEFAULT_CONFIG } from '@/constants';
import type { OnStatusChangeCallback, OnTelemetryCallback } from '@/services/mqttClient';
import type { LampSettings, PorchCommand, PorchConfig, SystemMode } from '@/types';

export type DemoZone = 'left' | 'center' | 'right';
export type DemoScene = { night: boolean } | { zone: DemoZone };

class PorchDemo {
  private onTelemetry?: OnTelemetryCallback;
  private onStatusChange?: OnStatusChangeCallback;
  private timer?: ReturnType<typeof setInterval>;
  private night = false;
  private guest: DemoZone | null = null;
  private mode: SystemMode = 'AUTO';
  private manualOn = false;
  private panic = false;
  private config = { ...DEFAULT_CONFIG };
  private settings: LampSettings = { brightness: 100, temperature: 4000 };

  registerCallbacks(onTelemetry: OnTelemetryCallback, onStatusChange: OnStatusChangeCallback): void {
    this.onTelemetry = onTelemetry;
    this.onStatusChange = onStatusChange;
  }

  connect(): void {
    if (this.timer !== undefined) return;
    this.onStatusChange?.('connected');
    this.emit();
    this.timer = setInterval(() => this.emit(), 1000);
  }

  disconnect(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.onStatusChange?.('disconnected');
  }

  setScene(scene: DemoScene): void {
    if ('night' in scene) this.night = scene.night;
    else this.guest = this.guest === scene.zone ? null : scene.zone;
    this.emit();
  }

  publishCommand(command: PorchCommand): void {
    if (command.mode === 'MANUAL' && this.mode === 'AUTO') this.manualOn = this.night;
    this.mode = command.mode ?? this.mode;

    const { brightness, color, temperature, relay, buzzer } = command;
    const colorOnly = color !== undefined && temperature === undefined;
    const temperatureOnly = temperature !== undefined && color === undefined;
    if (brightness !== undefined) this.settings.brightness = brightness;
    if (colorOnly) {
      this.settings.color = color;
      this.settings.temperature = undefined;
    }
    if (temperatureOnly) {
      this.settings.temperature = temperature;
      this.settings.color = undefined;
    }
    if (brightness !== undefined || colorOnly || temperatureOnly) {
      this.mode = 'MANUAL';
      this.manualOn = true;
    }
    if (relay !== undefined) {
      this.mode = 'MANUAL';
      this.manualOn = relay === 'ON';
    }
    if (buzzer !== undefined) this.panic = buzzer === 'ON';
    this.emit();
  }

  publishConfig(config: PorchConfig): void {
    this.config = config;
    this.emit();
  }

  private emit(): void {
    const left = this.guest === 'left' ? 8 : 240;
    const center = this.guest === 'center' ? 8 : 250;
    const right = this.guest === 'right' ? 8 : 260;
    const lampOn = this.mode === 'AUTO' ? this.night : this.manualOn;
    this.onTelemetry?.({
      dist_left: left,
      dist_center: center,
      dist_right: right,
      dist_front: center,
      dist_side: Math.min(left, right),
      light_val: this.night ? 100 : 850,
      is_night: this.night,
      mode: this.mode,
      relay_on: lampOn,
      buzzer_on: this.panic || Math.min(left, center, right) <= this.config.threshold_dist,
      th_dist: this.config.threshold_dist,
      th_light: this.config.threshold_light,
      lamp_online: true,
      lamp_actual_on: lampOn,
      lamp_count: 1,
      lamps: [{ online: true, actual_on: lampOn }],
      ...this.settings,
    });
  }
}

export const porchDemo = new PorchDemo();
