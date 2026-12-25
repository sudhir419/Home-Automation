// ============================================================
// ROTARY THERMOSTAT DIAL — Hardware-Grade SVG Circular Control
// - Separate Measured Ambient Temp vs. Target Setpoint
// - Pointer capture with commit-on-release & pointercancel rollback
// - C/F conversion, capability clamping, 44x44 +/- steps & direct input
// - Full ARIA slider semantics (Arrow, PageUp/Down, Home/End)
// ============================================================
import React, { useRef, useState, useCallback, useEffect } from 'react';
import { Wind, Flame, Snowflake, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  THERMOSTAT_START_ANGLE,
  THERMOSTAT_END_ANGLE,
  angleToTemperature,
  celsiusToFahrenheit,
  clampCelsius,
  fahrenheitToCelsius,
  formatTemperature,
  temperatureToAngle,
} from '../../models/capabilities';
import type { HvacOperatingMode } from '../../models/types';

interface Props {
  temperature?: number; // target setpoint in °C
  measuredTempC?: number | null;
  minC?: number;
  maxC?: number;
  stepC?: number;
  tempUnit?: 'C' | 'F';
  onChange?: (tempC: number) => void; // Called strictly on commit (release / step / enter)
  hvacState?: HvacOperatingMode;
  isPending?: boolean;
  errorMessage?: string | null;
  accentColor?: string;
}

const TOTAL_TICKS = 29;

function interpolateTempColor(temp: number, minC: number, maxC: number): string {
  const ratio = Math.max(0, Math.min(1, (temp - minC) / (maxC - minC || 1)));
  if (ratio < 0.35) return '#38BDF8';
  if (ratio < 0.65) return '#3B82F6';
  if (ratio < 0.85) return '#F59E0B';
  return '#EF4444';
}

