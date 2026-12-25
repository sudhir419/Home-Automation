// ============================================================
// SPATIAL TELEMETRY HUB & ACCESSIBLE ROOM SWITCHER
// - Roving-focus ARIA tablist room filter (Demo 5 rooms vs honest Live rooms)
// - Energy Card: bounded samples + trapezoidal kWh skipping wide gaps + table
// - Presence / Hold-to-Confirm Gate Lock / Camera with single-shot ACK pulse
// - Pausable Lounge Audio Visualizer respecting reduced-motion
// ============================================================
import React, { useState, useRef } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  ShieldCheck, Lock, Unlock, Video, Zap, Pause, Play, Table2,
} from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { SPATIAL_MODES, type SpatialModeId } from '../../styles/modes';
import { computeTrapezoidalEnergyKWh } from '../../models/capabilities';
import type { Device, EnergySample, Room } from '../../models/types';
import { showToast } from '../../hooks/useToast';

interface Props {
  selectedRoom: string;
  onSelectRoom: (roomId: string) => void;
  rooms: Room[];
  devices: Device[];
  energySamples: EnergySample[];
  isDemo: boolean;
  activeMode: SpatialModeId;
  accentColor?: string;
}

export function SpatialTelemetryHub({
  selectedRoom,
  onSelectRoom,
  rooms,
  devices,
  energySamples,
  isDemo,
  activeMode,
  accentColor = '#3B82F6',
}: Props) {
  const osReducedMotion = useReducedMotion();
  const motionPref = useAppStore(
    (s) => s.preferences.motionPreference ?? (s.preferences.reducedMotion ? 'reduced' : 'system')
  );
  const doorLocked = useAppStore((s) => s.demoSnapshot.gateLocked);
  const setDemoGateLocked = useAppStore((s) => s.setDemoGateLocked);

  const [holdProgress, setHoldProgress] = useState(0);
  const [pulseCount, setPulseCount] = useState(0);
  const [showTable, setShowTable] = useState(false);
  const [eqPaused, setEqPaused] = useState(false);

  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const shouldReduceMotion =
    motionPref === 'reduced' ||
    (motionPref === 'system' && Boolean(osReducedMotion));

  const tabs = [{ id: 'all', name: 'All Rooms', deviceCount: devices.length }, ...rooms.map((r) => ({
    id: r.id,
    name: r.name,
    deviceCount: devices.filter((d) => d.roomId === r.id).length,
    presence: r.simulatedPresence,
  }))];

  const handleTabKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;

    e.preventDefault();
    const targetId = tabs[nextIndex].id;
    onSelectRoom(targetId);
    const el = tabRefs.current[targetId];
    el?.focus();
    el?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  };

  // Trapezoidal energy integration over bounded timestamped samples
  const { kWh, elapsedHours, skippedGaps } = computeTrapezoidalEnergyKWh(energySamples);
  const latestWatts = energySamples.length > 0 ? energySamples[energySamples.length - 1].watts : 0;
  const liveKw = (latestWatts / 1000).toFixed(2);

  // Chart polyline derived directly from actual timestamped energySamples
  const chartWidth = 260;
  const chartHeight = 56;
  const wattsArr = energySamples.map((s) => s.watts);
  const minW = wattsArr.length ? Math.min(...wattsArr) : 0;
  const maxW = wattsArr.length ? Math.max(...wattsArr) : 100;
  const spanW = maxW - minW || 1;
  const pathD =
    energySamples.length >= 2
      ? energySamples
          .map((pt, idx) => {
            const x = (idx / (energySamples.length - 1)) * chartWidth;
            const y = chartHeight - ((pt.watts - minW) / spanW) * (chartHeight - 14) - 7;
            return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  // Hold-to-confirm gate lock (Demo only)
  const startHoldLock = () => {
    if (!isDemo) {
      showToast('Gate controller requires hardware lock integration', 'warning');
      return;
    }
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
        const nextLocked = !doorLocked;
        setDemoGateLocked(nextLocked);
        setPulseCount((c) => c + 1);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(25);
          } catch {
            // optional
          }
        }
        showToast(
          nextLocked ? '[DEMO] Perimeter Gate Locked' : '[DEMO] Perimeter Gate Unlocked',
          nextLocked ? 'info' : 'warning'
        );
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}>
      {/* Accessible Room Filter Switcher */}
      <LayoutGroup id="room-filter-tabs">
        <div
          role="tablist"
          aria-label="Filter devices by room"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            overflowX: 'auto',
            paddingBottom: 4,
            scrollbarWidth: 'none',
          }}
        >
          {tabs.map((tab, idx) => {
            const isSelected = selectedRoom === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`room-tab-${tab.id}`}
                role="tab"
                aria-selected={isSelected}
                aria-controls="room-devices-tabpanel"
                tabIndex={isSelected ? 0 : -1}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={(e) => {
                  onSelectRoom(tab.id);
                  e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                }}
                style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  minHeight: 44,
                  padding: '8px 14px',
                  borderRadius: 9999,
                  border: `1px solid ${isSelected ? `${accentColor}66` : 'var(--color-border)'}`,
                  background: 'transparent',
                  color: isSelected ? '#FFFFFF' : 'var(--color-text-secondary)',
                  fontSize: 12,
                  fontWeight: isSelected ? 700 : 500,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {isSelected && (
                  <motion.span
                    layoutId="active-room-pill"
                    transition={SPATIAL_MODES[activeMode].spring}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 9999,
                      background: `${accentColor}30`,
                      border: `1px solid ${accentColor}88`,
                      zIndex: 0,
                    }}
                  />
                )}
                <span style={{ position: 'relative', zIndex: 1 }}>{tab.name}</span>
                <span
                  className="tabular-nums"
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    fontSize: 10,
                    opacity: 0.78,
                    fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
                  }}
                >
                  {tab.deviceCount}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Telemetry Row: Energy Card & Security/Presence Card */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 12,
          width: '100%',
        }}
      >
        {/* Bounded Trapezoidal Energy Telemetry Card */}
        <section className="glass-card" aria-label="Energy telemetry" style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Zap size={15} style={{ color: accentColor }} aria-hidden="true" />
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                Power &amp; Energy
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="badge" style={{ fontSize: 10 }}>
                {isDemo ? 'Simulated' : energySamples.length >= 2 ? 'Measured' : 'Awaiting Samples'}
              </span>
              {energySamples.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-expanded={showTable}
                  aria-label={showTable ? 'Hide energy sample table' : 'Inspect energy sample table'}
                  onClick={() => setShowTable((v) => !v)}
                  style={{ minWidth: 36, minHeight: 36 }}
                >
                  <Table2 size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
            <div>
              <div
                className="tabular-nums"
                style={{
                  fontSize: 26,
                  fontWeight: 800,
                  fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
                  color: 'var(--color-text-primary)',
                }}
              >
                {energySamples.length > 0 ? `${liveKw} kW` : '--'}
              </div>
              <div className="tabular-nums" style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                Integrated: {kWh.toFixed(3)} kWh ({elapsedHours.toFixed(2)} hrs)
                {skippedGaps > 0 ? ` · ${skippedGaps} gap skipped` : ''}
              </div>
            </div>
          </div>

          {energySamples.length >= 2 ? (
            <div style={{ position: 'relative' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-mono-numbers)' }}>
                <span>Peak {maxW}W</span>
                <span>Min {minW}W</span>
              </div>
              <svg
                width="100%"
                height={chartHeight}
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                preserveAspectRatio="none"
                role="img"
                aria-label={`Power waveform from ${minW} watts to ${maxW} watts across ${energySamples.length} timestamped samples`}
              >
                <path
                  d={pathD}
                  fill="none"
                  stroke={accentColor}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-mono-numbers)' }}>
                <span>{new Date(energySamples[0].timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                <span>{new Date(energySamples[energySamples.length - 1].timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', padding: '12px 0' }}>
              No confirmed live telemetry samples recorded yet.
            </div>
          )}

          {showTable && energySamples.length > 0 && (
            <div style={{ marginTop: 10, maxHeight: 150, overflowY: 'auto', borderTop: '1px solid var(--color-border-subtle)', paddingTop: 8 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, fontFamily: 'var(--font-mono-numbers)' }}>
                <thead>
                  <tr style={{ color: 'var(--color-text-tertiary)', textAlign: 'left' }}>
                    <th style={{ padding: '4px 6px' }}>Time</th>
                    <th style={{ padding: '4px 6px' }}>Load (W)</th>
                  </tr>
                </thead>
                <tbody>
                  {energySamples.slice(-10).map((s) => (
                    <tr key={s.timestamp} style={{ borderTop: '1px solid var(--color-border-subtle)' }}>
                      <td style={{ padding: '4px 6px' }}>{new Date(s.timestamp).toLocaleTimeString()}</td>
                      <td style={{ padding: '4px 6px' }}>{s.watts} W</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Security & Presence / Lounge Equalizer Card */}
        <section className="glass-card" aria-label="Perimeter and room telemetry" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={15} style={{ color: doorLocked ? '#34D399' : '#F59E0B' }} aria-hidden="true" />
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                Perimeter &amp; Presence
              </span>
            </div>
            <span className="badge" style={{ fontSize: 10 }}>
              {isDemo ? 'Simulated' : 'Sensor Unavailable'}
            </span>
          </div>

          {/* One-shot confirmed change pulse badge */}
          <motion.div
            key={pulseCount}
            initial={pulseCount > 0 && !shouldReduceMotion ? { scale: 0.96, opacity: 0.7 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.28 }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 12,
              background: doorLocked ? 'rgba(52, 211, 153, 0.10)' : 'rgba(245, 158, 11, 0.12)',
              border: `1px solid ${doorLocked ? 'rgba(52, 211, 153, 0.35)' : 'rgba(245, 158, 11, 0.40)'}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {doorLocked ? <Lock size={16} color="#34D399" aria-hidden="true" /> : <Unlock size={16} color="#F59E0B" aria-hidden="true" />}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  {isDemo ? (doorLocked ? 'Main Gate Locked' : 'Main Gate Unlocked') : 'Lock Telemetry Unconfigured'}
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Video size={11} aria-hidden="true" />
                  <span>{isDemo ? 'Entry Camera: Standby (Simulated)' : 'Camera not paired'}</span>
                </div>
              </div>
            </div>

            {isDemo && (
              <button
                type="button"
                aria-label={doorLocked ? 'Hold to unlock simulated perimeter gate' : 'Hold to lock simulated perimeter gate'}
                onPointerDown={startHoldLock}
                onPointerUp={cancelHoldLock}
                onPointerLeave={cancelHoldLock}
                onPointerCancel={cancelHoldLock}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    const nextLocked = !doorLocked;
                    setDemoGateLocked(nextLocked);
                    setPulseCount((c) => c + 1);
                  }
                }}
                style={{
                  position: 'relative',
                  minHeight: 44,
                  padding: '8px 14px',
                  borderRadius: 9999,
                  border: '1px solid var(--color-border)',
                  background: 'var(--surface-solid, #11141C)',
                  color: 'var(--color-text-primary)',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    transformOrigin: 'left center',
                    transform: `scaleX(${holdProgress / 100})`,
                    background: 'rgba(59, 130, 246, 0.35)',
                  }}
                />
                <span style={{ position: 'relative', zIndex: 1 }}>
                  {holdProgress > 0 ? `${Math.round(holdProgress)}%` : doorLocked ? 'Hold Unlock' : 'Hold Lock'}
                </span>
              </button>
            )}
          </motion.div>

          {/* Party Mode Pausable Audio Equalizer */}
          {activeMode === 'party' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                paddingTop: 6,
                borderTop: '1px solid var(--color-border-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 22 }} aria-hidden="true">
                {[0.55, 0.9, 0.65, 1.0, 0.72, 0.85, 0.5].map((h, i) => (
                  <motion.span
                    key={i}
                    animate={
                      eqPaused || shouldReduceMotion
                        ? { transform: `scaleY(${h})` }
                        : { transform: [`scaleY(${h * 0.45})`, `scaleY(${h})`, `scaleY(${h * 0.6})`] }
                    }
                    transition={
                      eqPaused || shouldReduceMotion
                        ? { duration: 0.15 }
                        : { duration: 0.7 + i * 0.1, repeat: Infinity, repeatType: 'mirror' }
                    }
                    style={{
                      width: 4,
                      height: 20,
                      borderRadius: 2,
                      transformOrigin: 'bottom center',
                      background: SPATIAL_MODES.party.primaryColor,
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={eqPaused ? 'Resume visualizer motion' : 'Pause visualizer motion'}
                onClick={() => setEqPaused((p) => !p)}
                style={{ minHeight: 44 }}
              >
                {eqPaused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
                <span>{eqPaused ? 'Resume' : 'Pause'}</span>
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
