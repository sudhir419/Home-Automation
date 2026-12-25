import test from 'node:test';
import assert from 'node:assert/strict';

import {
  APP_STORE_VERSION,
  angleToTemperature,
  appendBoundedSample,
  celsiusToFahrenheit,
  clampBrightness,
  clampCelsius,
  computeTrapezoidalEnergyKWh,
  fahrenheitToCelsius,
  formatTemperature,
  migratePersistedAppState,
  reconcileCommandAck,
  rollbackCommandFailure,
  temperatureToAngle,
} from '../src/models/capabilities';
import { DEMO_STORAGE_KEY, IsolatedDemoAdapter } from '../src/services/demo/DemoAdapter';
import { getBLEConfig, saveBLEConfig } from '../src/services/bluetooth/bleConfig';
import { SPATIAL_MODES } from '../src/styles/modes';
import { MATRIX_CONFIG } from '../src/styles/matrixConfig';
import { showToast, subscribeToasts, dismissToast } from '../src/hooks/useToast';
import type { Device } from '../src/models/types';

// Minimal in-memory localStorage mock for Node test runtime
function installMockStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(k: string) {
      return store.has(k) ? store.get(k)! : null;
    },
    setItem(k: string, v: string) {
      store.set(k, String(v));
    },
    removeItem(k: string) {
      store.delete(k);
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
  };
  return store;
}

test('temperature conversions and clamping respect step and bounds', () => {
  assert.equal(celsiusToFahrenheit(20), 68);
  assert.equal(Math.round(fahrenheitToCelsius(68) * 10) / 10, 20);
  assert.equal(clampCelsius(10, 16, 30, 0.5), 16);
  assert.equal(clampCelsius(42, 16, 30, 0.5), 30);
  assert.equal(clampCelsius(21.74, 16, 30, 0.5), 21.5);
  assert.equal(clampCelsius(NaN, 16, 30, 0.5), 16);
  assert.equal(formatTemperature(null, 'C'), '--');
  assert.equal(formatTemperature(20, 'F'), '68°F');
});

test('rotary thermostat angle and temperature round-trip accurately', () => {
  const minAngle = temperatureToAngle(16, 16, 30);
  const maxAngle = temperatureToAngle(30, 16, 30);
  assert.equal(angleToTemperature(minAngle, 16, 30, 0.5), 16);
  assert.equal(angleToTemperature(maxAngle, 16, 30, 0.5), 30);
  // Clamping across dead-zone bounds never wraps
  assert.equal(angleToTemperature(minAngle - 40, 16, 30, 0.5), 16);
  assert.equal(angleToTemperature(maxAngle + 40, 16, 30, 0.5), 30);
});

test('dimmer clamping stays bounded within 0..100 step', () => {
  assert.equal(clampBrightness(-15, 0, 100, 1), 0);
  assert.equal(clampBrightness(140, 0, 100, 1), 100);
  assert.equal(clampBrightness(52.4, 0, 100, 5), 50);
  assert.equal(clampBrightness(NaN, 0, 100, 1), 0);
});

test('trapezoidal energy integration calculates accurate kWh and skips wide gaps', () => {
  const t0 = 1_700_000_000_000;
  // 1000W constant over 1 hour broken into two 30-min intervals would exceed 5m gap;
  // Use 4-minute slices: 1000W constant for 12 minutes (0.2h) = 0.2 kWh
  const samples = [
    { timestamp: t0, watts: 1000 },
    { timestamp: t0 + 4 * 60_000, watts: 1000 },
    { timestamp: t0 + 8 * 60_000, watts: 1000 },
    { timestamp: t0 + 12 * 60_000, watts: 1000 },
    // 20 minute outage gap (should NOT be bridged into fake consumption)
    { timestamp: t0 + 32 * 60_000, watts: 1000 },
    { timestamp: t0 + 36 * 60_000, watts: 1000 },
  ];
  const res = computeTrapezoidalEnergyKWh(samples);
  // Active windows = 16 mins total = 0.2667 hr at 1000W = 0.2667 kWh
  assert.equal(res.skippedGaps, 1);
  assert.ok(Math.abs(res.kWh - 0.2667) < 0.001, `Expected ~0.2667 kWh, got ${res.kWh}`);
});

test('bounded sample buffer trims cleanly and ignores out-of-order stale ticks', () => {
  const buf = appendBoundedSample(
    [
      { timestamp: 1000, watts: 100 },
      { timestamp: 2000, watts: 200 },
    ],
    { timestamp: 1500, watts: 999 }, // Out-of-order
    3
  );
  assert.equal(buf.length, 2);

  let full = buf;
  for (let i = 1; i <= 5; i++) {
    full = appendBoundedSample(full, { timestamp: 2000 + i * 1000, watts: 100 + i }, 4);
  }
  assert.equal(full.length, 4);
  assert.equal(full[0].timestamp, 4000);
});

test('command reconciliation and failure rollback never convert unknown into off', () => {
  const dev: Device = {
    id: 'light-living',
    name: 'Living Light',
    category: 'lighting',
    roomId: 'living',
    icon: 'Lightbulb',
    commandOn: null,
    commandOff: null,
    support: 'unconfigured',
    confirmedState: 'unknown',
    pendingState: 'on',
    errorMessage: null,
    scheduleIds: [],
    addedAt: '2026-01-01T00:00:00.000Z',
  };

  const rolledBack = rollbackCommandFailure(
    dev,
    {
      deviceId: 'light-living',
      requestedState: 'on',
      previousConfirmedState: 'unknown',
      startedAt: Date.now(),
      status: 'pending',
      errorMessage: null,
    },
    'Hardware offline'
  );
  assert.equal(rolledBack.confirmedState, 'unknown');
  assert.equal(rolledBack.pendingState, null);
  assert.equal(rolledBack.errorMessage, 'Hardware offline');

  const acked = reconcileCommandAck(rolledBack, 'on', '2026-12-25T10:00:00.000Z');
  assert.equal(acked.confirmedState, 'on');
  assert.equal(acked.errorMessage, null);
  assert.equal(acked.lastConfirmedAt, '2026-12-25T10:00:00.000Z');
});

