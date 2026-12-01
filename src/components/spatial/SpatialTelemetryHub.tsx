// ============================================================
// SPATIAL TELEMETRY HUB & ROOM SWITCHER
// Floorplan Telemetry, Live Power Draw (kW) Animated Sparkline,
// Hold-to-Confirm Perimeter Security Lock & 4K Camera Feed
// ============================================================
import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck, Lock, Unlock, Video, Zap, TrendingDown,
} from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { SPRING_TRANSITIONS } from '../../styles/modes';
import { AnimatedNumber } from '../motion/MotionPrimitives';
import { showToast } from '../../hooks/useToast';

interface Props {
  selectedRoom: string;
  onSelectRoom: (roomId: string) => void;
  accentColor?: string;
}

export function SpatialTelemetryHub({
  selectedRoom,
  onSelectRoom,
  accentColor = '#3B82F6',
}: Props) {
  const rooms = useAppStore((s) => s.rooms);
  const devices = useAppStore((s) => s.devices);
  const [doorLocked, setDoorLocked] = useState(true);
  const [holdProgress, setHoldProgress] = useState(0);
  const [livePowerWatts, setLivePowerWatts] = useState(480);
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      const activeCount = devices.filter((d) => d.confirmedState === 'on').length;
      const base = 250 + activeCount * 65;
      const jitter = Math.sin(Date.now() / 2000) * 45;
      setLivePowerWatts(Math.max(120, Math.round(base + jitter)));
    }, 2500);
    return () => clearInterval(timer);
  }, [devices]);

  const liveKw = livePowerWatts / 1000;

  // Hold-to-confirm radial progress for arming/unlocking gate
  const startHoldLock = () => {
    if (holdTimerRef.current) clearInterval(holdTimerRef.current);
    const start = Date.now();
    const duration = 550;
    holdTimerRef.current = setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / duration) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        if (holdTimerRef.current) clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
        setHoldProgress(0);
        setDoorLocked((prev) => {
          const next = !prev;
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try {
              navigator.vibrate(40);
            } catch {
              // ignore
            }
          }
          showToast(next ? 'Main Residence Gate Locked' : 'Main Residence Gate Unlocked', next ? 'info' : 'warning');
          return next;
        });
      }
    }, 16);
  };

  const cancelHoldLock = () => {
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  };

  const sparkPoints = [22, 28, 25, 34, 40, 36, 45, 42, 58, 52, 60, 54, 48, 62, 59];
  const maxVal = Math.max(...sparkPoints);
  const minVal = Math.min(...sparkPoints);
  const width = 240;
  const height = 48;
  const pathD = sparkPoints
    .map((val, idx) => {
      const x = (idx / (sparkPoints.length - 1)) * width;
      const y = height - ((val - minVal) / (maxVal - minVal || 1)) * (height - 12) - 6;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}>
      {/* Room Switcher Tabs with layoutId */}
      <div
        role="tablist"
        aria-label="Filter devices by zone"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          overflowX: 'auto',
          scrollbarWidth: 'none',
          paddingBottom: 2,
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedRoom === 'all'}
          onClick={() => onSelectRoom('all')}
          style={{
            position: 'relative',
            minHeight: 40,
            padding: '8px 14px',
            borderRadius: '9999px',
            border: 'none',
            background: 'transparent',
            color: selectedRoom === 'all' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.6)',
            fontSize: '12px',
            fontFamily: 'var(--font-spatial-heading, "Plus Jakarta Sans", sans-serif)',
            fontWeight: selectedRoom === 'all' ? 700 : 500,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {selectedRoom === 'all' && (
            <motion.div
              layoutId="active-room-tab-pill"
              transition={SPRING_TRANSITIONS.morphPill}
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: '9999px',
                background: 'rgba(59, 130, 246, 0.2)',
                border: `1px solid ${accentColor}88`,
                boxShadow: `0 0 16px ${accentColor}33`,
                zIndex: 0,
              }}
            />
          )}
          <span style={{ position: 'relative', zIndex: 1 }}>All Zones</span>
        </button>

        {rooms.map((r) => {
          const isSelected = selectedRoom === r.id;
          return (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectRoom(r.id)}
              style={{
                position: 'relative',
                minHeight: 40,
                padding: '8px 14px',
                borderRadius: '9999px',
                border: 'none',
                background: 'transparent',
                color: isSelected ? '#FFFFFF' : 'rgba(255, 255, 255, 0.6)',
                fontSize: '12px',
                fontFamily: 'var(--font-spatial-heading, "Plus Jakarta Sans", sans-serif)',
                fontWeight: isSelected ? 700 : 500,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {isSelected && (
                <motion.div
                  layoutId="active-room-tab-pill"
                  transition={SPRING_TRANSITIONS.morphPill}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: '9999px',
                    background: 'rgba(59, 130, 246, 0.2)',
                    border: `1px solid ${accentColor}88`,
                    boxShadow: `0 0 16px ${accentColor}33`,
                    zIndex: 0,
                  }}
                />
              )}
              <span style={{ position: 'relative', zIndex: 1 }}>{r.name}</span>
            </button>
          );
        })}
      </div>

      {/* Telemetry Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 12,
        }}
      >
        {/* Real-Time Power Draw Card */}
        <div
          className="card"
          style={{
            padding: '16px 18px',
            borderRadius: '20px',
            background: 'rgba(255, 255, 255, 0.035)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.09)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: `${accentColor}22`,
                  color: accentColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Zap size={16} />
              </div>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'rgba(255,255,255,0.88)' }}>
                Live Load Telemetry
              </span>
            </div>
            <span
              className="tabular-numbers"
              style={{
                fontSize: '11px',
                color: '#60A5FA',
                display: 'flex',
                alignItems: 'center',
                gap: 3,
              }}
            >
              <TrendingDown size={13} /> -12% avg
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, margin: '8px 0' }}>
            <span
              className="tabular-numbers"
              style={{
                fontSize: '32px',
                fontWeight: 800,
                color: '#FFFFFF',
                lineHeight: 1,
              }}
            >
              <AnimatedNumber value={liveKw} decimals={2} />
            </span>
            <span style={{ fontSize: '14px', color: accentColor, fontWeight: 700 }}>kW</span>
            <span
              className="tabular-numbers"
              style={{
                fontSize: '12px',
                color: 'rgba(255,255,255,0.5)',
                marginLeft: 8,
              }}
            >
              (<AnimatedNumber value={livePowerWatts} suffix=" W" />)
            </span>
          </div>

          <div style={{ width: '100%', height: height, marginTop: 4, position: 'relative' }}>
            <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ overflow: 'visible' }}>
              <motion.path
                d={pathD}
                fill="none"
                stroke={accentColor}
                strokeWidth={2.5}
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: 'easeOut' }}
              />
            </svg>
          </div>
        </div>

        {/* Security & Access Perimeter Telemetry Card */}
        <div
          className="card"
          style={{
            padding: '16px 18px',
            borderRadius: '20px',
            background: 'rgba(255, 255, 255, 0.035)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: doorLocked ? '1px solid rgba(59, 130, 246, 0.22)' : '1px solid rgba(239, 68, 68, 0.35)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: doorLocked ? 'rgba(59, 130, 246, 0.16)' : 'rgba(239, 68, 68, 0.16)',
                  color: doorLocked ? '#60A5FA' : '#EF4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ShieldCheck size={16} />
              </div>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'rgba(255,255,255,0.88)' }}>
                Perimeter Telemetry
              </span>
            </div>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '9999px',
                background: doorLocked ? 'rgba(59, 130, 246, 0.16)' : 'rgba(239, 68, 68, 0.16)',
                color: doorLocked ? '#60A5FA' : '#F87171',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              {doorLocked ? 'Armed' : 'Disarmed'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '14px 0 6px 0', gap: 10 }}>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: '#FFFFFF' }}>
                Main Residence Gate
              </div>
              <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.5)' }}>
                Hold 0.5s to {doorLocked ? 'unlock' : 'lock'}
              </div>
            </div>

            <button
              type="button"
              onPointerDown={startHoldLock}
              onPointerUp={cancelHoldLock}
              onPointerLeave={cancelHoldLock}
              onPointerCancel={cancelHoldLock}
              aria-label={`Hold to ${doorLocked ? 'unlock' : 'lock'} Main Residence Gate`}
              style={{
                position: 'relative',
                overflow: 'hidden',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                minHeight: 44,
                padding: '8px 16px',
                borderRadius: '9999px',
                border: doorLocked ? '1px solid rgba(59, 130, 246, 0.45)' : '1px solid rgba(239, 68, 68, 0.45)',
                background: doorLocked ? 'rgba(59, 130, 246, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                color: doorLocked ? '#60A5FA' : '#EF4444',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              {holdProgress > 0 && (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: doorLocked ? 'rgba(239, 68, 68, 0.25)' : 'rgba(59, 130, 246, 0.25)',
                    transformOrigin: 'left center',
                    transform: `scaleX(${holdProgress / 100})`,
                  }}
                />
              )}
              <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {doorLocked ? <Lock size={13} /> : <Unlock size={13} />}
                <span>{doorLocked ? 'LOCKED' : 'UNLOCKED'}</span>
              </span>
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              borderRadius: '10px',
              background: 'rgba(0, 0, 0, 0.4)',
              border: '1px solid rgba(255,255,255,0.06)',
              fontSize: '11px',
              color: 'rgba(255,255,255,0.65)',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Video size={13} style={{ color: '#EF4444' }} />
              <span>North Lawn Cam · <strong style={{ color: '#FFFFFF' }}>Live</strong></span>
            </span>
            <span style={{ color: '#EF4444', fontWeight: 700, fontSize: '10px', display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#EF4444' }} />
              REC 4K
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
