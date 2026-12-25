// ============================================================
// APP STORE — Zustand global state
// Strictly separates:
//   1. Live device truth & confirmed timestamps ('home-automation-state', v2)
//   2. In-flight pending commands & failure rollback state (ephemeral)
//   3. Isolated Demo environment ('home-automation-demo-v1', via DemoAdapter)
//   4. UI Preferences (theme, motionPreference, tempUnit, pin/order)
// ============================================================
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  Device,
  Room,
  Schedule,
  BluetoothState,
  ActivityEvent,
  UserPreferences,
  DeviceState,
  PendingCommand,
  EnergySample,
} from '../models/types';
import { DEFAULT_DEVICES, DEFAULT_ROOMS, DEFAULT_SCHEDULES } from '../models/seed';
import {
  APP_STORE_VERSION,
  appendBoundedSample,
  clampBrightness,
  clampCelsius,
  migratePersistedAppState,
  reconcileCommandAck,
  rollbackCommandFailure,
} from '../models/capabilities';
import {
  demoAdapter,
  type DemoSnapshot,
  estimateDemoLoadWatts,
} from '../services/demo/DemoAdapter';
import { getDeviceWatts } from '../services/electricity/electricityService';

// ---------- helpers ----------
function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function calculateLiveWatts(devices: Device[]): number {
  let watts = 0;
  for (const d of devices) {
    if (d.confirmedState === 'on') {
      watts += getDeviceWatts(d);
    }
  }
  return watts;
}

// ---------- state shape ----------
interface AppState {
  // Live hardware domain
  devices: Device[];
  rooms: Room[];
  schedules: Schedule[];
  activity: ActivityEvent[];
  liveEnergySamples: EnergySample[];

  // In-flight command tracking (never persisted stale)
  pendingCommands: Record<string, PendingCommand>;

  // Isolated Demo snapshot (persisted only in 'home-automation-demo-v1')
  demoSnapshot: DemoSnapshot;

  // Bluetooth status
  bluetooth: BluetoothState;

  // UI Preferences (completely decoupled from device state)
  preferences: UserPreferences;

  // ---------- Command lifecycle actions ----------
  beginDeviceCommand: (id: string, requestedState: DeviceState, isDemo?: boolean) => void;
  confirmDeviceCommand: (id: string, confirmedState: DeviceState, isDemo?: boolean) => void;
  failDeviceCommand: (id: string, errorMessage: string, isDemo?: boolean) => void;

  // ---------- Direct Device actions ----------
  setDeviceState: (id: string, state: DeviceState) => void;
  setPendingState: (id: string, state: DeviceState | null) => void;
  setDeviceError: (id: string, msg: string | null) => void;
  updateDeviceDimmer: (
    id: string,
    patch: { brightness: number; kelvin?: number; rgbHex?: string },
    isDemo?: boolean
  ) => void;
  updateDeviceThermostat: (id: string, targetTempC: number, isDemo?: boolean) => void;
  addDevice: (
    device: Omit<
      Device,
      'id' | 'confirmedState' | 'pendingState' | 'errorMessage' | 'scheduleIds' | 'addedAt'
    >
  ) => void;
  updateDevice: (id: string, patch: Partial<Device>) => void;
  removeDevice: (id: string) => void;

  // ---------- Demo domain actions ----------
  setDemoGateLocked: (locked: boolean) => void;
  recordLiveEnergySample: () => void;

  // ---------- Room actions ----------
  addRoom: (room: Omit<Room, 'id' | 'deviceIds'>) => void;
  updateRoom: (id: string, patch: Partial<Room>) => void;

  // ---------- Schedule actions ----------
  addSchedule: (schedule: Omit<Schedule, 'id' | 'createdAt' | 'executionScope'>) => void;
  updateSchedule: (id: string, patch: Partial<Schedule>) => void;
  deleteSchedule: (id: string) => void;
  toggleSchedule: (id: string) => void;

  // ---------- Bluetooth actions ----------
  setBluetooth: (patch: Partial<BluetoothState>) => void;

  // ---------- Activity ----------
  addActivity: (event: Omit<ActivityEvent, 'id' | 'timestamp'>) => void;
  clearActivity: () => void;

  // ---------- Preferences & Card Customization ----------
  setPreference: <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => void;
  togglePinDevice: (deviceId: string) => void;
  setCardOrder: (deviceIds: string[]) => void;
  resetCardPreferences: () => void;
  resetDemoData: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // --- initial state ---
      devices: DEFAULT_DEVICES,
      rooms: DEFAULT_ROOMS,
      schedules: DEFAULT_SCHEDULES,
      activity: [],
      liveEnergySamples: [],
      pendingCommands: {},
      demoSnapshot: demoAdapter.loadSnapshot(),

