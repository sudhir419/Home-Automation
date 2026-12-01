// ============================================================
// ROTARY THERMOSTAT DIAL — Custom SVG Precision Arc Control
// Interactive pointer drag, animated ticks, haptic step feedback
// ============================================================
import React, { useRef, useState, useCallback, useEffect } from 'react';
import { Wind, Flame, Snowflake } from 'lucide-react';

interface Props {
  temperature?: number;
  onChange?: (temp: number) => void;
  hvacState?: 'Cooling' | 'Heating' | 'Eco' | 'Balanced' | 'Turbo';
  accentColor?: string;
}

const MIN_TEMP = 16.0;
const MAX_TEMP = 30.0;
const TOTAL_TICKS = 29;

function interpolateTempColor(temp: number): string {
  const ratio = Math.max(0, Math.min(1, (temp - MIN_TEMP) / (MAX_TEMP - MIN_TEMP)));
  if (ratio < 0.35) return '#06B6D4';
  if (ratio < 0.65) return '#3B82F6';
  if (ratio < 0.85) return '#F59E0B';
  return '#EF4444';
}

export function RotaryThermostatDial({
  temperature = 21.5,
  onChange,
  hvacState = 'Cooling',
  accentColor,
}: Props) {
  const [currentTemp, setCurrentTemp] = useState(temperature);
  const [isDragging, setIsDragging] = useState(false);
  const dialRef = useRef<HTMLDivElement>(null);
  const lastTempRef = useRef(temperature);

  useEffect(() => {
    setCurrentTemp(temperature);
    lastTempRef.current = temperature;
  }, [temperature]);

  const activeColor = accentColor || interpolateTempColor(currentTemp);

  const size = 220;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const startAngle = 140;
  const endAngle = 400;
  const sweepAngle = endAngle - startAngle;

  const progressRatio = (currentTemp - MIN_TEMP) / (MAX_TEMP - MIN_TEMP);
  const currentAngle = startAngle + progressRatio * sweepAngle;

  const polarToCartesian = (cx: number, cy: number, r: number, angleInDegrees: number) => {
    const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
    return {
      x: cx + r * Math.cos(angleInRadians),
      y: cy + r * Math.sin(angleInRadians),
    };
  };

  const describeArc = (x: number, y: number, r: number, startA: number, endA: number) => {
    const start = polarToCartesian(x, y, r, endA);
    const end = polarToCartesian(x, y, r, startA);
    const largeArcFlag = endA - startA <= 180 ? '0' : '1';
    return ['M', start.x, start.y, 'A', r, r, 0, largeArcFlag, 0, end.x, end.y].join(' ');
  };

  const bgPath = describeArc(center, center, radius, startAngle, endAngle);
  const activePath = describeArc(center, center, radius, startAngle, currentAngle);
  const knobPos = polarToCartesian(center, center, radius, currentAngle);

  const handlePointerMove = useCallback(
    (clientX: number, clientY: number) => {
      if (!dialRef.current) return;
      const rect = dialRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      const dx = clientX - cx;
      const dy = clientY - cy;

      let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (deg < 0) deg += 360;

      let dialDeg = deg;
      if (dialDeg < 100) dialDeg += 360;

      const clampedDeg = Math.max(startAngle, Math.min(endAngle, dialDeg));
      const ratio = (clampedDeg - startAngle) / sweepAngle;
      const newTemp = Math.round((MIN_TEMP + ratio * (MAX_TEMP - MIN_TEMP)) * 2) / 2;

      if (newTemp !== lastTempRef.current) {
        lastTempRef.current = newTemp;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(8);
          } catch {
            // haptic unsupported
          }
        }
      }

      setCurrentTemp(newTemp);
      if (onChange) onChange(newTemp);
    },
    [onChange, startAngle, endAngle, sweepAngle]
  );

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    handlePointerMove(e.clientX, e.clientY);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '16px',
        position: 'relative',
        userSelect: 'none',
      }}
    >
      {/* Live Drag Value Bubble */}
      {isDragging && (
        <div
          className="tabular-numbers"
          role="status"
          aria-live="polite"
          style={{
            position: 'absolute',
            top: 0,
            padding: '4px 12px',
            borderRadius: '9999px',
            background: activeColor,
            color: '#FFFFFF',
            fontSize: '12px',
            fontWeight: 700,
            boxShadow: `0 4px 14px ${activeColor}66`,
            zIndex: 10,
          }}
        >
          {currentTemp.toFixed(1)}°C
        </div>
      )}

      <div
        ref={dialRef}
        role="slider"
        aria-label="Target room temperature"
        aria-valuemin={MIN_TEMP}
        aria-valuemax={MAX_TEMP}
        aria-valuenow={currentTemp}
        onPointerDown={handlePointerDown}
        onPointerMove={(e) => isDragging && handlePointerMove(e.clientX, e.clientY)}
        onPointerUp={handlePointerUp}
        style={{
          position: 'relative',
          width: size,
          height: size,
          cursor: isDragging ? 'grabbing' : 'grab',
          touchAction: 'none',
        }}
      >
        <svg width={size} height={size} style={{ overflow: 'visible' }}>
          <defs>
            <linearGradient id="dialActiveGradient" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#06B6D4" />
              <stop offset="50%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor={activeColor} />
            </linearGradient>
            <filter id="dialGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor={activeColor} floodOpacity="0.45" />
            </filter>
          </defs>

          <path
            d={bgPath}
            fill="none"
            stroke="rgba(148, 163, 184, 0.14)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />

          {Array.from({ length: TOTAL_TICKS }).map((_, i) => {
            const tickRatio = i / (TOTAL_TICKS - 1);
            const tickAngle = startAngle + tickRatio * sweepAngle;
            const p1 = polarToCartesian(center, center, radius - 18, tickAngle);
            const p2 = polarToCartesian(center, center, radius - 12, tickAngle);
            const isLit = tickRatio <= progressRatio;

            return (
              <line
                key={`tick-${i}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={isLit ? activeColor : 'rgba(255,255,255,0.18)'}
                strokeWidth={i % 2 === 0 ? 2 : 1}
                strokeOpacity={isLit ? 0.9 : 0.45}
              />
            );
          })}

          {currentTemp > MIN_TEMP && (
            <path
              d={activePath}
              fill="none"
              stroke="url(#dialActiveGradient)"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              filter="url(#dialGlow)"
            />
          )}

          {/* Thumb scales while dragging */}
          <circle
            cx={knobPos.x}
            cy={knobPos.y}
            r={isDragging ? 13.5 : 11}
            fill="#FFFFFF"
            stroke={activeColor}
            strokeWidth={3}
            style={{
              filter: `drop-shadow(0 0 10px ${activeColor})`,
              transition: isDragging ? 'r 0.12s ease' : 'cx 0.15s ease, cy 0.15s ease, r 0.15s ease',
            }}
          />
        </svg>

        <div
          style={{
            position: 'absolute',
            inset: '30px',
            borderRadius: '50%',
            background: 'radial-gradient(circle at 50% 40%, rgba(255,255,255,0.06) 0%, rgba(10,14,24,0.92) 80%)',
            border: '1px solid rgba(255, 255, 255, 0.09)',
            boxShadow: `inset 0 0 24px rgba(0,0,0,0.8), 0 0 30px ${activeColor}1A`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            className="tabular-numbers"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: '10px',
              fontWeight: 700,
              color: activeColor,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: 2,
            }}
          >
            {hvacState === 'Cooling' ? <Snowflake size={11} /> : hvacState === 'Heating' ? <Flame size={11} /> : <Wind size={11} />}
            <span>{hvacState}</span>
          </div>

          <div
            className="tabular-numbers"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              fontWeight: 800,
              fontSize: '38px',
              color: '#FFFFFF',
              lineHeight: 1,
              letterSpacing: '-0.03em',
            }}
          >
            <span>{currentTemp.toFixed(1)}</span>
            <span style={{ fontSize: '18px', color: activeColor, marginLeft: 2, marginTop: -2 }}>°C</span>
          </div>

          <div
            style={{
              fontSize: '11px',
              color: 'rgba(255,255,255,0.5)',
              fontFamily: 'var(--font-spatial-heading, "Plus Jakarta Sans", sans-serif)',
              fontWeight: 500,
              marginTop: 4,
            }}
          >
            Set Point
          </div>
        </div>
      </div>

      {/* Preset Temperature Quick-Chips (44px accessible hit height) */}
      <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        {[18, 20.5, 22, 24, 26].map((temp) => (
          <button
            key={temp}
            type="button"
            className="tabular-numbers"
            onClick={() => {
              setCurrentTemp(temp);
              if (onChange) onChange(temp);
            }}
            style={{
              minHeight: 36,
              padding: '6px 12px',
              borderRadius: '9999px',
              border: currentTemp === temp ? `1px solid ${activeColor}` : '1px solid rgba(255,255,255,0.12)',
              background: currentTemp === temp ? `${activeColor}26` : 'rgba(255,255,255,0.04)',
              color: currentTemp === temp ? activeColor : 'rgba(255,255,255,0.72)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'transform 0.15s ease, opacity 0.15s ease',
            }}
          >
            {temp}°
          </button>
        ))}
      </div>
    </div>
  );
}
