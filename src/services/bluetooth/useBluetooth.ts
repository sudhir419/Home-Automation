// ============================================================
// BLUETOOTH HOOK — React integration
// Strictly separates DemoAdapter from Live Hardware transport
// ============================================================
import { useCallback, useEffect, useRef } from 'react';
import {
  bluetoothAdapter,
  buildCommand,
  getBluetoothAvailability,
} from './bluetoothService';
import { useAppStore } from '../../store/appStore';
import { apiClient } from '../api/apiClient';
import { demoAdapter } from '../demo/DemoAdapter';
import type { PresetApplyResult, PresetApplyTarget } from '../../models/types';

export function useBluetooth() {
  const setBluetooth = useAppStore((s) => s.setBluetooth);
  const addActivity = useAppStore((s) => s.addActivity);
  const beginDeviceCommand = useAppStore((s) => s.beginDeviceCommand);
  const confirmDeviceCommand = useAppStore((s) => s.confirmDeviceCommand);
  const failDeviceCommand = useAppStore((s) => s.failDeviceCommand);
  const btState = useAppStore((s) => s.bluetooth);
  const demoMode = useAppStore((s) => s.preferences.demoMode);

  const unsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    // Only bind Live hardware listeners when NOT isolated inside Demo mode
    if (demoMode) return;

    unsubRef.current = bluetoothAdapter.onMessage((msg) => {
      const raw = msg.raw.trim();
      if (raw.startsWith('ACK:')) {
        const cmd = raw.slice(4);
        addActivity({
          category: 'device',
          level: 'success',
          title: `Command acknowledged: ${cmd}`,
          detail: null,
          isHardwareConfirmed: true,
        });
      } else if (raw === 'CONNECTED' || raw.startsWith('CONNECTED:')) {
        setBluetooth({ status: 'connected', lastConnectedAt: new Date().toISOString() });
      } else if (raw === 'DISCONNECTED') {
        setBluetooth({ status: 'disconnected' });
      }
    });

    const unsubWs = apiClient.on('DEVICE_STATE_CHANGE', (payload) => {
      if (payload.deviceId && payload.state) {
        if (payload.state === 'pending') {
          beginDeviceCommand(payload.deviceId, payload.pendingState || 'pending', false);
        } else if (payload.state === 'error') {
          failDeviceCommand(payload.deviceId, payload.errorMessage || 'Hardware error', false);
        } else {
          confirmDeviceCommand(
            payload.deviceId,
            payload.state as 'on' | 'off' | 'unknown' | 'stale' | 'offline',
            false
          );
        }
      }
    });

    return () => {
      unsubRef.current?.();
      unsubWs();
    };
  }, [
    addActivity,
    beginDeviceCommand,
    confirmDeviceCommand,
    demoMode,
    failDeviceCommand,
    setBluetooth,
  ]);

  const scan = useCallback(async () => {
    const availability = getBluetoothAvailability();
    if (availability === 'requires-https') {
      const msg = 'Web Bluetooth requires HTTPS (or localhost) in a Chromium browser.';
      setBluetooth({ status: 'unavailable', errorMessage: msg });
      addActivity({ category: 'bluetooth', level: 'warning', title: 'HTTPS Required for BLE', detail: msg, isHardwareConfirmed: false });
      return;
    }
    if (availability === 'unsupported') {
      const msg = 'Web Bluetooth is unavailable in this browser. Switch to Chrome/Edge or use Demo Mode.';
      setBluetooth({ status: 'unavailable', errorMessage: msg });
      addActivity({ category: 'bluetooth', level: 'warning', title: 'BLE Unsupported', detail: msg, isHardwareConfirmed: false });
      return;
    }

    setBluetooth({ status: 'scanning', errorMessage: null });
    addActivity({ category: 'bluetooth', level: 'info', title: 'Scanning for devices…', detail: null, isHardwareConfirmed: false });
    try {
      await bluetoothAdapter.startScan((name, address) => {
        setBluetooth({ status: 'ready', deviceName: name, deviceAddress: address });
        addActivity({ category: 'bluetooth', level: 'success', title: `Found: ${name}`, detail: address, isHardwareConfirmed: false });
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const lower = msg.toLowerCase();
      if (lower.includes('cancel')) {
        setBluetooth({ status: 'disconnected', errorMessage: null });
      } else if (lower.includes('permission') || lower.includes('notallowed')) {
        setBluetooth({ status: 'permission-required', errorMessage: msg });
        addActivity({ category: 'bluetooth', level: 'warning', title: 'Bluetooth permission denied', detail: msg, isHardwareConfirmed: false });
      } else {
        setBluetooth({ status: 'error', errorMessage: msg });
        addActivity({ category: 'bluetooth', level: 'error', title: 'Scan failed', detail: msg, isHardwareConfirmed: false });
      }
    }
  }, [addActivity, setBluetooth]);

  const connect = useCallback(async (address: string, name: string) => {
    setBluetooth({ status: 'connecting', deviceName: name, deviceAddress: address, errorMessage: null });
    addActivity({ category: 'bluetooth', level: 'info', title: `Connecting to ${name}…`, detail: null, isHardwareConfirmed: false });
    try {
      await bluetoothAdapter.connect(address);
      setBluetooth({ status: 'connected', deviceName: name, deviceAddress: address, lastConnectedAt: new Date().toISOString() });
      addActivity({ category: 'bluetooth', level: 'success', title: `Connected to ${name}`, detail: null, isHardwareConfirmed: false });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setBluetooth({ status: 'error', errorMessage: msg });
      addActivity({ category: 'bluetooth', level: 'error', title: 'Connection failed', detail: msg, isHardwareConfirmed: false });
    }
  }, [addActivity, setBluetooth]);

  const disconnect = useCallback(async () => {
    const name = btState.deviceName;
    try {
      await bluetoothAdapter.disconnect();
      setBluetooth({ status: 'disconnected', errorMessage: null });
      addActivity({ category: 'bluetooth', level: 'info', title: `Disconnected${name ? ` from ${name}` : ''}`, detail: null, isHardwareConfirmed: false });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setBluetooth({ status: 'error', errorMessage: msg });
    }
  }, [addActivity, btState.deviceName, setBluetooth]);

  const sendDeviceCommand = useCallback(
    async (deviceId: string, action: 'on' | 'off', useDemoAdapter: boolean): Promise<boolean> => {
      // 1. ISOLATED DEMO DOMAIN: Never invoke apiClient or Web Bluetooth
      if (useDemoAdapter) {
        beginDeviceCommand(deviceId, action, true);
        const res = await demoAdapter.executeSwitchCommand(deviceId, action, 140);
        confirmDeviceCommand(deviceId, res.state, true);
        addActivity({
          category: 'device',
          level: 'info',
          title: `[DEMO] ${deviceId} -> ${action.toUpperCase()}`,
          detail: 'Simulated inside isolated Demo workspace — zero hardware calls',
          isHardwareConfirmed: false,
        });
        return true;
      }

      // 2. LIVE HARDWARE DOMAIN: Transmit over BLE or backend bridge, reconcile or rollback
      const cmd = buildCommand(deviceId, action);
      beginDeviceCommand(deviceId, action, false);
      addActivity({
        category: 'device',
        level: 'info',
        title: `Sending command: ${cmd ? cmd.trim() : `${deviceId} -> ${action}`}`,
        detail: 'Awaiting hardware confirmation…',
        isHardwareConfirmed: false,
      });

      try {
        if (bluetoothAdapter.isConnected() && cmd) {
          await bluetoothAdapter.sendCommand(cmd);
          confirmDeviceCommand(deviceId, action, false);
          addActivity({
            category: 'device',
            level: 'success',
            title: `BLE Confirmed: ${cmd.trim()}`,
            detail: 'Acknowledged by ESP32 peripheral',
            isHardwareConfirmed: true,
          });
          return true;
        }

        const res = await apiClient.controlDevice(deviceId, action, false);
        confirmDeviceCommand(deviceId, action, false);
        addActivity({
          category: 'device',
          level: 'success',
          title: `Hardware ACK: ${deviceId.toUpperCase()}`,
          detail: `${res.message} (${res.executionTimeMs}ms)`,
          isHardwareConfirmed: true,
        });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failDeviceCommand(deviceId, msg, false);
        addActivity({
          category: 'device',
          level: 'error',
          title: `Command failed: ${deviceId}`,
          detail: `${msg} (confirmed state restored)`,
          isHardwareConfirmed: false,
        });
        return false;
      }
    },
    [addActivity, beginDeviceCommand, confirmDeviceCommand, failDeviceCommand]
  );

  /**
   * Explicit Preset Apply runner: never implies atomic completion,
   * tracks succeeded / failed / skipped per device cleanly.
   */
  const sendCommandBatch = useCallback(
    async (
      modeId: string,
      targets: PresetApplyTarget[],
      useDemoAdapter: boolean
    ): Promise<PresetApplyResult> => {
      const succeededIds: string[] = [];
      const failed: { deviceId: string; deviceName: string; reason: string }[] = [];
      const skipped: { deviceId: string; deviceName: string; reason: string }[] = [];

      for (const target of targets) {
        if (!target.eligible) {
          skipped.push({
            deviceId: target.deviceId,
            deviceName: target.deviceName,
            reason: target.skipReason || 'Not eligible for preset automation',
          });
          continue;
        }

        const ok = await sendDeviceCommand(
          target.deviceId,
          target.targetAction,
          useDemoAdapter
        );
        if (ok) {
          succeededIds.push(target.deviceId);
        } else {
          const pendingErr =
            useAppStore.getState().pendingCommands[target.deviceId]?.errorMessage ||
            'Device offline or command rejected';
          failed.push({
            deviceId: target.deviceId,
            deviceName: target.deviceName,
            reason: pendingErr,
          });
        }
      }

      return { modeId, succeededIds, failed, skipped };
    },
    [sendDeviceCommand]
  );

  return {
    status: btState.status,
    deviceName: btState.deviceName,
    deviceAddress: btState.deviceAddress,
    errorMessage: btState.errorMessage,
    lastConnectedAt: btState.lastConnectedAt,
    isDemo: btState.isDemo,
    availability: getBluetoothAvailability(),
    scan,
    connect,
    disconnect,
    sendDeviceCommand,
    sendCommandBatch,
  };
}