      bluetooth: {
        status: 'disconnected',
        deviceName: null,
        deviceAddress: null,
        errorMessage: null,
        lastConnectedAt: null,
        isDemo: true,
      },

      preferences: {
        theme: 'system',
        demoMode: true,
        defaultRoomId: null,
        tempUnit: 'C',
        showIntro: true,
        reducedMotion: false,
        motionPreference: 'system',
        activeMode: 'morning',
        highContrastFloorplan: false,
        pinnedDeviceIds: [],
        cardOrderIds: [],
      },

      // --- Command lifecycle (optimistic pending + ACK + rollback) ---
      beginDeviceCommand: (id, requestedState, isDemo = false) =>
        set((s) => {
          const list = isDemo ? s.demoSnapshot.devices : s.devices;
          const target = list.find((d) => d.id === id);
          if (!target) return s;

          const pendingEntry: PendingCommand = {
            deviceId: id,
            requestedState,
            previousConfirmedState: target.confirmedState,
            startedAt: Date.now(),
            status: 'pending',
            errorMessage: null,
          };

          const updateList = list.map((d) =>
            d.id === id ? { ...d, pendingState: requestedState, errorMessage: null } : d
          );

          if (isDemo) {
            return {
              pendingCommands: { ...s.pendingCommands, [id]: pendingEntry },
              demoSnapshot: { ...s.demoSnapshot, devices: updateList },
            };
          }
          return {
            pendingCommands: { ...s.pendingCommands, [id]: pendingEntry },
            devices: updateList,
          };
        }),

      confirmDeviceCommand: (id, confirmedState, isDemo = false) =>
        set((s) => {
          const ts = nowIso();
          const { [id]: _cleared, ...restPending } = s.pendingCommands;
          void _cleared;

          if (isDemo) {
            const nextDevices = s.demoSnapshot.devices.map((d) =>
              d.id === id ? reconcileCommandAck(d, confirmedState, ts) : d
            );
            const nextSnap: DemoSnapshot = {
              ...s.demoSnapshot,
              devices: nextDevices,
              energySamples: appendBoundedSample(s.demoSnapshot.energySamples, {
                timestamp: Date.now(),
                watts: estimateDemoLoadWatts(nextDevices),
              }),
            };
            demoAdapter.saveSnapshot(nextSnap);
            return {
              pendingCommands: restPending,
              demoSnapshot: nextSnap,
            };
          }

          const nextDevices = s.devices.map((d) =>
            d.id === id ? reconcileCommandAck(d, confirmedState, ts) : d
          );
          return {
            pendingCommands: restPending,
            devices: nextDevices,
            liveEnergySamples: appendBoundedSample(s.liveEnergySamples, {
              timestamp: Date.now(),
              watts: calculateLiveWatts(nextDevices),
            }),
          };
        }),

      failDeviceCommand: (id, errorMessage, isDemo = false) =>
        set((s) => {
          const pending = s.pendingCommands[id];
          const nextPendingMap: Record<string, PendingCommand> = pending
            ? {
                ...s.pendingCommands,
                [id]: { ...pending, status: 'failed', errorMessage },
              }
            : s.pendingCommands;

          if (isDemo) {
            const nextDevices = s.demoSnapshot.devices.map((d) =>
              d.id === id ? rollbackCommandFailure(d, pending, errorMessage) : d
            );
            return {
              pendingCommands: nextPendingMap,
              demoSnapshot: { ...s.demoSnapshot, devices: nextDevices },
            };
          }

          const nextDevices = s.devices.map((d) =>
            d.id === id ? rollbackCommandFailure(d, pending, errorMessage) : d
          );
          return {
            pendingCommands: nextPendingMap,
            devices: nextDevices,
          };
        }),

      // --- Legacy-compatible Device actions ---
      setDeviceState: (id, state) => {
        const inDemo = get().demoSnapshot.devices.some((d) => d.id === id);
        if (inDemo) {
          get().confirmDeviceCommand(id, state, true);
          return;
        }
        get().confirmDeviceCommand(id, state, false);
      },

      setPendingState: (id, state) => {
        const inDemo = get().demoSnapshot.devices.some((d) => d.id === id);
        if (state) {
          get().beginDeviceCommand(id, state, inDemo);
        } else {
          set((s) => ({
            devices: s.devices.map((d) => (d.id === id ? { ...d, pendingState: null } : d)),
            demoSnapshot: {
              ...s.demoSnapshot,
              devices: s.demoSnapshot.devices.map((d) =>
                d.id === id ? { ...d, pendingState: null } : d
              ),
            },
          }));
        }
      },