test('store migration from v0/v1 to v2 is additive, preserves devices, and clears stale pending', () => {
  const migrated = migratePersistedAppState(
    {
      devices: [
        {
          id: 'light-1',
          name: 'Hallway Light',
          confirmedState: 'unknown',
          pendingState: 'on',
        },
      ],
      preferences: {
        theme: 'dark',
        demoMode: false,
        tempUnit: 'F',
        reducedMotion: true,
      },
      bluetooth: {
        status: 'connected',
        deviceName: 'ESP32',
      },
    },
    0
  );

  assert.equal(APP_STORE_VERSION, 2);
  const devs = migrated.devices as Device[];
  assert.equal(devs[0].confirmedState, 'unknown');
  assert.equal(devs[0].pendingState, null);
  const bt = migrated.bluetooth as { status: string; deviceName: string };
  assert.equal(bt.status, 'disconnected');
  assert.equal(bt.deviceName, 'ESP32');
  const prefs = migrated.preferences as { tempUnit: string; motionPreference: string };
  assert.equal(prefs.tempUnit, 'F');
  assert.equal(prefs.motionPreference, 'reduced');
});

test('IsolatedDemoAdapter isolates storage and never leaks to Live store key', async () => {
  const store = installMockStorage();
  const adapter = new IsolatedDemoAdapter();
  const snap1 = adapter.loadSnapshot();
  assert.equal(snap1.rooms.length, 4); // Living Room, Bedroom, Kitchen, Studio
  assert.ok(store.has(DEMO_STORAGE_KEY));
  assert.ok(!store.has('home-automation-state'));

  await adapter.executeSwitchCommand('demo-light-bedroom', 'on', 0);
  const updated = adapter.loadSnapshot();
  const bedroomLight = updated.devices.find((d) => d.id === 'demo-light-bedroom');
  assert.equal(bedroomLight?.confirmedState, 'on');

  const afterTherm = adapter.updateThermostat('demo-ac-living', 99);
  const ac = afterTherm.devices.find((d) => d.id === 'demo-ac-living');
  assert.equal(ac?.capabilities?.thermostat?.targetTempC, 30);
});

test('BLE config migrates legacy bleConfig key and keeps UUIDs synchronized', () => {
  const store = installMockStorage({
    bleConfig: JSON.stringify({
      serviceUUID: 'custom-service-uuid',
      txCharUUID: 'custom-tx-uuid',
    }),
  });
  const loaded = getBLEConfig();
  assert.equal(loaded.serviceUUID, 'custom-service-uuid');
  assert.equal(loaded.txCharUUID, 'custom-tx-uuid');
  assert.ok(store.has('ble-config'));

  saveBLEConfig({ serviceUUID: 'new-service', txCharUUID: 'new-tx' });
  assert.equal(getBLEConfig().serviceUUID, 'new-service');
  assert.equal(JSON.parse(store.get('bleConfig')!).txCharUUID, 'new-tx');
});

test('five spatial modes carry exact tuned spring constants', () => {
  assert.deepEqual(SPATIAL_MODES.morning.spring, { type: 'spring', stiffness: 190, damping: 24, mass: 1.0 });
  assert.deepEqual(SPATIAL_MODES.focus.spring, { type: 'spring', stiffness: 320, damping: 34, mass: 0.85 });
  assert.deepEqual(SPATIAL_MODES.cinema.spring, { type: 'spring', stiffness: 145, damping: 24, mass: 1.1 });
  assert.deepEqual(SPATIAL_MODES.eco.spring, { type: 'spring', stiffness: 225, damping: 30, mass: 1.05 });
  assert.deepEqual(SPATIAL_MODES.party.spring, { type: 'spring', stiffness: 300, damping: 27, mass: 0.9 });
});

test('matrix cursor config uses balanced medium halo radius and clean link density', () => {
  assert.ok(MATRIX_CONFIG.ringRadiusDesktop >= 110 && MATRIX_CONFIG.ringRadiusDesktop <= 130);
  assert.ok(MATRIX_CONFIG.ringRadiusMobile >= 75 && MATRIX_CONFIG.ringRadiusMobile <= 92);
  assert.ok(MATRIX_CONFIG.linkDistance >= 75 && MATRIX_CONFIG.linkDistance <= 90);
  assert.ok(MATRIX_CONFIG.linkMaxAlpha >= 0.3 && MATRIX_CONFIG.linkMaxAlpha <= 0.4);
});

test('toast store deduplicates identical rapid messages and bounds stack to 3', () => {
  let latest: { id: string; message: string }[] = [];
  const unsub = subscribeToasts((t) => {
    latest = t;
  });

  showToast('Turned ON 4/4 lights', 'success', 50);
  showToast('Turned ON 4/4 lights', 'success', 50);
  showToast('Turned ON 4/4 lights', 'success', 50);
  assert.equal(latest.length, 1);

  showToast('Change 1', 'info', 50);
  showToast('Change 2', 'info', 50);
  showToast('Change 3', 'info', 50);
  assert.equal(latest.length, 3);
  assert.equal(latest[2].message, 'Change 3');

  for (const item of [...latest]) dismissToast(item.id);
  unsub();
});
