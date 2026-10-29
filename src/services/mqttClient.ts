/**
 * mqttClient.ts — Smart Porch MQTT Service
 *
 * This module owns the Paho MQTT client lifecycle and is the ONLY place
 * that imports and interacts with `paho-mqtt` directly. All other layers
 * (store, hooks, components) must go through this service's public API.
 *
 * Architecture:
 *   ┌──────────┐     publishCommand()      ┌─────────────┐
 *   │  Hooks   │ ───────────────────────►  │ MqttService │ ◄──► Broker
 *   │  Store   │ ◄─── onMessage callback ─  └─────────────┘
 *   └──────────┘
 */

import Paho from 'paho-mqtt';
import { MQTT_CONFIG, TOPICS } from '@/constants';
import type { MqttConnectionStatus, PorchCommand, PorchConfig, PorchTelemetry } from '@/types';

// ─────────────────────────────────────────────────────────────────────────────
// Callback types
// ─────────────────────────────────────────────────────────────────────────────

export type OnTelemetryCallback   = (data: PorchTelemetry) => void;
export type OnStatusChangeCallback = (status: MqttConnectionStatus, errorMsg?: string) => void;

// ─────────────────────────────────────────────────────────────────────────────
// MqttService class
// ─────────────────────────────────────────────────────────────────────────────

class MqttService {
  private client: Paho.Client | null = null;
  private onTelemetry:   OnTelemetryCallback   | null = null;
  private onStatusChange: OnStatusChangeCallback | null = null;
  private isConnected = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly RECONNECT_DELAY_MS = 5000;

  // ─── Public API ───────────────────────────────────────────────────────────

  /**
   * Register handlers before calling connect().
   * The service will call these whenever telemetry arrives or connection
   * status changes. The Zustand store registers these callbacks.
   */
  public registerCallbacks(
    onTelemetry: OnTelemetryCallback,
    onStatusChange: OnStatusChangeCallback,
  ): void {
    this.onTelemetry    = onTelemetry;
    this.onStatusChange = onStatusChange;
  }

  /**
   * Initialise the Paho client and connect to the broker.
   */
  public connect(): void {
    if (this.isConnected || this.client) {
      console.warn('[MqttService] Already connected or connecting.');
      return;
    }

    this.notifyStatus('connecting');

    const { brokerUrl, port, clientId, username, password, useSSL } = MQTT_CONFIG;

    this.client = new Paho.Client(brokerUrl, port, clientId);

    // Bind Paho event handlers
    this.client.onConnectionLost  = this.handleConnectionLost.bind(this);
    this.client.onMessageArrived  = this.handleMessageArrived.bind(this);

    const connectOptions: Paho.ConnectionOptions = {
      useSSL,
      timeout: 10,
      onSuccess:  this.handleConnected.bind(this),
      onFailure:  this.handleConnectionFailure.bind(this),
      keepAliveInterval: 30,
      cleanSession: true,
      ...(username && { userName: username }),
      ...(password && { password }),
    };

    try {
      this.client.connect(connectOptions);
    } catch (err) {
      console.error('[MqttService] connect() threw:', err);
      this.notifyStatus('error', String(err));
      this.scheduleReconnect();
    }
  }

  /**
   * Gracefully disconnect from the broker.
   */
  public disconnect(): void {
    this.clearReconnectTimer();
    if (this.client && this.isConnected) {
      try {
        this.client.disconnect();
      } catch (_) {
        // ignore
      }
    }
    this.client       = null;
    this.isConnected  = false;
    this.notifyStatus('disconnected');
  }

  /**
   * Publish a command payload to `ardan/porch/command`.
   */
  public publishCommand(cmd: PorchCommand): void {
    this.publish(TOPICS.COMMAND, cmd);
  }

  /**
   * Publish a calibration config to `ardan/porch/config`.
   */
  public publishConfig(cfg: PorchConfig): void {
    this.publish(TOPICS.CONFIG, cfg);
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private publish(topic: string, payload: object): void {
    if (!this.client || !this.isConnected) {
      console.warn('[MqttService] Cannot publish — not connected.');
      return;
    }
    const message = new Paho.Message(JSON.stringify(payload));
    message.destinationName = topic;
    message.qos = 1;
    message.retained = false;
    this.client.send(message);
    console.log(`[MqttService] Published to ${topic}:`, payload);
  }

  private subscribe(topic: string): void {
    if (!this.client || !this.isConnected) return;
    this.client.subscribe(topic, { qos: 1 });
    console.log(`[MqttService] Subscribed to ${topic}`);
  }

  // ─── Paho event handlers ──────────────────────────────────────────────────

  private handleConnected(): void {
    console.log('[MqttService] ✅ Connected to broker');
    this.isConnected = true;
    this.clearReconnectTimer();
    this.notifyStatus('connected');
    this.subscribe(TOPICS.TELEMETRY);
  }

  private handleConnectionLost(responseObject: { errorCode: number; errorMessage: string }): void {
    console.warn('[MqttService] ⚠️ Connection lost:', responseObject.errorMessage);
    this.isConnected = false;
    this.notifyStatus('error', responseObject.errorMessage);
    this.scheduleReconnect();
  }

  private handleConnectionFailure(err: { errorCode: number; errorMessage: string }): void {
    console.error('[MqttService] ❌ Connection failed:', err.errorMessage);
    this.isConnected = false;
    this.client = null;
    this.notifyStatus('error', `Connection failed: ${err.errorMessage}`);
    this.scheduleReconnect();
  }

  private handleMessageArrived(message: Paho.Message): void {
    const topic   = message.destinationName;
    const payload = message.payloadString;

    console.log(`[MqttService] 📩 Message on ${topic}:`, payload);

    if (topic === TOPICS.TELEMETRY) {
      try {
        const data = JSON.parse(payload) as PorchTelemetry;
        this.onTelemetry?.(data);
      } catch (err) {
        console.error('[MqttService] Failed to parse telemetry JSON:', err);
      }
    }
  }

  // ─── Reconnect logic ──────────────────────────────────────────────────────

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    console.log(`[MqttService] Reconnecting in ${this.RECONNECT_DELAY_MS / 1000}s…`);
    this.reconnectTimer = setTimeout(() => {
      this.client = null;
      this.connect();
    }, this.RECONNECT_DELAY_MS);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private notifyStatus(status: MqttConnectionStatus, errorMsg?: string): void {
    this.onStatusChange?.(status, errorMsg);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Singleton export — the entire app shares one MQTT connection
// ─────────────────────────────────────────────────────────────────────────────
export const mqttService = new MqttService();
