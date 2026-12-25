// ============================================================
// BLE CONFIG STORAGE — Single source of truth
// Reads canonical 'ble-config' and migrates legacy 'bleConfig'
// ============================================================

export interface BLEConfig {
  serviceUUID: string;
  txCharUUID: string;
}

export const DEFAULT_BLE_CONFIG: BLEConfig = {
  serviceUUID: '4fafc201-1fb5-459e-8fcc-c5c9c331914b',
  txCharUUID: 'beb5483e-36e1-4688-b7f5-ea07361b26a8',
};

const CANONICAL_BLE_KEY = 'ble-config';
const LEGACY_BLE_KEY = 'bleConfig';

export function getBLEConfig(): BLEConfig {
  try {
    const canonicalRaw = localStorage.getItem(CANONICAL_BLE_KEY);
    if (canonicalRaw) {
      const parsed = JSON.parse(canonicalRaw);
      return {
        serviceUUID: parsed.serviceUUID || DEFAULT_BLE_CONFIG.serviceUUID,
        txCharUUID: parsed.txCharUUID || DEFAULT_BLE_CONFIG.txCharUUID,
      };
    }

    // One-time non-destructive fallback for legacy 'bleConfig'
    const legacyRaw = localStorage.getItem(LEGACY_BLE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      const merged: BLEConfig = {
        serviceUUID: parsed.serviceUUID || DEFAULT_BLE_CONFIG.serviceUUID,
        txCharUUID: parsed.txCharUUID || DEFAULT_BLE_CONFIG.txCharUUID,
      };
      localStorage.setItem(CANONICAL_BLE_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // ignore corrupted JSON and fall back cleanly
  }

  return { ...DEFAULT_BLE_CONFIG };
}

export function saveBLEConfig(cfg: BLEConfig): void {
  const sanitized: BLEConfig = {
    serviceUUID: cfg.serviceUUID.trim() || DEFAULT_BLE_CONFIG.serviceUUID,
    txCharUUID: cfg.txCharUUID.trim() || DEFAULT_BLE_CONFIG.txCharUUID,
  };
  try {
    localStorage.setItem(CANONICAL_BLE_KEY, JSON.stringify(sanitized));
    // Keep legacy key synchronized for any external inspection scripts
    localStorage.setItem(LEGACY_BLE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore quota errors in private browsing
  }
}
