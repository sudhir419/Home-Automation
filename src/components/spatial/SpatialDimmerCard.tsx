// ============================================================
// SPATIAL FULL-CARD TOUCH DIMMER LIGHT
// GPU-composited horizontal slider (scaleX transform), haptic ticks,
// Kelvin luminous glow, and strictly long-press appliance delete
// ============================================================
import React, { useState, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Lightbulb, SunMedium } from 'lucide-react';
import type { Device } from '../../models/types';
import { useBluetooth } from '../../services/bluetooth/useBluetooth';
import { useAppStore } from '../../store/appStore';
import { showToast } from '../../hooks/useToast';
import { MOTION_SPRINGS } from '../../styles/motion';
import DeviceModal from '../DeviceModal';

interface Props {
  device: Device;
  roomName?: string;
  initialBrightness?: number;
  kelvin?: number;
}

function kelvinToRgb(k: number) {
  if (k <= 3000) return { hex: '#F59E0B', glow: 'rgba(245, 158, 11, 0.42)', label: 'Warm Amber 2700K' };
  if (k <= 4500) return { hex: '#FDE047', glow: 'rgba(253, 224, 71, 0.36)', label: 'Neutral Warm 3800K' };
  return { hex: '#38BDF8', glow: 'rgba(56, 189, 248, 0.38)', label: 'Daylight Crisp 6000K' };
}

