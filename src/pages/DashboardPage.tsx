// ============================================================
// SPATIAL SMART-HOME FLAGSHIP DASHBOARD
// - Strictly separates Live hardware truth vs Isolated Demo state
// - Visual Mode Dock changes UI atmosphere ONLY (zero auto device writes)
// - Priority #4: Quick Actions above 2x2 Dashboard Statistics
// - Rotary Thermostat, Luminous Dimmer Cards, Bounded Energy Telemetry,
//   Accessible Room Tablist, Pin/Order + Lazy SVG/CSS Floorplan
// ============================================================
import { Suspense, lazy, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Zap, Wifi, WifiOff, Calendar, Lightbulb, ArrowRight,
  Bluetooth, Clock, AlertTriangle, Power, Sliders, Bell, Plus,
  Thermometer, MapPin,
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { useBluetooth } from '../services/bluetooth/useBluetooth';
import DeviceCard from '../components/DeviceCard';
import DeviceModal from '../components/DeviceModal';
import { showToast } from '../hooks/useToast';
import { format } from 'date-fns';
import { AnimatedNumber, StaggerList, StaggerItem } from '../components/motion/MotionPrimitives';
import { getEffectiveCapabilities } from '../models/capabilities';

import { SpatialModeId, SPATIAL_MODES } from '../styles/modes';
import { SpatialAmbientMesh } from '../components/spatial/SpatialAmbientMesh';
import { SpatialModeDock } from '../components/spatial/SpatialModeDock';
import { RotaryThermostatDial } from '../components/spatial/RotaryThermostatDial';
import { SpatialDimmerCard } from '../components/spatial/SpatialDimmerCard';
import { SpatialTelemetryHub } from '../components/spatial/SpatialTelemetryHub';

const FloorplanView = lazy(() => import('../components/spatial/FloorplanView'));

export default function DashboardPage() {
  const liveDevices = useAppStore((s) => s.devices);
  const liveRooms = useAppStore((s) => s.rooms);
  const liveEnergySamples = useAppStore((s) => s.liveEnergySamples);
  const demoSnapshot = useAppStore((s) => s.demoSnapshot);
  const schedules = useAppStore((s) => s.schedules);
  const preferences = useAppStore((s) => s.preferences);
  const bluetooth = useAppStore((s) => s.bluetooth);
  const setPreference = useAppStore((s) => s.setPreference);
  const updateDeviceThermostat = useAppStore((s) => s.updateDeviceThermostat);
  const togglePinDevice = useAppStore((s) => s.togglePinDevice);
  const { scan, connect, disconnect, sendDeviceCommand } = useBluetooth();

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [floorplanOpen, setFloorplanOpen] = useState(false);
  const [activeMode, setActiveMode] = useState<SpatialModeId>(
    (preferences.activeMode as SpatialModeId) && SPATIAL_MODES[preferences.activeMode as SpatialModeId]
      ? (preferences.activeMode as SpatialModeId)
      : 'morning'
  );
  const [selectedRoom, setSelectedRoom] = useState<string>('all');

  const isDemo = preferences.demoMode;
  const activeDevices = isDemo ? demoSnapshot.devices : liveDevices;
  const activeRooms = isDemo ? demoSnapshot.rooms : liveRooms;
  const activeEnergySamples = isDemo ? demoSnapshot.energySamples : liveEnergySamples;
  const currentModeConfig = SPATIAL_MODES[activeMode] || SPATIAL_MODES.morning;

  const climateDevice = useMemo(
    () => activeDevices.find((d) => d.category === 'climate') ?? null,
    [activeDevices]
  );
  const climateCaps = climateDevice ? getEffectiveCapabilities(climateDevice).thermostat : undefined;

  const now = new Date();
  const greeting = getGreeting(now);

  const stats = useMemo(() => {
    const total = activeDevices.length;
    const onCount = activeDevices.filter((d) => d.confirmedState === 'on').length;
    const supported = activeDevices.filter((d) => d.support === 'supported').length;
    const upcoming = schedules.filter((s) => s.enabled).length;
    return { total, onCount, supported, upcoming };
  }, [activeDevices, schedules]);

  const lightingDevices = useMemo(
    () => activeDevices.filter((d) => d.category === 'lighting'),
    [activeDevices]
  );

  const supportedLights = useMemo(
    () => activeDevices.filter((d) => d.category === 'lighting' && d.support === 'supported'),
    [activeDevices]
  );

  const pinnedIds = useMemo(() => preferences.pinnedDeviceIds ?? [], [preferences.pinnedDeviceIds]);

  const displayedDevices = useMemo(() => {
    const filtered =
      selectedRoom === 'all'
        ? activeDevices
        : activeDevices.filter((d) => d.roomId === selectedRoom);

    return [...filtered].sort((a, b) => {
      const aPinned = pinnedIds.includes(a.id) ? 0 : 1;
      const bPinned = pinnedIds.includes(b.id) ? 0 : 1;
      return aPinned - bPinned;
    });
  }, [activeDevices, pinnedIds, selectedRoom]);

  const isConnected = bluetooth.status === 'connected';

  async function handleConnectScan() {
    await scan();
    setTimeout(() => {
      const { deviceAddress: addr, deviceName: devName } = useAppStore.getState().bluetooth;
      if (addr && devName) connect(addr, devName);
    }, 1500);
  }

  async function handleAllLights(state: 'on' | 'off') {
    const eligibleLights = activeDevices.filter(
      (d) => d.category === 'lighting' && (isDemo || d.support === 'supported')
    );
    if (eligibleLights.length === 0) {
      showToast('No controllable lights in Live mode. Connect BLE hardware or enable Demo.', 'warning');
      return;
    }
    let okCount = 0;
    for (const light of eligibleLights) {
      const ok = await sendDeviceCommand(light.id, state, isDemo);
      if (ok) okCount += 1;
    }
    showToast(
      `Turned ${state.toUpperCase()} ${okCount}/${eligibleLights.length} lights`,
      okCount === eligibleLights.length ? 'success' : 'warning'
    );
  }

  // Visual mode changes UI atmosphere ONLY — never triggers device writes
  const handleSelectMode = (modeId: SpatialModeId) => {
    setActiveMode(modeId);
    setPreference('activeMode', modeId);
  };

  return (
    <div style={{ position: 'relative', width: '100%', minHeight: '100%' }}>
      <SpatialAmbientMesh activeMode={activeMode} />

      <div style={{ position: 'relative', zIndex: 10 }}>
        {isDemo && (
          <div className="demo-banner" role="note" aria-label="Demo mode active">
            <AlertTriangle size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              <strong>DEMO WORKSPACE</strong> — Controls and charts are isolated simulations. Zero hardware commands sent.
            </span>
            <Link to="/settings" style={{ marginLeft: 'auto', color: 'inherit', textDecoration: 'underline', fontSize: 'var(--text-xs)', flexShrink: 0 }}>
              Settings
            </Link>
          </div>
        )}

        {/* Spatial Hero & Status Header */}
        <section
          className="glass-card"
          aria-label="Home overview"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            marginBottom: '16px',
            borderRadius: '22px',
            background: 'var(--color-surface)',
            border: '1px solid var(--specular-border, var(--color-border))',
            boxShadow: 'var(--shadow-md)',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <p className="tabular-numbers" style={{ fontSize: '11px', color: 'var(--color-text-tertiary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {greeting}
            </p>
            <h2 style={{ margin: 0, lineHeight: 1.15, fontSize: 'var(--text-xl)', fontFamily: 'var(--font-spatial-heading)', fontWeight: 800, color: 'var(--color-text-primary)' }}>
              Your Smart Residence
            </h2>
            <p style={{ fontSize: '12px', marginTop: 2, color: 'var(--color-text-secondary)', margin: 0 }}>
              {format(now, 'EEEE, d MMMM · hh:mm a')}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Link
              to="/smart-modes"
              title="Visual theme only. Click to review & apply device presets"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                minHeight: 36,
                padding: '6px 12px',
                borderRadius: '9999px',
                background: currentModeConfig.badgeBg,
                border: `1px solid ${currentModeConfig.primaryColor}55`,
                color: currentModeConfig.primaryColor,
                fontSize: '12px',
                fontWeight: 700,
              }}
            >
              <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: '50%', background: currentModeConfig.primaryColor }} />
              <span>{currentModeConfig.name} Atmosphere</span>
            </Link>

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                minHeight: 36,
                padding: '6px 12px',
                borderRadius: '9999px',
                background: isDemo
                  ? 'rgba(56, 189, 248, 0.14)'
                  : isConnected
                    ? 'rgba(59, 130, 246, 0.16)'
                    : 'rgba(148, 163, 184, 0.12)',
                color: isDemo ? '#38BDF8' : isConnected ? '#60A5FA' : 'var(--color-text-secondary)',
                fontSize: '12px',
                fontWeight: 600,
                border: isDemo
                  ? '1px solid rgba(56, 189, 248, 0.35)'
                  : isConnected
                    ? '1px solid rgba(59, 130, 246, 0.35)'
                    : '1px solid var(--color-border)',
                whiteSpace: 'nowrap',
              }}
            >
              <span aria-hidden="true" style={{ fontSize: 9 }}>{isConnected || isDemo ? '●' : '○'}</span>
              <span>{isDemo ? 'Simulated Demo' : isConnected ? 'ESP32 BLE Online' : 'BLE Standby'}</span>
            </div>
          </div>
        </section>

        {/* 5 Choreographed Visual Atmosphere Modes */}
        <div style={{ marginBottom: 20 }}>
          <SpatialModeDock activeMode={activeMode} onSelectMode={handleSelectMode} />
        </div>

        {/* PRIORITY #4: Quick Actions Row ABOVE Dashboard Statistics */}
        <div className="section-header" style={{ marginBottom: 'var(--space-2)' }}>
          <h3 style={{ fontFamily: 'var(--font-spatial-heading)' }}>Quick Actions</h3>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-expanded={floorplanOpen}
            onClick={() => setFloorplanOpen((v) => !v)}
            style={{ minHeight: 44 }}
          >
            <MapPin size={14} aria-hidden="true" />
            <span>{floorplanOpen ? 'Hide Floorplan' : 'Spatial Floorplan'}</span>
          </button>
        </div>

        <div
          className="mobile-quick-actions quick-actions-scroll"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 'var(--space-2)',
            paddingBottom: 'var(--space-1)',
            marginBottom: 'var(--space-5)',
            maxWidth: '100%',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap', borderColor: '#3B82F6', color: '#60A5FA' }}
            onClick={() => setAddModalOpen(true)}
          >
            <Plus size={15} aria-hidden="true" /> Add a Device
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap', borderColor: '#3B82F6', color: '#60A5FA' }}
            onClick={() => handleAllLights('on')}
          >
            <Power size={15} aria-hidden="true" /> All Lights ON
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap' }}
            onClick={() => handleAllLights('off')}
          >
            <Power size={15} aria-hidden="true" /> All Lights OFF
          </button>

          {!isConnected ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap' }}
              onClick={handleConnectScan}
              disabled={bluetooth.status === 'connecting' || bluetooth.status === 'scanning'}
            >
              <Bluetooth size={16} aria-hidden="true" />
              {bluetooth.status === 'connecting' ? 'Connecting…' :
               bluetooth.status === 'scanning' ? 'Scanning…' : 'Connect BT'}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap' }}
              onClick={disconnect}
            >
              <WifiOff size={16} aria-hidden="true" />
              Disconnect
            </button>
          )}

          <Link to="/smart-modes" className="btn btn-secondary" style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap' }}>
            <Sliders size={16} aria-hidden="true" /> Smart Modes
          </Link>
          <Link to="/notifications" className="btn btn-secondary" style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap' }}>
            <Bell size={16} aria-hidden="true" /> Notifications
          </Link>
          <Link to="/devices" className="btn btn-secondary" style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap' }}>
            <Zap size={16} aria-hidden="true" /> All Devices
          </Link>
          <Link to="/schedules" className="btn btn-secondary" style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap' }}>
            <Calendar size={16} aria-hidden="true" /> Schedules
          </Link>
          <Link to="/rooms" className="btn btn-secondary" style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap' }}>
            Rooms
          </Link>
          <Link to="/bluetooth" className="btn btn-secondary" style={{ flexShrink: 0, minHeight: 44, borderRadius: 'var(--radius-full)', whiteSpace: 'nowrap' }}>
            <Bluetooth size={16} aria-hidden="true" /> Bluetooth
          </Link>
        </div>

        {/* Optional Lazy-Loaded SVG/CSS Floorplan */}
        {floorplanOpen && (
          <div style={{ marginBottom: 20 }}>
            <Suspense fallback={<div className="glass-card" style={{ padding: 24 }}>Loading Floorplan…</div>}>
              <FloorplanView
                rooms={activeRooms}
                devices={activeDevices}
                selectedRoom={selectedRoom}
                onSelectRoom={setSelectedRoom}
                isDemo={isDemo}
              />
            </Suspense>
          </div>
        )}

        {/* PRIORITY #5: 2x2 Dashboard Telemetry Statistics Grid */}
        <StaggerList
          className="mobile-dashboard-stats"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 'var(--space-3)',
            marginBottom: 'var(--space-5)',
          }}
        >
          <StaggerItem className="stat-card glass-card">
            <div className="stat-card-icon" style={{ background: 'var(--color-accent-light)', color: 'var(--color-accent)' }}>
              <Zap size={20} aria-hidden="true" />
            </div>
            <div className="stat-card-value tabular-numbers">
              <AnimatedNumber value={stats.total} />
            </div>
            <div className="stat-card-label">Configured Devices</div>
          </StaggerItem>

          <StaggerItem className="stat-card glass-card">
            <div className="stat-card-icon" style={{ background: 'var(--color-state-on-bg)', color: 'var(--color-state-on)' }}>
              <Lightbulb size={20} aria-hidden="true" />
            </div>
            <div className="stat-card-value tabular-numbers">
              <AnimatedNumber value={stats.onCount} />
            </div>
            <div className="stat-card-label">Devices ON</div>
          </StaggerItem>

          <StaggerItem className="stat-card glass-card">
            <div
              className="stat-card-icon"
              style={{
                background: isConnected ? 'var(--color-success-bg)' : 'var(--color-state-off-bg)',
                color: isConnected ? 'var(--color-on-success)' : 'var(--color-text-tertiary)',
              }}
            >
              {isConnected ? <Wifi size={20} aria-hidden="true" /> : <WifiOff size={20} aria-hidden="true" />}
            </div>
            <div className="stat-card-value" style={{ fontSize: 'var(--text-xl)' }}>
              {bluetooth.status === 'connected' ? 'Online' : 'Offline'}
            </div>
            <div className="stat-card-label">BT Status</div>
          </StaggerItem>

          <StaggerItem className="stat-card glass-card">
            <div className="stat-card-icon" style={{ background: 'var(--color-info-bg)', color: 'var(--color-on-info)' }}>
              <Calendar size={20} aria-hidden="true" />
            </div>
            <div className="stat-card-value tabular-numbers">
              <AnimatedNumber value={stats.upcoming} />
            </div>
            <div className="stat-card-label">Active Schedules</div>
          </StaggerItem>
        </StaggerList>

        {/* Spatial Bento Grid: Rotary Thermostat & Luminous Dimmer Lights */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
            gap: 16,
            marginBottom: 24,
          }}
        >
          <section
            className="glass-card"
            aria-label="Climate center"
            style={{
              borderRadius: '24px',
              padding: '20px',
              background: 'var(--color-surface)',
              border: '1px solid var(--specular-border, var(--color-border))',
              boxShadow: 'var(--shadow-md)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Thermometer size={16} style={{ color: currentModeConfig.primaryColor }} aria-hidden="true" />
                <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)', fontFamily: 'var(--font-spatial-heading)' }}>
                  {climateDevice?.name ?? 'Climate Center'}
                </h4>
              </div>
              <span className="badge" style={{ fontSize: 10 }}>
                {isDemo ? 'Simulated' : climateDevice?.support === 'supported' ? 'Live' : 'No HVAC'}
              </span>
            </div>

            <RotaryThermostatDial
              temperature={climateCaps?.targetTempC ?? 21.5}
              measuredTempC={climateCaps?.measuredTempC ?? (isDemo ? 23.6 : null)}
              minC={climateCaps?.minC ?? 16}
              maxC={climateCaps?.maxC ?? 30}
              stepC={climateCaps?.stepC ?? 0.5}
              tempUnit={preferences.tempUnit}
              hvacState={climateCaps?.mode ?? currentModeConfig.hvacState}
              accentColor={currentModeConfig.primaryColor}
              onChange={(nextTempC) => {
                if (!climateDevice) return;
                updateDeviceThermostat(climateDevice.id, nextTempC, isDemo);
                showToast(
                  `Setpoint committed: ${nextTempC.toFixed(1)}°C`,
                  'info'
                );
              }}
            />
          </section>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Lightbulb size={16} style={{ color: currentModeConfig.primaryColor }} aria-hidden="true" />
                <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)', fontFamily: 'var(--font-spatial-heading)' }}>
                  Luminous Light Dimmers
                </h4>
              </div>
              <span style={{ fontSize: '11px', color: 'var(--color-text-tertiary)' }}>
                Drag track · Release commits
              </span>
            </div>

            {lightingDevices.slice(0, 2).map((dev) => {
              const rObj = activeRooms.find((r) => r.id === dev.roomId);
              return (
                <SpatialDimmerCard
                  key={dev.id}
                  device={dev}
                  roomName={rObj?.name}
                  isPinned={pinnedIds.includes(dev.id)}
                  onTogglePin={togglePinDevice}
                />
              );
            })}
          </div>
        </div>

        {/* Room Switcher, Bounded Energy Telemetry & Security */}
        <div style={{ marginBottom: 24 }}>
          <SpatialTelemetryHub
            selectedRoom={selectedRoom}
            onSelectRoom={setSelectedRoom}
            rooms={activeRooms}
            devices={activeDevices}
            energySamples={activeEnergySamples}
            isDemo={isDemo}
            activeMode={activeMode}
            accentColor={currentModeConfig.primaryColor}
          />
        </div>

        {/* Hardware Confirmed Outputs (Live Hardware only) */}
        {!isDemo && supportedLights.length > 0 && (
          <>
            <div className="section-divider">
              <div className="section-divider-line" />
              <span className="section-divider-label">Hardware — Confirmed Outputs</span>
              <div className="section-divider-line" />
            </div>
            <div className="grid-auto" style={{ marginBottom: 'var(--space-5)' }}>
              {supportedLights.map((d) => (
                <DeviceCard key={d.id} device={d} />
              ))}
            </div>
          </>
        )}

        {/* Room Tabpanel Device Grid (Transform-only AnimatePresence; exiting non-interactive) */}
        <div
          id="room-devices-tabpanel"
          role="tabpanel"
          aria-labelledby={`room-tab-${selectedRoom}`}
        >
          <div className="section-header" style={{ marginBottom: 'var(--space-3)' }}>
            <h3 style={{ fontFamily: 'var(--font-spatial-heading)' }}>
              {selectedRoom === 'all'
                ? 'All Devices'
                : `${activeRooms.find((r) => r.id === selectedRoom)?.name ?? 'Room'} Devices`}
            </h3>
            <Link to="/devices" className="btn btn-ghost btn-sm" style={{ gap: 'var(--space-1)', minHeight: 44 }}>
              View All <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div
            className="mobile-device-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
              gap: 'var(--space-3)',
              marginBottom: 'var(--space-5)',
            }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {displayedDevices.slice(0, 8).map((d) => (
                <motion.div
                  key={d.id}
                  layout="position"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94, pointerEvents: 'none' }}
                  transition={currentModeConfig.spring}
                >
                  <DeviceCard device={d} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

        {/* Upcoming Schedules */}
        {schedules.length > 0 && (
          <>
            <div className="section-header" style={{ marginBottom: 'var(--space-3)' }}>
              <h3 style={{ fontFamily: 'var(--font-spatial-heading)' }}>Upcoming Schedules</h3>
              <Link to="/schedules" className="btn btn-ghost btn-sm" style={{ minHeight: 44 }}>
                View All <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <div
              className="glass-card"
              style={{ display: 'flex', flexDirection: 'column', gap: 0, overflow: 'hidden', marginBottom: 'var(--space-5)' }}
            >
              <div
                className="alert info"
                style={{ margin: 'var(--space-3) var(--space-4) 0', fontSize: 'var(--text-xs)', borderRadius: 'var(--radius-md)' }}
              >
                <Clock size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                Schedules run only while this app is open.
              </div>
              {schedules.filter((s) => s.enabled).slice(0, 3).map((sched, idx, arr) => {
                const devName =
                  activeDevices.find((d) => d.id === sched.deviceIds[0])?.name ??
                  liveDevices.find((d) => d.id === sched.deviceIds[0])?.name ??
                  'Device';
                const [h, m] = sched.time.split(':').map(Number);
                const period = h >= 12 ? 'PM' : 'AM';
                const h12 = h % 12 || 12;
                return (
                  <div
                    key={sched.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-3)',
                      padding: 'var(--space-3) var(--space-4)',
                      borderBottom: idx < arr.length - 1 ? '1px solid var(--color-border-subtle)' : undefined,
                    }}
                  >
                    <div style={{ textAlign: 'center', minWidth: 44 }}>
                      <div className="tabular-numbers" style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--color-text-primary)', lineHeight: 1 }}>
                        {String(h12).padStart(2, '0')}:{String(m).padStart(2, '0')}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--color-text-tertiary)', fontWeight: 600 }}>{period}</div>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--color-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {sched.name}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-tertiary)' }}>
                        {devName} · {sched.repeat}
                      </div>
                    </div>
                    <span className={`badge ${sched.action === 'on' ? 'badge-on' : 'badge-off'}`}>
                      {sched.action.toUpperCase()}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {addModalOpen && (
        <DeviceModal isOpen={addModalOpen} mode="add" onClose={() => setAddModalOpen(false)} />
      )}
    </div>
  );
}

function getGreeting(d: Date): string {
  const h = d.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
