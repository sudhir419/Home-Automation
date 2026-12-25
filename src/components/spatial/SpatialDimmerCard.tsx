// ============================================================
// SPATIAL LUMINOUS DIMMER CARD
// - Separate 44x44 Power Toggle vs Dedicated Dimmer Track
// - Local drag preview ONLY; commits once on release / keyboard commit
// - Distinguishes 0% ON vs OFF vs Unknown/Offline
// - High-contrast scrim keeps text >= WCAG AA across 0..100% glow
// - Supports optional Kelvin presets, RGB swatch & daylight preview
// ============================================================
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Lightbulb, Power, Pencil, Trash2, Pin, SunMedium } from 'lucide-react';
import type { Device } from '../../models/types';
import { clampBrightness, getEffectiveCapabilities } from '../../models/capabilities';
import { useBluetooth } from '../../services/bluetooth/useBluetooth';
import { useAppStore } from '../../store/appStore';
import { showToast } from '../../hooks/useToast';
import DeviceModal from '../DeviceModal';

interface Props {
  device: Device;
  roomName?: string;
  initialBrightness?: number;
  kelvin?: number;
  isPinned?: boolean;
  onTogglePin?: (deviceId: string) => void;
}

const KELVIN_PRESETS = [
  { kelvin: 2700, label: 'Warm', hex: '#F59E0B', glow: 'rgba(245, 158, 11, 0.36)' },
  { kelvin: 3800, label: 'Neutral', hex: '#FDE047', glow: 'rgba(253, 224, 71, 0.28)' },
  { kelvin: 5600, label: 'Daylight', hex: '#38BDF8', glow: 'rgba(56, 189, 248, 0.32)' },
] as const;

const RGB_SWATCHES = ['#F59E0B', '#38BDF8', '#EC4899', '#8B5CF6'] as const;

