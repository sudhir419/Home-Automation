// ============================================================
// CAPABILITIES, CONVERSIONS, ENERGY & MIGRATION HELPERS
// Pure, framework-agnostic functions (100% unit-testable)
// ============================================================
import type {
  Device,
  DeviceCapabilities,
  DeviceState,
  EnergySample,
  PendingCommand,
  UserPreferences,
} from './types';

// ---- Temperature Conversions & Thermostat Math --------------------------------

export function celsiusToFahrenheit(c: number): number {
  return (c * 9) / 5 + 32;
}

export function fahrenheitToCelsius(f: number): number {
  return ((f - 32) * 5) / 9;
}

export function snapToStep(value: number, step: number, min = 0): number {
  if (!Number.isFinite(step) || step <= 0) return value;
  const steps = Math.round((value - min) / step);
  const snapped = min + steps * step;
  return Math.round(snapped * 1000) / 1000;
}

export function clampCelsius(
  valueC: number,
  minC = 16,
  maxC = 30,
  stepC = 0.5
): number {
  if (!Number.isFinite(valueC)) return minC;
  const clamped = Math.max(minC, Math.min(maxC, valueC));
  const snapped = snapToStep(clamped, stepC, minC);
  return Math.max(minC, Math.min(maxC, snapped));
}

export function formatTemperature(
  tempC: number | null | undefined,
  unit: 'C' | 'F'
): string {
  if (tempC === null || tempC === undefined || !Number.isFinite(tempC)) {
    return '--';
  }
  if (unit === 'F') {
    return `${Math.round(celsiusToFahrenheit(tempC))}°F`;
  }
  return `${tempC.toFixed(1)}°C`;
}

export const THERMOSTAT_START_ANGLE = 135; // Bottom-left
export const THERMOSTAT_END_ANGLE = 405;   // Bottom-right (270° sweep)

export function temperatureToAngle(
  tempC: number,
  minC = 16,
  maxC = 30
): number {
  const span = maxC - minC || 1;
  const ratio = Math.max(0, Math.min(1, (tempC - minC) / span));
  return THERMOSTAT_START_ANGLE + ratio * (THERMOSTAT_END_ANGLE - THERMOSTAT_START_ANGLE);
}

export function angleToTemperature(
  dialDeg: number,
  minC = 16,
  maxC = 30,
  stepC = 0.5
): number {
  const clampedDeg = Math.max(
    THERMOSTAT_START_ANGLE,
    Math.min(THERMOSTAT_END_ANGLE, dialDeg)
  );
  const ratio =
    (clampedDeg - THERMOSTAT_START_ANGLE) /
    (THERMOSTAT_END_ANGLE - THERMOSTAT_START_ANGLE);
  return clampCelsius(minC + ratio * (maxC - minC), minC, maxC, stepC);
}

// ---- Dimmer Clamping ----------------------------------------------------------

export function clampBrightness(
  value: number,
  min = 0,
  max = 100,
  step = 1
): number {
  if (!Number.isFinite(value)) return min;
  const clamped = Math.max(min, Math.min(max, value));
  const snapped = snapToStep(clamped, step, min);
  return Math.max(min, Math.min(max, Math.round(snapped)));
}

// ---- Bounded Telemetry Buffer & Trapezoidal Energy Integration ----------------

export const MAX_ENERGY_SAMPLES = 60;
export const DEFAULT_MAX_GAP_MS = 5 * 60_000; // 5 minutes; do not bridge gaps wider than this

export function appendBoundedSample(
  buffer: EnergySample[],
  sample: EnergySample,
  maxLength = MAX_ENERGY_SAMPLES
): EnergySample[] {
  if (!Number.isFinite(sample.timestamp) || !Number.isFinite(sample.watts) || sample.watts < 0) {
    return buffer;
  }
  const cleanBuffer = buffer.filter(
    (s) => Number.isFinite(s.timestamp) && Number.isFinite(s.watts) && s.watts >= 0
  );
  const last = cleanBuffer[cleanBuffer.length - 1];
  if (last && sample.timestamp < last.timestamp) {
    // Discard out-of-order stale ticks rather than corrupting integration order
    return cleanBuffer;
  }
  const next =
    last && sample.timestamp === last.timestamp
      ? [...cleanBuffer.slice(0, -1), sample]
      : [...cleanBuffer, sample];
  return next.length > maxLength ? next.slice(next.length - maxLength) : next;
}

/**
 * Integrates instantaneous power samples (W) into energy (kWh) via trapezoidal rule:
 *   kWh += ((P_i + P_{i+1}) / 2) * (elapsedHours) / 1000
 * Explicitly skips intervals exceeding maxGapMs so offline/suspended gaps
 * are never interpolated into fake energy usage.
 */
export function computeTrapezoidalEnergyKWh(
  samples: EnergySample[],
  maxGapMs = DEFAULT_MAX_GAP_MS
): { kWh: number; elapsedHours: number; skippedGaps: number } {
  if (!samples || samples.length < 2) {
    return { kWh: 0, elapsedHours: 0, skippedGaps: 0 };
  }

  let kWh = 0;
  let elapsedHours = 0;
  let skippedGaps = 0;

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    if (
      !Number.isFinite(a.timestamp) ||
      !Number.isFinite(b.timestamp) ||
      !Number.isFinite(a.watts) ||
      !Number.isFinite(b.watts)
    ) {
      continue;
    }

    const dtMs = b.timestamp - a.timestamp;
    if (dtMs <= 0) continue;
    if (dtMs > maxGapMs) {
      skippedGaps += 1;
      continue;
    }

    const dtHours = dtMs / 3_600_000;
    const avgWatts = (Math.max(0, a.watts) + Math.max(0, b.watts)) / 2;
    kWh += (avgWatts * dtHours) / 1000;
    elapsedHours += dtHours;
  }

  return {
    kWh: Math.round(kWh * 10000) / 10000,
    elapsedHours: Math.round(elapsedHours * 10000) / 10000,
    skippedGaps,
  };
}