export function RotaryThermostatDial({
  temperature = 21.5,
  measuredTempC = 23.6,
  minC = 16.0,
  maxC = 30.0,
  stepC = 0.5,
  tempUnit = 'C',
  onChange,
  hvacState = 'Cooling',
  isPending = false,
  errorMessage = null,
  accentColor,
}: Props) {
  const clampedInitial = clampCelsius(temperature, minC, maxC, stepC);
  const [confirmedTempC, setConfirmedTempC] = useState(clampedInitial);
  const [previewTempC, setPreviewTempC] = useState(clampedInitial);
  const [isDragging, setIsDragging] = useState(false);
  const [directInput, setDirectInput] = useState<string>('');
  const [editingDirect, setEditingDirect] = useState(false);

  const dialRef = useRef<HTMLDivElement>(null);
  const lastHapticTempRef = useRef(clampedInitial);
  const previewRef = useRef(clampedInitial);

  useEffect(() => {
    const next = clampCelsius(temperature, minC, maxC, stepC);
    setConfirmedTempC(next);
    if (!isDragging) {
      setPreviewTempC(next);
      previewRef.current = next;
      lastHapticTempRef.current = next;
    }
  }, [temperature, minC, maxC, stepC, isDragging]);

  const activeColor = accentColor || interpolateTempColor(previewTempC, minC, maxC);

  const size = 216;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;

  const currentAngle = temperatureToAngle(previewTempC, minC, maxC);

  const polarToCartesian = (cx: number, cy: number, r: number, angleInDegrees: number) => {
    const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
    return {
      x: cx + r * Math.cos(angleInRadians),
      y: cy + r * Math.sin(angleInRadians),
    };
  };

  const describeArc = (x: number, y: number, r: number, startA: number, endA: number) => {
    const safeEnd = Math.max(startA + 0.5, endA);
    const start = polarToCartesian(x, y, r, safeEnd);
    const end = polarToCartesian(x, y, r, startA);
    const largeArcFlag = safeEnd - startA <= 180 ? '0' : '1';
    return ['M', start.x, start.y, 'A', r, r, 0, largeArcFlag, 0, end.x, end.y].join(' ');
  };

  const bgPath = describeArc(center, center, radius, THERMOSTAT_START_ANGLE, THERMOSTAT_END_ANGLE);
  const activePath = describeArc(center, center, radius, THERMOSTAT_START_ANGLE, currentAngle);
  const knobPos = polarToCartesian(center, center, radius, currentAngle);

  const updatePreviewFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      if (!dialRef.current) return;
      const rect = dialRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;

      // Angle clockwise from top (0..360)
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (deg < 0) deg += 360;

      // Map bottom dead-zone (135°..405° sweep => gap is between 45° and 135° at bottom)
      // Bottom dead-zone midpoint is 90° (actually 180° in clockwise-from-top? Wait:
      // 135° is bottom-right in standard coords if 0=top? Wait:
      // With 0=top, 90=right, 180=bottom, 270=left.
      // Let's preserve sweep 135..405 cleanly: 135 is bottom-right? Wait: 135..405 wraps through 180 (bottom)!
      // Standard bottom-left to bottom-right clockwise through top is 225 -> 495 or 135..405 if 180 is dead-zone midpoint:
      let dialDeg = deg;
      if (dialDeg < 90) dialDeg += 360;

      // Clamp cleanly near bottom dead-zone instead of jumping across min<->max
      if (dialDeg < THERMOSTAT_START_ANGLE) {
        dialDeg = THERMOSTAT_START_ANGLE;
      } else if (dialDeg > THERMOSTAT_END_ANGLE) {
        dialDeg = THERMOSTAT_END_ANGLE;
      }

      const nextTemp = angleToTemperature(dialDeg, minC, maxC, stepC);
      previewRef.current = nextTemp;
      setPreviewTempC(nextTemp);

      if (nextTemp !== lastHapticTempRef.current) {
        lastHapticTempRef.current = nextTemp;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(6);
          } catch {
            // haptic optional
          }
        }
      }
    },
    [minC, maxC, stepC]
  );

  const commitTemp = useCallback(
    (nextC: number) => {
      const clamped = clampCelsius(nextC, minC, maxC, stepC);
      previewRef.current = clamped;
      setPreviewTempC(clamped);
      setConfirmedTempC(clamped);
      onChange?.(clamped);
    },
    [minC, maxC, stepC, onChange]
  );

  const cancelDrag = useCallback(() => {
    setIsDragging(false);
    previewRef.current = confirmedTempC;
    setPreviewTempC(confirmedTempC);
    lastHapticTempRef.current = confirmedTempC;
  }, [confirmedTempC]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    setIsDragging(true);
    updatePreviewFromPointer(e.clientX, e.clientY);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // pointer capture unsupported
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    updatePreviewFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      if ((e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    commitTemp(previewRef.current);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    let delta = 0;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') delta = stepC;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') delta = -stepC;
    else if (e.key === 'PageUp') delta = 2.0;
    else if (e.key === 'PageDown') delta = -2.0;
    else if (e.key === 'Home') {
      e.preventDefault();
      commitTemp(minC);
      return;
    } else if (e.key === 'End') {
      e.preventDefault();
      commitTemp(maxC);
      return;
    } else {
      return;
    }
    e.preventDefault();
    commitTemp(previewRef.current + delta);
  };

  const handleDirectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(directInput);
    setEditingDirect(false);
    if (!Number.isFinite(num)) return;
    const asCelsius = tempUnit === 'F' ? fahrenheitToCelsius(num) : num;
    commitTemp(asCelsius);
  };

  const HvacIcon = hvacState === 'Heating' ? Flame : hvacState === 'Eco' ? Wind : Snowflake;
  const displayTarget = tempUnit === 'F'
    ? `${Math.round(celsiusToFahrenheit(previewTempC))}°F`
    : `${previewTempC.toFixed(1)}°C`;

  const displayMin = tempUnit === 'F' ? `${Math.round(celsiusToFahrenheit(minC))}°` : `${minC}°`;
  const displayMax = tempUnit === 'F' ? `${Math.round(celsiusToFahrenheit(maxC))}°` : `${maxC}°`;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: '16px 14px',
        userSelect: 'none',
        position: 'relative',
      }}
    >
      {/* Header Row: Measured Ambient Temp vs Status */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          gap: 8,
          fontSize: 11,
          fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span style={{ color: 'var(--color-text-secondary)' }}>
          Room:{' '}
          <strong style={{ color: 'var(--color-text-primary)' }}>
            {formatTemperature(measuredTempC, tempUnit)}
          </strong>
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 9px',
            borderRadius: 9999,
            background: `${activeColor}1E`,
            border: `1px solid ${activeColor}45`,
            color: activeColor,
            fontWeight: 700,
          }}
        >
          <HvacIcon size={12} aria-hidden="true" />
          <span>{isPending ? 'Syncing…' : hvacState}</span>
        </span>
      </div>

      {/* Rotary SVG Dial */}
      <div
        ref={dialRef}
        role="slider"
        tabIndex={0}
        aria-label="Target thermostat temperature"
        aria-valuemin={tempUnit === 'F' ? Math.round(celsiusToFahrenheit(minC)) : minC}
        aria-valuemax={tempUnit === 'F' ? Math.round(celsiusToFahrenheit(maxC)) : maxC}
        aria-valuenow={tempUnit === 'F' ? Math.round(celsiusToFahrenheit(previewTempC)) : previewTempC}
        aria-valuetext={`${displayTarget}, Room ${formatTemperature(measuredTempC, tempUnit)}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={() => {
          if (isDragging) cancelDrag();
        }}
        onKeyDown={handleKeyDown}
        style={{
          position: 'relative',
          width: size,
          height: size,
          touchAction: 'none',
          cursor: isDragging ? 'grabbing' : 'grab',
          borderRadius: '50%',
        }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          <defs>
            <linearGradient id="thermostat-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="55%" stopColor={activeColor} />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>

          {/* Scale Tick Marks */}
          {Array.from({ length: TOTAL_TICKS }).map((_, i) => {
            const angle =
              THERMOSTAT_START_ANGLE +
              (i / (TOTAL_TICKS - 1)) * (THERMOSTAT_END_ANGLE - THERMOSTAT_START_ANGLE);
            const innerPt = polarToCartesian(center, center, radius - 17, angle);
            const outerPt = polarToCartesian(center, center, radius - 10, angle);
            const isActiveTick = angle <= currentAngle;
            return (
              <line
                key={i}
                x1={innerPt.x}
                y1={innerPt.y}
                x2={outerPt.x}
                y2={outerPt.y}
                stroke={isActiveTick ? activeColor : 'rgba(148, 163, 184, 0.25)'}
                strokeWidth={i % 4 === 0 ? 2.2 : 1.3}
                strokeLinecap="round"
              />
            );
          })}

          {/* Track Background */}
          <path
            d={bgPath}
            fill="none"
            stroke="rgba(148, 163, 184, 0.16)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />

          {/* Active Arc */}
          <path
            d={activePath}
            fill="none"
            stroke="url(#thermostat-arc-grad)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />

          {/* Tactile Knob Thumb */}
          <circle
            cx={knobPos.x}
            cy={knobPos.y}
            r={isDragging ? 11.5 : 9.5}
            fill="#FFFFFF"
            stroke={activeColor}
            strokeWidth={3}
          />
        </svg>

        {/* Center Readout */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            gap: 2,
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--color-text-tertiary)',
            }}
          >
            {isDragging ? 'Preview Target' : 'Target Setpoint'}
          </span>
          <span
            className="tabular-nums"
            style={{
              fontSize: 34,
              fontWeight: 800,
              fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
              color: 'var(--color-text-primary)',
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
            }}
          >
            {displayTarget}
          </span>
          <span
            className="tabular-nums"
            style={{
              fontSize: 10,
              color: 'var(--color-text-tertiary)',
              fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
            }}
          >
            {displayMin} – {displayMax}
          </span>
        </div>
      </div>

      {/* Tactile 44x44 Step Buttons & Direct Numeric Entry */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          width: '100%',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          aria-label={`Decrease target temperature by ${stepC}°C`}
          disabled={previewTempC <= minC}
          onClick={() => commitTemp(previewRef.current - stepC)}
          style={{ minWidth: 44, minHeight: 44, borderRadius: 9999 }}
        >
          <Minus size={16} aria-hidden="true" />
        </button>

        {editingDirect ? (
          <form onSubmit={handleDirectSubmit} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="number"
              step={tempUnit === 'F' ? 1 : stepC}
              aria-label={`Enter target temperature in degrees ${tempUnit}`}
              value={directInput}
              onChange={(e) => setDirectInput(e.target.value)}
              autoFocus
              onBlur={() => setEditingDirect(false)}
              style={{
                width: 84,
                minHeight: 44,
                textAlign: 'center',
                borderRadius: 10,
                border: '1px solid var(--color-accent)',
                background: 'var(--surface-solid, #11141C)',
                color: 'var(--color-text-primary)',
                fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
                fontSize: 16,
              }}
            />
          </form>
        ) : (
          <button
            type="button"
            className="btn btn-secondary btn-sm tabular-nums"
            aria-label="Type exact temperature setpoint"
            onClick={() => {
              setDirectInput(
                tempUnit === 'F'
                  ? String(Math.round(celsiusToFahrenheit(previewTempC)))
                  : previewTempC.toFixed(1)
              );
              setEditingDirect(true);
            }}
            style={{
              minWidth: 96,
              minHeight: 44,
              borderRadius: 9999,
              fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            Set {displayTarget}
          </button>
        )}

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          aria-label={`Increase target temperature by ${stepC}°C`}
          disabled={previewTempC >= maxC}
          onClick={() => commitTemp(previewRef.current + stepC)}
          style={{ minWidth: 44, minHeight: 44, borderRadius: 9999 }}
        >
          <Plus size={16} aria-hidden="true" />
        </button>

        {errorMessage && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Restore confirmed setpoint"
            onClick={cancelDrag}
            style={{ minHeight: 44, color: 'var(--color-warning)' }}
          >
            <RotateCcw size={14} aria-hidden="true" /> {errorMessage}
          </button>
        )}
      </div>
    </div>
  );
}
