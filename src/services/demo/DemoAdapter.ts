// ============================================================
// ISOLATED DEMO ADAPTER — Deterministic Simulator & Namespace
// Uses its own 'home-automation-demo-v1' storage key and NEVER
// touches Web Bluetooth, apiClient, or Live hardware storage.
// ============================================================
import type { Device, EnergySample, Room } from '../../models/types';
import {
  DEMO_DEVICES,
  DEMO_ROOMS,
  buildDeterministicDemoEnergySeries,
} from '../../models/demoSeed';
import { appendBoundedSample, clampBrightness, clampCelsius } from '../../models/capabilities';

export const DEMO_STORAGE_KEY = 'home-automation-demo-v1';

export interface DemoSnapshot {
  version: number;
  devices: Device[];
  rooms: Room[];
  gateLocked: boolean;
  cameraOnline: boolean;
  energySamples: EnergySample[];
}

function createInitialSnapshot(): DemoSnapshot {
  return {
    version: 2,
    devices: DEMO_DEVICES.map((d) => ({ ...d, capabilities: d.capabilities ? { ...d.capabilities } : undefined })),
    rooms: DEMO_ROOMS.map((r) => ({ ...r, deviceIds: [...r.deviceIds] })),
    gateLocked: true,
    cameraOnline: true,
    energySamples: buildDeterministicDemoEnergySeries(),
  };
}

export class IsolatedDemoAdapter {
  private readonly storageKey: string;

  constructor(storageKey = DEMO_STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  public loadSnapshot(): DemoSnapshot {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(this.storageKey) : null;
      if (!raw) {
        const fresh = createInitialSnapshot();
        this.saveSnapshot(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw) as Partial<DemoSnapshot>;
      if (!Array.isArray(parsed.devices) || !Array.isArray(parsed.rooms) || (parsed.version ?? 1) < 2) {
        const fresh = createInitialSnapshot();
        this.saveSnapshot(fresh);
        return fresh;
      }
      return {
        version: 2,
        devices: parsed.devices,
        rooms: parsed.rooms,
        gateLocked: typeof parsed.gateLocked === 'boolean' ? parsed.gateLocked : true,
        cameraOnline: typeof parsed.cameraOnline === 'boolean' ? parsed.cameraOnline : true,
        energySamples:
          Array.isArray(parsed.energySamples) && parsed.energySamples.length >= 2
            ? parsed.energySamples
            : buildDeterministicDemoEnergySeries(),
      };
    } catch {
      return createInitialSnapshot();
    }
  }

  public saveSnapshot(snapshot: DemoSnapshot): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.storageKey, JSON.stringify(snapshot));
      }
    } catch {
      // ignore storage quota limits
    }
  }

  public resetSnapshot(): DemoSnapshot {
    const fresh = createInitialSnapshot();
    this.saveSnapshot(fresh);
    return fresh;
  }

  /**
   * Deterministic Demo command execution (zero hardware or backend calls).
   */
  public async executeSwitchCommand(
    deviceId: string,
    action: 'on' | 'off',
    delayMs = 140
  ): Promise<{ ok: true; state: 'on' | 'off'; confirmedAt: string }> {
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    const confirmedAt = new Date().toISOString();
    const snap = this.loadSnapshot();
    const updatedDevices = snap.devices.map((d) =>
      d.id === deviceId
        ? {
            ...d,
            confirmedState: action,
            pendingState: null,
            errorMessage: null,
            lastConfirmedAt: confirmedAt,
          }
        : d
    );
    const activeWatts = estimateDemoLoadWatts(updatedDevices);
    const nextSamples = appendBoundedSample(snap.energySamples, {
      timestamp: Date.now(),
      watts: activeWatts,
    });
    this.saveSnapshot({
      ...snap,
      devices: updatedDevices,
      energySamples: nextSamples,
    });
    return { ok: true, state: action, confirmedAt };
  }

  public updateDimmer(
    deviceId: string,
    brightness: number,
    kelvin?: number,
    rgbHex?: string
  ): DemoSnapshot {
    const snap = this.loadSnapshot();
    const clampedBrightness = clampBrightness(brightness, 0, 100, 1);
    const nextState: 'on' | 'off' = clampedBrightness > 0 ? 'on' : 'off';
    const confirmedAt = new Date().toISOString();

    const updatedDevices = snap.devices.map((d) => {
      if (d.id !== deviceId) return d;
      const prevDimmer = d.capabilities?.dimmer;
      return {
        ...d,
        confirmedState: nextState,
        pendingState: null,
        lastConfirmedAt: confirmedAt,
        capabilities: {
          canSwitch: true,
          ...d.capabilities,
          dimmer: {
            min: prevDimmer?.min ?? 0,
            max: prevDimmer?.max ?? 100,
            step: prevDimmer?.step ?? 1,
            kelvinMin: prevDimmer?.kelvinMin ?? 2700,
            kelvinMax: prevDimmer?.kelvinMax ?? 6000,
            supportsRgb: prevDimmer?.supportsRgb ?? true,
            brightness: clampedBrightness,
            kelvin: kelvin ?? prevDimmer?.kelvin ?? 3200,
            rgbHex: rgbHex ?? prevDimmer?.rgbHex,
          },
        },
      };
    });

    const nextSnap: DemoSnapshot = {
      ...snap,
      devices: updatedDevices,
      energySamples: appendBoundedSample(snap.energySamples, {
        timestamp: Date.now(),
        watts: estimateDemoLoadWatts(updatedDevices),
      }),
    };
    this.saveSnapshot(nextSnap);
    return nextSnap;
  }

  public updateThermostat(deviceId: string, targetTempC: number): DemoSnapshot {
    const snap = this.loadSnapshot();
    const confirmedAt = new Date().toISOString();
    const updatedDevices = snap.devices.map((d) => {
      if (d.id !== deviceId) return d;
      const prevTherm = d.capabilities?.thermostat;
      const clamped = clampCelsius(
        targetTempC,
        prevTherm?.minC ?? 16,
        prevTherm?.maxC ?? 30,
        prevTherm?.stepC ?? 0.5
      );
      return {
        ...d,
        lastConfirmedAt: confirmedAt,
        capabilities: {
          canSwitch: true,
          ...d.capabilities,
          thermostat: {
            minC: prevTherm?.minC ?? 16,
            maxC: prevTherm?.maxC ?? 30,
            stepC: prevTherm?.stepC ?? 0.5,
            measuredTempC: prevTherm?.measuredTempC ?? 23.4,
            mode: prevTherm?.mode ?? 'Cooling',
            targetTempC: clamped,
          },
        },
      };
    });
    const nextSnap: DemoSnapshot = { ...snap, devices: updatedDevices };
    this.saveSnapshot(nextSnap);
    return nextSnap;
  }
}

export function estimateDemoLoadWatts(devices: Device[]): number {
  let watts = 24; // Standby smart hub + sensors
  for (const d of devices) {
    if (d.confirmedState !== 'on') continue;
    if (d.category === 'lighting') {
      const pct = d.capabilities?.dimmer?.brightness ?? 100;
      watts += Math.round((24 * pct) / 100);
    } else if (d.category === 'climate') {
      watts += 820;
    } else if (d.category === 'fan') {
      watts += 48;
    } else if (d.category === 'entertainment') {
      watts += 115;
    } else if (d.category === 'outlet') {
      watts += 90;
    } else {
      watts += 35;
    }
  }
  return watts;
}

export const demoAdapter = new IsolatedDemoAdapter();