      setDeviceError: (id, msg) => {
        const inDemo = get().demoSnapshot.devices.some((d) => d.id === id);
        if (msg) {
          get().failDeviceCommand(id, msg, inDemo);
        } else {
          set((s) => ({
            devices: s.devices.map((d) => (d.id === id ? { ...d, errorMessage: null } : d)),
            demoSnapshot: {
              ...s.demoSnapshot,
              devices: s.demoSnapshot.devices.map((d) =>
                d.id === id ? { ...d, errorMessage: null } : d
              ),
            },
          }));
        }
      },

      updateDeviceDimmer: (id, patch, isDemo = get().preferences.demoMode) => {
        const brightness = clampBrightness(patch.brightness, 0, 100, 1);
        if (isDemo && get().demoSnapshot.devices.some((d) => d.id === id)) {
          const nextSnap = demoAdapter.updateDimmer(id, brightness, patch.kelvin, patch.rgbHex);
          set({ demoSnapshot: nextSnap });
          return;
        }
        set((s) => ({
          devices: s.devices.map((d) => {
            if (d.id !== id) return d;
            const prev = d.capabilities?.dimmer;
            return {
              ...d,
              lastConfirmedAt: nowIso(),
              capabilities: {
                canSwitch: true,
                ...d.capabilities,
                dimmer: {
                  min: prev?.min ?? 0,
                  max: prev?.max ?? 100,
                  step: prev?.step ?? 1,
                  kelvinMin: prev?.kelvinMin ?? 2700,
                  kelvinMax: prev?.kelvinMax ?? 6000,
                  supportsRgb: prev?.supportsRgb ?? true,
                  brightness,
                  kelvin: patch.kelvin ?? prev?.kelvin ?? 3200,
                  rgbHex: patch.rgbHex ?? prev?.rgbHex,
                },
              },
            };
          }),
        }));
      },

      updateDeviceThermostat: (id, targetTempC, isDemo = get().preferences.demoMode) => {
        if (isDemo && get().demoSnapshot.devices.some((d) => d.id === id)) {
          const nextSnap = demoAdapter.updateThermostat(id, targetTempC);
          set({ demoSnapshot: nextSnap });
          return;
        }
        set((s) => ({
          devices: s.devices.map((d) => {
            if (d.id !== id) return d;
            const prev = d.capabilities?.thermostat;
            const clamped = clampCelsius(
              targetTempC,
              prev?.minC ?? 16,
              prev?.maxC ?? 30,
              prev?.stepC ?? 0.5
            );
            return {
              ...d,
              lastConfirmedAt: nowIso(),
              capabilities: {
                canSwitch: true,
                ...d.capabilities,
                thermostat: {
                  minC: prev?.minC ?? 16,
                  maxC: prev?.maxC ?? 30,
                  stepC: prev?.stepC ?? 0.5,
                  measuredTempC: prev?.measuredTempC ?? null,
                  mode: prev?.mode ?? 'Cooling',
                  targetTempC: clamped,
                },
              },
            };
          }),
        }));
      },

      addDevice: (device) => {
        const isDemo = get().preferences.demoMode;
        const newDevice: Device = {
          ...device,
          id: `${isDemo ? 'demo-' : ''}${newId()}`,
          confirmedState: isDemo && device.support === 'demo' ? 'off' : 'unknown',
          pendingState: null,
          errorMessage: null,
          lastConfirmedAt: null,
          scheduleIds: [],
          addedAt: nowIso(),
        };

        if (isDemo) {
          set((s) => {
            const nextSnap: DemoSnapshot = {
              ...s.demoSnapshot,
              devices: [...s.demoSnapshot.devices, newDevice],
              rooms: s.demoSnapshot.rooms.map((r) =>
                r.id === newDevice.roomId
                  ? { ...r, deviceIds: [...r.deviceIds, newDevice.id] }
                  : r
              ),
            };
            demoAdapter.saveSnapshot(nextSnap);
            return { demoSnapshot: nextSnap };
          });
        } else {
          set((s) => ({
            devices: [...s.devices, newDevice],
            rooms: s.rooms.map((r) =>
              r.id === newDevice.roomId
                ? { ...r, deviceIds: [...r.deviceIds, newDevice.id] }
                : r
            ),
          }));
        }

        get().addActivity({
          category: 'system',
          level: 'info',
          title: `Device "${newDevice.name}" added`,
          detail: null,
          isHardwareConfirmed: false,
        });
      },