export function SpatialDimmerCard({
  device,
  roomName,
  initialBrightness = 75,
  kelvin = 2700,
}: Props) {
  const [brightness, setBrightness] = useState(device.confirmedState === 'on' ? initialBrightness : 0);
  const [isDragging, setIsDragging] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isLongPressing, setIsLongPressing] = useState(false);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastStepRef = useRef<number>(Math.round(initialBrightness / 10));

  const cardRef = useRef<HTMLDivElement>(null);
  const { sendDeviceCommand } = useBluetooth();
  const setDeviceState = useAppStore((s) => s.setDeviceState);
  const removeDevice = useAppStore((s) => s.removeDevice);
  const preferences = useAppStore((s) => s.preferences);

  const isOn = brightness > 0 && device.confirmedState === 'on';
  const colorSpec = kelvinToRgb(kelvin);
  const fillScale = (isOn ? brightness : 0) / 100;

  const updateBrightnessFromPointer = useCallback(
    (clientX: number) => {
      if (!cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const x = clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, x / rect.width));
      const newPercent = Math.round(ratio * 100);

      const currentStep = Math.round(newPercent / 10);
      if (currentStep !== lastStepRef.current) {
        lastStepRef.current = currentStep;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(6);
          } catch {
            // vibrate unsupported
          }
        }
      }

      setBrightness(newPercent);
      if (newPercent > 0 && device.confirmedState !== 'on') {
        setDeviceState(device.id, 'on');
        sendDeviceCommand(device.id, 'on', preferences.demoMode);
      } else if (newPercent === 0 && device.confirmedState === 'on') {
        setDeviceState(device.id, 'off');
        sendDeviceCommand(device.id, 'off', preferences.demoMode);
      }
    },
    [device, preferences.demoMode, sendDeviceCommand, setDeviceState]
  );

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    updateBrightnessFromPointer(e.clientX);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    updateBrightnessFromPointer(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
  };

  const togglePower = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOn) {
      setBrightness(0);
      setDeviceState(device.id, 'off');
      sendDeviceCommand(device.id, 'off', preferences.demoMode);
    } else {
      const restore = brightness > 0 ? brightness : 80;
      setBrightness(restore);
      setDeviceState(device.id, 'on');
      sendDeviceCommand(device.id, 'on', preferences.demoMode);
    }
  };

  const handlePointerDownName = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    setIsLongPressing(true);
    longPressTimerRef.current = setTimeout(() => {
      setIsLongPressing(false);
      setDeleteConfirmOpen(true);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(60);
        } catch {
          // vibrate unsupported
        }
      }
    }, 550);
  };

  const handlePointerUpName = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setIsLongPressing(false);
  };

  return (
    <>
      <motion.div
        ref={cardRef}
        role="slider"
        aria-label={`${device.name} brightness`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isOn ? brightness : 0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        whileTap={isDragging ? undefined : { scale: 0.985 }}
        transition={MOTION_SPRINGS.snappy}
        style={{
          position: 'relative',
          borderRadius: '20px',
          padding: '18px 20px',
          background: 'rgba(255, 255, 255, 0.04)',
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          border: '1px solid rgba(255, 255, 255, 0.09)',
          boxShadow: isOn
            ? `0 14px 40px rgba(0,0,0,0.4), 0 0 24px ${colorSpec.glow}`
            : '0 8px 32px rgba(0,0,0,0.3)',
          overflow: 'hidden',
          cursor: isDragging ? 'ew-resize' : 'pointer',
          userSelect: 'none',
          touchAction: 'none',
        }}
      >
        {/* GPU-Composited Horizontal Slider Fill (scaleX instead of width) */}
        <motion.div
          animate={{ scaleX: fillScale }}
          transition={{ ease: 'easeOut', duration: isDragging ? 0.02 : 0.25 }}
          style={{
            position: 'absolute',
            inset: 0,
            transformOrigin: 'left center',
            background: `linear-gradient(90deg, ${colorSpec.hex}22 0%, ${colorSpec.hex}55 100%)`,
            borderRight: isOn ? `2px solid ${colorSpec.hex}` : 'none',
            pointerEvents: 'none',
            zIndex: 1,
            willChange: 'transform',
          }}
        />

        {/* Card Content Row */}
        <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <button
                type="button"
                role="switch"
                aria-checked={isOn}
                aria-label={`Toggle ${device.name}`}
                onClick={togglePower}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '12px',
                  background: isOn ? `${colorSpec.hex}33` : 'rgba(255, 255, 255, 0.06)',
                  border: isOn ? `1px solid ${colorSpec.hex}88` : '1px solid rgba(255, 255, 255, 0.1)',
                  color: isOn ? '#FFFFFF' : 'rgba(255, 255, 255, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                  transition: 'background 0.2s ease, border-color 0.2s ease',
                  boxShadow: isOn ? `0 0 16px ${colorSpec.hex}66` : 'none',
                }}
              >
                <Lightbulb size={20} style={{ color: isOn ? colorSpec.hex : 'currentColor' }} />
              </button>

              <div
                style={{
                  minWidth: 0,
                  cursor: 'pointer',
                  padding: '2px 4px',
                  borderRadius: 6,
                  background: isLongPressing ? 'rgba(239, 68, 68, 0.2)' : 'transparent',
                  transition: 'background 0.2s',
                }}
                onPointerDown={handlePointerDownName}
                onPointerUp={handlePointerUpName}
                onPointerLeave={handlePointerUpName}
                onPointerCancel={handlePointerUpName}
                title="Press & hold on appliance name to delete"
              >
                <h4
                  style={{
                    margin: 0,
                    fontSize: '15px',
                    fontWeight: 700,
                    fontFamily: 'var(--font-spatial-heading, "Plus Jakarta Sans", sans-serif)',
                    color: '#FFFFFF',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {device.name}
                </h4>
                {roomName && (
                  <p style={{ margin: 0, fontSize: '11px', color: 'rgba(255, 255, 255, 0.5)' }}>
                    {roomName}
                  </p>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <span
                className="tabular-numbers"
                style={{
                  fontWeight: 800,
                  fontSize: '18px',
                  color: isOn ? '#FFFFFF' : 'rgba(255, 255, 255, 0.4)',
                  letterSpacing: '-0.02em',
                }}
              >
                {isOn ? `${brightness}%` : 'OFF'}
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '11px',
              color: 'rgba(255, 255, 255, 0.55)',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <SunMedium size={12} style={{ color: isOn ? colorSpec.hex : 'currentColor' }} />
              <span>{isDragging ? `Dimming ${brightness}%` : 'Slide horizontally to dim'}</span>
            </span>
            <span className="tabular-numbers">{colorSpec.label}</span>
          </div>
        </div>
      </motion.div>

      {editOpen && (
        <DeviceModal
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          mode="edit"
          device={device}
        />
      )}

      {deleteConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={(e) => {
            e.stopPropagation();
            setDeleteConfirmOpen(false);
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: 380,
              borderRadius: 22,
              padding: '24px',
              background: '#0D121E',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#FFFFFF', marginBottom: 8 }}>
              Delete Appliance
            </h3>
            <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', lineHeight: 1.5, marginBottom: 20 }}>
              Are you sure you want to remove <strong>"{device.name}"</strong>? This will permanently delete it from your smart home panel.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteConfirmOpen(false)}
                style={{ borderRadius: '9999px', padding: '10px 18px', fontSize: 13, minHeight: 44 }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  removeDevice(device.id);
                  showToast(`Deleted appliance "${device.name}"`, 'info');
                  setDeleteConfirmOpen(false);
                }}
                style={{
                  borderRadius: '9999px',
                  padding: '10px 20px',
                  fontSize: 13,
                  minHeight: 44,
                  background: '#EF4444',
                  borderColor: '#EF4444',
                  color: '#FFFFFF',
                }}
              >
                Delete Appliance
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