export function SpatialDimmerCard({
  device,
  roomName,
  initialBrightness = 75,
  kelvin: initialKelvin = 3200,
  isPinned = false,
  onTogglePin,
}: Props) {
  const caps = getEffectiveCapabilities(device);
  const confirmedBrightness =
    caps.dimmer?.brightness ?? (device.confirmedState === 'on' ? initialBrightness : 0);
  const confirmedKelvin = caps.dimmer?.kelvin ?? initialKelvin;

  const [previewBrightness, setPreviewBrightness] = useState(confirmedBrightness);
  const [selectedKelvin, setSelectedKelvin] = useState(confirmedKelvin);
  const [selectedRgb, setSelectedRgb] = useState<string | undefined>(caps.dimmer?.rgbHex);
  const [daylightPreview, setDaylightPreview] = useState<'none' | 'dawn' | 'noon' | 'dusk'>('none');
  const [isDragging, setIsDragging] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isLongPressing, setIsLongPressing] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef(confirmedBrightness);
  const lastStepHapticRef = useRef(Math.round(confirmedBrightness / 10));
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { sendDeviceCommand } = useBluetooth();
  const updateDeviceDimmer = useAppStore((s) => s.updateDeviceDimmer);
  const removeDevice = useAppStore((s) => s.removeDevice);
  const preferences = useAppStore((s) => s.preferences);

  useEffect(() => {
    if (!isDragging) {
      setPreviewBrightness(confirmedBrightness);
      previewRef.current = confirmedBrightness;
    }
  }, [confirmedBrightness, isDragging]);

  const isOn = device.confirmedState === 'on';
  const isUnknown = device.confirmedState === 'unknown' || device.confirmedState === 'offline' || device.confirmedState === 'disconnected';
  const canControl = device.support === 'supported' || (preferences.demoMode && device.support === 'demo');

  const kelvinSpec =
    KELVIN_PRESETS.find((k) => Math.abs(k.kelvin - selectedKelvin) < 700) ??
    KELVIN_PRESETS[0];

  const previewColorHex =
    daylightPreview === 'dawn'
      ? '#FB923C'
      : daylightPreview === 'noon'
        ? '#38BDF8'
        : daylightPreview === 'dusk'
          ? '#8B5CF6'
          : selectedRgb || kelvinSpec.hex;

  const fillRatio = isOn ? clampBrightness(previewBrightness, 0, 100, 1) / 100 : 0;

  const commitBrightness = useCallback(
    async (pct: number) => {
      const clamped = clampBrightness(pct, 0, 100, 1);
      previewRef.current = clamped;
      setPreviewBrightness(clamped);
      if (!canControl) {
        showToast('Unconfigured hardware: connect BLE or enable Demo Mode', 'warning');
        setPreviewBrightness(confirmedBrightness);
        return;
      }
      updateDeviceDimmer(
        device.id,
        { brightness: clamped, kelvin: selectedKelvin, rgbHex: selectedRgb },
        preferences.demoMode
      );
      if (clamped > 0 && device.confirmedState !== 'on') {
        await sendDeviceCommand(device.id, 'on', preferences.demoMode);
      } else if (clamped === 0 && device.confirmedState === 'on') {
        await sendDeviceCommand(device.id, 'off', preferences.demoMode);
      }
    },
    [
      canControl,
      confirmedBrightness,
      device.confirmedState,
      device.id,
      preferences.demoMode,
      selectedKelvin,
      selectedRgb,
      sendDeviceCommand,
      updateDeviceDimmer,
    ]
  );

  const computeFromPointer = (clientX: number) => {
    if (!trackRef.current) return previewRef.current;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
    const pct = Math.round(ratio * 100);
    const stepBucket = Math.round(pct / 10);
    if (stepBucket !== lastStepHapticRef.current) {
      lastStepHapticRef.current = stepBucket;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(5);
        } catch {
          // optional
        }
      }
    }
    return pct;
  };

  const handleTrackPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    setIsDragging(true);
    const next = computeFromPointer(e.clientX);
    previewRef.current = next;
    setPreviewBrightness(next);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleTrackPointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const next = computeFromPointer(e.clientX);
    previewRef.current = next;
    setPreviewBrightness(next);
  };

  const handleTrackPointerUp = async (e: React.PointerEvent) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      if ((e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    await commitBrightness(previewRef.current);
  };

  const handleTrackPointerCancel = () => {
    setIsDragging(false);
    previewRef.current = confirmedBrightness;
    setPreviewBrightness(confirmedBrightness);
  };

  const handleTrackKeyDown = async (e: React.KeyboardEvent) => {
    let delta = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = 5;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -5;
    else if (e.key === 'PageUp') delta = 15;
    else if (e.key === 'PageDown') delta = -15;
    else if (e.key === 'Home') {
      e.preventDefault();
      await commitBrightness(0);
      return;
    } else if (e.key === 'End') {
      e.preventDefault();
      await commitBrightness(100);
      return;
    } else {
      return;
    }
    e.preventDefault();
    await commitBrightness(previewRef.current + delta);
  };

  // Long-press on header title reveals delete safely
  const startLongPress = () => {
    setIsLongPressing(true);
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      setIsLongPressing(false);
      setDeleteConfirmOpen(true);
    }, 650);
  };

  const cancelLongPress = () => {
    setIsLongPressing(false);
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const stateBadge =
    device.pendingState
      ? 'Syncing…'
      : isOn
        ? `ON · ${previewBrightness}%`
        : isUnknown
          ? 'Unconfirmed'
          : 'OFF · Standby';

  return (
    <>
      <article
        className="glass-card"
        style={{
          position: 'relative',
          overflow: 'hidden',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          border: `1px solid ${isOn ? `${previewColorHex}55` : 'var(--color-border)'}`,
          background: 'var(--surface-solid, #11141C)',
        }}
      >
        {/* GPU-composited horizontal luminous fill layer */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            transformOrigin: 'left center',
            transform: `scaleX(${fillRatio}) translateZ(0)`,
            transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.2, 0, 0, 1)',
            background: `linear-gradient(90deg, ${previewColorHex}22 0%, ${previewColorHex}4A 100%)`,
            pointerEvents: 'none',
            zIndex: 0,
          }}
        />
        {/* Contrast scrim behind card text ensuring WCAG AA legibility at 100% brightness */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(180deg, rgba(8,9,11,0.52) 0%, rgba(8,9,11,0.34) 100%)',
            pointerEvents: 'none',
            zIndex: 0,
          }}
        />

        {/* Header Row: Long-Press Name + Separate Power & Edit Buttons */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div
            onPointerDown={startLongPress}
            onPointerUp={cancelLongPress}
            onPointerLeave={cancelLongPress}
            onPointerCancel={cancelLongPress}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              minWidth: 0,
              flex: 1,
              cursor: 'default',
            }}
            title="Long-press name to reveal Delete option"
          >
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: isOn ? `${previewColorHex}33` : 'rgba(148, 163, 184, 0.14)',
                border: `1px solid ${isOn ? `${previewColorHex}66` : 'rgba(148, 163, 184, 0.22)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                color: isOn ? previewColorHex : 'var(--color-text-secondary)',
              }}
            >
              <Lightbulb size={18} aria-hidden="true" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 14,
                  color: 'var(--color-text-primary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  opacity: isLongPressing ? 0.7 : 1,
                }}
              >
                {device.name}
              </div>
              <div
                className="tabular-nums"
                style={{
                  fontSize: 11,
                  fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
                  color: 'var(--color-text-secondary)',
                }}
              >
                {roomName ? `${roomName} · ` : ''}
                {stateBadge}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            {onTogglePin && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={isPinned ? `Unpin ${device.name}` : `Pin ${device.name} to top`}
                aria-pressed={isPinned}
                onClick={() => onTogglePin(device.id)}
                style={{ minWidth: 44, minHeight: 44, color: isPinned ? 'var(--color-accent)' : 'var(--color-text-tertiary)' }}
              >
                <Pin size={15} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={`Edit ${device.name}`}
              onClick={() => setEditOpen(true)}
              style={{ minWidth: 44, minHeight: 44 }}
            >
              <Pencil size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={isOn}
              aria-label={`Toggle power for ${device.name}`}
              disabled={Boolean(device.pendingState)}
              onClick={async () => {
                if (!canControl) {
                  showToast('Enable Demo Mode or configure BLE hardware', 'warning');
                  return;
                }
                const target = isOn ? 'off' : 'on';
                await sendDeviceCommand(device.id, target, preferences.demoMode);
              }}
              style={{
                minWidth: 44,
                minHeight: 44,
                borderRadius: 12,
                border: `1px solid ${isOn ? previewColorHex : 'var(--color-border)'}`,
                background: isOn ? previewColorHex : 'rgba(255,255,255,0.06)',
                color: isOn ? '#08090B' : 'var(--color-text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Power size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Dedicated Horizontal Dimmer Track (isolated from Power/Edit buttons) */}
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={`${device.name} brightness`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={isOn ? previewBrightness : 0}
          aria-valuetext={isOn ? `${previewBrightness}% brightness` : 'Off'}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onPointerCancel={handleTrackPointerCancel}
          onLostPointerCapture={() => {
            if (isDragging) handleTrackPointerCancel();
          }}
          onKeyDown={handleTrackKeyDown}
          style={{
            position: 'relative',
            zIndex: 1,
            height: 44,
            borderRadius: 12,
            background: 'rgba(255, 255, 255, 0.06)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            touchAction: 'pan-y',
            cursor: 'ew-resize',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 14px',
            overflow: 'hidden',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              transformOrigin: 'left center',
              transform: `scaleX(${fillRatio})`,
              background: `${previewColorHex}55`,
              pointerEvents: 'none',
            }}
          />
          <span
            style={{
              position: 'relative',
              zIndex: 1,
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--color-text-primary)',
            }}
          >
            {isDragging ? 'Release to Apply' : 'Slide Dimmer'}
          </span>
          <span
            className="tabular-nums"
            style={{
              position: 'relative',
              zIndex: 1,
              fontSize: 13,
              fontWeight: 700,
              fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
              color: 'var(--color-text-primary)',
            }}
          >
            {isOn ? `${previewBrightness}%` : 'OFF'}
          </span>
        </div>

        {/* Capability-gated Kelvin / RGB / Visual Time-of-Day Preview */}
        {caps.dimmer && (
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {KELVIN_PRESETS.map((preset) => {
                const active = Math.abs(selectedKelvin - preset.kelvin) < 600;
                return (
                  <button
                    key={preset.kelvin}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedKelvin(preset.kelvin);
                      setSelectedRgb(undefined);
                      setDaylightPreview('none');
                      updateDeviceDimmer(
                        device.id,
                        { brightness: previewBrightness, kelvin: preset.kelvin },
                        preferences.demoMode
                      );
                    }}
                    style={{
                      minHeight: 34,
                      padding: '4px 10px',
                      borderRadius: 9999,
                      border: `1px solid ${active ? preset.hex : 'var(--color-border)'}`,
                      background: active ? `${preset.hex}22` : 'transparent',
                      color: active ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {caps.dimmer.supportsRgb && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {RGB_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Set color swatch ${hex}`}
                    aria-pressed={selectedRgb === hex}
                    onClick={() => {
                      setSelectedRgb(hex);
                      setDaylightPreview('none');
                      updateDeviceDimmer(
                        device.id,
                        { brightness: previewBrightness, kelvin: selectedKelvin, rgbHex: hex },
                        preferences.demoMode
                      );
                    }}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      background: hex,
                      border: selectedRgb === hex ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.28)',
                      cursor: 'pointer',
                    }}
                  />
                ))}
                <button
                  type="button"
                  title="Preview daylight tone (visual preview only)"
                  aria-label="Cycle daylight tone preview"
                  onClick={() =>
                    setDaylightPreview((p) =>
                      p === 'none' ? 'dawn' : p === 'dawn' ? 'noon' : p === 'noon' ? 'dusk' : 'none'
                    )
                  }
                  style={{
                    minHeight: 30,
                    padding: '2px 8px',
                    borderRadius: 9999,
                    border: '1px solid var(--color-border)',
                    background: daylightPreview !== 'none' ? 'rgba(59,130,246,0.18)' : 'transparent',
                    color: 'var(--color-text-secondary)',
                    fontSize: 10,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  <SunMedium size={11} aria-hidden="true" />
                  <span>{daylightPreview === 'none' ? 'Preview' : daylightPreview}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Delete confirmation (shown strictly on long-press) */}
        {deleteConfirmOpen && (
          <div
            role="alertdialog"
            aria-label={`Confirm deletion of ${device.name}`}
            style={{
              position: 'relative',
              zIndex: 2,
              padding: '10px 12px',
              borderRadius: 12,
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 12, color: '#FCA5A5', fontWeight: 600 }}>
              Remove {device.name}?
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{ minHeight: 38, background: '#EF4444', color: '#FFFFFF', borderColor: '#EF4444' }}
                onClick={() => {
                  removeDevice(device.id);
                  setDeleteConfirmOpen(false);
                  showToast(`Removed ${device.name}`, 'warning');
                }}
              >
                <Trash2 size={13} aria-hidden="true" /> Delete
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ minHeight: 38 }}
                onClick={() => setDeleteConfirmOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </article>

      {editOpen && (
        <DeviceModal
          isOpen={editOpen}
          mode="edit"
          device={device}
          onClose={() => setEditOpen(false)}
        />
      )}
    </>
  );
}