      updateDevice: (id, patch) =>
        set((s) => {
          const inDemo = s.demoSnapshot.devices.some((d) => d.id === id);
          if (inDemo) {
            const prevDev = s.demoSnapshot.devices.find((d) => d.id === id);
            const nextRoomId = patch.roomId ?? prevDev?.roomId;
            const nextDevices = s.demoSnapshot.devices.map((d) =>
              d.id === id ? { ...d, ...patch } : d
            );
            const nextRooms =
              prevDev && nextRoomId && nextRoomId !== prevDev.roomId
                ? s.demoSnapshot.rooms.map((r) => {
                    if (r.id === prevDev.roomId) {
                      return { ...r, deviceIds: r.deviceIds.filter((did) => did !== id) };
                    }
                    if (r.id === nextRoomId && !r.deviceIds.includes(id)) {
                      return { ...r, deviceIds: [...r.deviceIds, id] };
                    }
                    return r;
                  })
                : s.demoSnapshot.rooms;
            const nextSnap: DemoSnapshot = {
              ...s.demoSnapshot,
              devices: nextDevices,
              rooms: nextRooms,
            };
            demoAdapter.saveSnapshot(nextSnap);
            return { demoSnapshot: nextSnap };
          }

          const prevLive = s.devices.find((d) => d.id === id);
          const nextLiveRoomId = patch.roomId ?? prevLive?.roomId;
          const nextRooms =
            prevLive && nextLiveRoomId && nextLiveRoomId !== prevLive.roomId
              ? s.rooms.map((r) => {
                  if (r.id === prevLive.roomId) {
                    return { ...r, deviceIds: r.deviceIds.filter((did) => did !== id) };
                  }
                  if (r.id === nextLiveRoomId && !r.deviceIds.includes(id)) {
                    return { ...r, deviceIds: [...r.deviceIds, id] };
                  }
                  return r;
                })
              : s.rooms;
          return {
            devices: s.devices.map((d) => (d.id === id ? { ...d, ...patch } : d)),
            rooms: nextRooms,
          };
        }),

      removeDevice: (id) => {
        const inDemo = get().demoSnapshot.devices.some((d) => d.id === id);
        const device = inDemo
          ? get().demoSnapshot.devices.find((d) => d.id === id)
          : get().devices.find((d) => d.id === id);

        if (inDemo) {
          set((s) => {
            const nextSnap: DemoSnapshot = {
              ...s.demoSnapshot,
              devices: s.demoSnapshot.devices.filter((d) => d.id !== id),
              rooms: s.demoSnapshot.rooms.map((r) => ({
                ...r,
                deviceIds: r.deviceIds.filter((did) => did !== id),
              })),
            };
            demoAdapter.saveSnapshot(nextSnap);
            return {
              demoSnapshot: nextSnap,
              schedules: s.schedules.map((sch) => ({
                ...sch,
                deviceIds: sch.deviceIds.filter((did) => did !== id),
              })),
            };
          });
        } else {
          set((s) => ({
            devices: s.devices.filter((d) => d.id !== id),
            rooms: s.rooms.map((r) => ({
              ...r,
              deviceIds: r.deviceIds.filter((did) => did !== id),
            })),
            schedules: s.schedules.map((sch) => ({
              ...sch,
              deviceIds: sch.deviceIds.filter((did) => did !== id),
            })),
          }));
        }

        if (device) {
          get().addActivity({
            category: 'system',
            level: 'warning',
            title: `Device "${device.name}" removed`,
            detail: null,
            isHardwareConfirmed: false,
          });
        }
      },

      setDemoGateLocked: (locked) =>
        set((s) => {
          const nextSnap: DemoSnapshot = { ...s.demoSnapshot, gateLocked: locked };
          demoAdapter.saveSnapshot(nextSnap);
          return { demoSnapshot: nextSnap };
        }),

      recordLiveEnergySample: () =>
        set((s) => ({
          liveEnergySamples: appendBoundedSample(s.liveEnergySamples, {
            timestamp: Date.now(),
            watts: calculateLiveWatts(s.devices),
          }),
        })),

      // --- Room actions ---
      addRoom: (room) => {
        const newRoom: Room = { ...room, id: newId(), deviceIds: [] };
        set((s) => ({ rooms: [...s.rooms, newRoom] }));
      },

      updateRoom: (id, patch) =>
        set((s) => ({
          rooms: s.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        })),

      // --- Schedule actions ---
      addSchedule: (schedule) => {
        const newSched: Schedule = {
          ...schedule,
          id: newId(),
          createdAt: nowIso(),
          executionScope: 'app-active-only',
        };
        set((s) => ({
          schedules: [...s.schedules, newSched],
          devices: s.devices.map((d) =>
            newSched.deviceIds.includes(d.id)
              ? { ...d, scheduleIds: [...d.scheduleIds, newSched.id] }
              : d
          ),
        }));
        get().addActivity({
          category: 'schedule',
          level: 'info',
          title: `Schedule "${newSched.name}" created`,
          detail: `${newSched.time} · ${newSched.repeat}`,
          isHardwareConfirmed: false,
        });
      },