// ---- Device Capability & Truth Reconciliation --------------------------------

export function getEffectiveCapabilities(device: Device): DeviceCapabilities {
  if (device.capabilities) return device.capabilities;

  if (device.category === 'lighting') {
    return {
      canSwitch: true,
      dimmer:
        device.support === 'demo'
          ? {
              min: 0,
              max: 100,
              step: 1,
              brightness: device.confirmedState === 'on' ? 75 : 0,
              kelvin: 3200,
              kelvinMin: 2700,
              kelvinMax: 6000,
              supportsRgb: true,
              rgbHex: '#FDBA74',
            }
          : undefined,
    };
  }

  if (device.category === 'climate') {
    return {
      canSwitch: true,
      thermostat: {
        minC: 16,
        maxC: 30,
        stepC: 0.5,
        measuredTempC: 23.4,
        targetTempC: 21.5,
        mode: 'Cooling',
      },
    };
  }

  return { canSwitch: true };
}

export function isDeviceOnlineOrConfirmed(state: DeviceState): boolean {
  return state === 'on' || state === 'off';
}

export function reconcileCommandAck(
  device: Device,
  confirmedState: DeviceState,
  confirmedAtIso = new Date().toISOString()
): Device {
  return {
    ...device,
    confirmedState,
    pendingState: null,
    errorMessage: null,
    lastConfirmedAt: confirmedAtIso,
  };
}

/**
 * Restores previousConfirmedState on command failure without coercing 'unknown'
 * into 'off', 'locked', or 'zero'.
 */
export function rollbackCommandFailure(
  device: Device,
  pending: PendingCommand | undefined,
  errorMessage: string
): Device {
  const restoredState =
    pending?.previousConfirmedState ??
    (device.confirmedState === 'pending' ? 'unknown' : device.confirmedState);

  return {
    ...device,
    confirmedState: restoredState,
    pendingState: null,
    errorMessage,
  };
}

// ---- Additive Versioned Persistence Migration (v0 / v1 -> v2) ----------------

export const APP_STORE_VERSION = 2;

export function migratePersistedAppState(
  persistedState: unknown,
  _fromVersion: number
): Record<string, unknown> {
  const raw =
    persistedState && typeof persistedState === 'object'
      ? (persistedState as Record<string, unknown>)
      : {};

  const prevPrefs =
    raw.preferences && typeof raw.preferences === 'object'
      ? (raw.preferences as Partial<UserPreferences>)
      : {};

  const prevBt =
    raw.bluetooth && typeof raw.bluetooth === 'object'
      ? (raw.bluetooth as Record<string, unknown>)
      : {};

  const migratedPrefs: UserPreferences = {
    theme: prevPrefs.theme ?? 'system',
    demoMode: typeof prevPrefs.demoMode === 'boolean' ? prevPrefs.demoMode : true,
    defaultRoomId: prevPrefs.defaultRoomId ?? null,
    tempUnit: prevPrefs.tempUnit === 'F' ? 'F' : 'C',
    showIntro: typeof prevPrefs.showIntro === 'boolean' ? prevPrefs.showIntro : true,
    reducedMotion: typeof prevPrefs.reducedMotion === 'boolean' ? prevPrefs.reducedMotion : false,
    motionPreference:
      prevPrefs.motionPreference ??
      (prevPrefs.reducedMotion ? 'reduced' : 'system'),
    activeMode: prevPrefs.activeMode ?? 'morning',
    highContrastFloorplan: Boolean(prevPrefs.highContrastFloorplan),
    pinnedDeviceIds: Array.isArray(prevPrefs.pinnedDeviceIds) ? prevPrefs.pinnedDeviceIds : [],
    cardOrderIds: Array.isArray(prevPrefs.cardOrderIds) ? prevPrefs.cardOrderIds : [],
  };

  // Preserve devices cleanly, normalizing missing additive fields without mutating confirmedState
  const rawDevices = Array.isArray(raw.devices) ? raw.devices : undefined;
  const migratedDevices = rawDevices?.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry;
    const d = entry as Partial<Device>;
    return {
      ...d,
      pendingState: null, // Never rehydrate stale in-flight spinners on boot
      lastConfirmedAt: d.lastConfirmedAt ?? null,
    };
  });

  return {
    ...raw,
    ...(migratedDevices ? { devices: migratedDevices } : {}),
    preferences: migratedPrefs,
    bluetooth: {
      ...prevBt,
      status: 'disconnected', // Hardware must re-confirm after restart
      deviceName: prevBt.deviceName ?? null,
      deviceAddress: prevBt.deviceAddress ?? null,
      errorMessage: null,
      lastConnectedAt: prevBt.lastConnectedAt ?? null,
      isDemo: Boolean(migratedPrefs.demoMode),
    },
    pendingCommands: {}, // Do not carry transient in-flight map across reload
  };
}
