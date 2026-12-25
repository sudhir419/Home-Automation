// ============================================================
// DATA MODELS — Home Automation
// ============================================================

export type DeviceCategory =
  | 'lighting'
  | 'fan'
  | 'climate'
  | 'entertainment'
  | 'water-heating'
  | 'outlet'
  | 'other';

export type DeviceState =
  | 'on'
  | 'off'
  | 'unknown'
  | 'pending'
  | 'error'
  | 'stale'
  | 'offline'
  | 'permission-denied'
  | 'unsupported'
  | 'disconnected';

export type DeviceSupport =
  | 'supported'    // confirmed by hardware
  | 'unconfigured' // UI only, no HW output
  | 'demo';        // simulated in demo mode

export type HvacOperatingMode = 'Cooling' | 'Heating' | 'Eco' | 'Balanced' | 'Turbo';

export interface DimmerCapability {
  min: number;
  max: number;
  step: number;
  brightness: number;
  kelvin?: number;
  kelvinMin?: number;
  kelvinMax?: number;
  rgbHex?: string;
  supportsRgb?: boolean;
}

export interface ThermostatCapability {
  minC: number;
  maxC: number;
  stepC: number;
  measuredTempC: number | null;
  targetTempC: number;
  mode: HvacOperatingMode;
}

export interface DeviceCapabilities {
  canSwitch: boolean;
  dimmer?: DimmerCapability;
  thermostat?: ThermostatCapability;
}

export interface Device {
  id: string;
  name: string;
  category: DeviceCategory;
  roomId: string;
  icon: string;             // lucide icon name
  commandOn: string | null; // e.g. "L1_ON"
  commandOff: string | null;
  support: DeviceSupport;
  confirmedState: DeviceState;
  pendingState: DeviceState | null;
  errorMessage: string | null;
  lastConfirmedAt?: string | null; // ISO timestamp of last hardware/demo confirmation
  capabilities?: DeviceCapabilities;
  scheduleIds: string[];
  addedAt: string;          // ISO
}

export interface PendingCommand {
  deviceId: string;
  requestedState: DeviceState;
  previousConfirmedState: DeviceState;
  startedAt: number;
  status: 'pending' | 'failed';
  errorMessage: string | null;
}

export interface Room {
  id: string;
  name: string;
  icon: string;
  deviceIds: string[];
  simulatedPresence?: 'occupied' | 'vacant' | 'unknown';
}

export type ScheduleAction = 'on' | 'off';
export type RepeatFrequency = 'once' | 'daily' | 'weekly' | 'weekdays' | 'weekends';

export interface Schedule {
  id: string;
  name: string;
  deviceIds: string[];
  action: ScheduleAction;
  time: string;             // "HH:mm"
  endTime: string | null;   // optional
  repeat: RepeatFrequency;
  days: number[];           // 0=Sun … 6=Sat
  startDate: string | null; // ISO date
  endDate: string | null;
  enabled: boolean;
  createdAt: string;
  executionScope: 'app-active-only'; // Always. Hardware scope TBD.
}

export type BluetoothStatus =
  | 'unavailable'
  | 'permission-required'
  | 'ready'
  | 'scanning'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export interface BluetoothState {
  status: BluetoothStatus;
  deviceName: string | null;
  deviceAddress: string | null;
  errorMessage: string | null;
  lastConnectedAt: string | null;
  isDemo: boolean;
}

export type ActivityCategory = 'bluetooth' | 'device' | 'schedule' | 'system';
export type ActivityLevel = 'info' | 'success' | 'warning' | 'error';

export interface ActivityEvent {
  id: string;
  category: ActivityCategory;
  level: ActivityLevel;
  title: string;
  detail: string | null;
  timestamp: string;
  isHardwareConfirmed: boolean;
}

export type MotionPreference = 'system' | 'reduced' | 'full';

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  demoMode: boolean;
  defaultRoomId: string | null;
  tempUnit: 'C' | 'F';
  showIntro: boolean;
  reducedMotion: boolean;
  motionPreference?: MotionPreference;
  activeMode?: string;
  highContrastFloorplan?: boolean;
  pinnedDeviceIds?: string[];
  cardOrderIds?: string[];
}

export interface EnergySample {
  timestamp: number; // Unix ms
  watts: number;     // Instantaneous active load W
}

export interface PresetApplyTarget {
  deviceId: string;
  deviceName: string;
  targetAction: 'on' | 'off';
  eligible: boolean;
  skipReason?: string;
}

export interface PresetApplyResult {
  modeId: string;
  succeededIds: string[];
  failed: { deviceId: string; deviceName: string; reason: string }[];
  skipped: { deviceId: string; deviceName: string; reason: string }[];
}