      updateSchedule: (id, patch) =>
        set((s) => ({
          schedules: s.schedules.map((sch) => (sch.id === id ? { ...sch, ...patch } : sch)),
        })),

      deleteSchedule: (id) => {
        const sched = get().schedules.find((s) => s.id === id);
        set((s) => ({
          schedules: s.schedules.filter((sch) => sch.id !== id),
          devices: s.devices.map((d) => ({
            ...d,
            scheduleIds: d.scheduleIds.filter((sid) => sid !== id),
          })),
        }));
        if (sched) {
          get().addActivity({
            category: 'schedule',
            level: 'warning',
            title: `Schedule "${sched.name}" deleted`,
            detail: null,
            isHardwareConfirmed: false,
          });
        }
      },

      toggleSchedule: (id) => {
        const sched = get().schedules.find((s) => s.id === id);
        if (!sched) return;
        const enabled = !sched.enabled;
        set((s) => ({
          schedules: s.schedules.map((sch) =>
            sch.id === id ? { ...sch, enabled } : sch
          ),
        }));
        get().addActivity({
          category: 'schedule',
          level: 'info',
          title: `Schedule "${sched.name}" ${enabled ? 'enabled' : 'paused'}`,
          detail: null,
          isHardwareConfirmed: false,
        });
      },

      // --- Bluetooth ---
      setBluetooth: (patch) =>
        set((s) => ({ bluetooth: { ...s.bluetooth, ...patch } })),

      // --- Activity ---
      addActivity: (event) =>
        set((s) => ({
          activity: [
            { ...event, id: newId(), timestamp: nowIso() },
            ...s.activity.slice(0, 199),
          ],
        })),

      clearActivity: () => set({ activity: [] }),

      // --- Preferences ---
      setPreference: (key, value) =>
        set((s) => {
          const nextPrefs = { ...s.preferences, [key]: value };
          if (key === 'demoMode') {
            return {
              preferences: nextPrefs,
              bluetooth: { ...s.bluetooth, isDemo: Boolean(value) },
            };
          }
          return { preferences: nextPrefs };
        }),

      togglePinDevice: (deviceId) =>
        set((s) => {
          const prev = s.preferences.pinnedDeviceIds ?? [];
          const next = prev.includes(deviceId)
            ? prev.filter((id) => id !== deviceId)
            : [...prev, deviceId];
          return {
            preferences: { ...s.preferences, pinnedDeviceIds: next },
          };
        }),

      setCardOrder: (deviceIds) =>
        set((s) => ({
          preferences: { ...s.preferences, cardOrderIds: deviceIds },
        })),

      resetCardPreferences: () =>
        set((s) => ({
          preferences: {
            ...s.preferences,
            pinnedDeviceIds: [],
            cardOrderIds: [],
          },
        })),

      resetDemoData: () => {
        const freshDemo = demoAdapter.resetSnapshot();
        set((s) => ({
          demoSnapshot: freshDemo,
          pendingCommands: {},
          bluetooth: {
            ...s.bluetooth,
            status: 'disconnected',
            errorMessage: null,
          },
        }));
      },
    }),
    {
      name: 'home-automation-state',
      version: APP_STORE_VERSION,
      migrate: migratePersistedAppState,
      storage: createJSONStorage(() => localStorage),
      // IMPORTANT: demoSnapshot & pendingCommands are NEVER persisted into 'home-automation-state'.
      // Demo lives strictly in 'home-automation-demo-v1' via DemoAdapter.
      partialize: (state) => ({
        devices: state.devices,
        rooms: state.rooms,
        schedules: state.schedules,
        activity: state.activity.slice(0, 50),
        liveEnergySamples: state.liveEnergySamples.slice(-60),
        preferences: state.preferences,
        bluetooth: {
          ...state.bluetooth,
          status: 'disconnected',
          deviceName: state.bluetooth.deviceName,
          deviceAddress: state.bluetooth.deviceAddress,
        },
      }),
    }
  )
);

export function useActiveDevices(): Device[] {
  return useAppStore((s) => (s.preferences.demoMode ? s.demoSnapshot.devices : s.devices));
}

export function useActiveRooms(): Room[] {
  return useAppStore((s) => (s.preferences.demoMode ? s.demoSnapshot.rooms : s.rooms));
}
