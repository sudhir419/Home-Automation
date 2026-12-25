// ============================================================
// BLUETOOTH PAGE — Animated Radar Scan, Staggered Discovered Devices,
// Error Shake w/ Retry CTA & Status Chip
// ============================================================
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bluetooth, BluetoothOff, RefreshCw, Unlink,
  AlertCircle, Info, CheckCircle, WifiOff,
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { useBluetooth } from '../services/bluetooth/useBluetooth';
import {
  bluetoothAdapter,
  getBLEConfig,
  getBluetoothAvailability,
} from '../services/bluetooth/bluetoothService';
import { SlideUp } from '../components/motion/MotionPrimitives';
import { MOTION_SPRINGS } from '../styles/motion';

type FoundDevice = { name: string; address: string };

const btAvailability = getBluetoothAvailability();
const isWebBTSupported = btAvailability === 'supported';
const isHTTPS = btAvailability !== 'requires-https';

function SignalBars({ strength = 3 }: { strength?: number }) {
  const bars = [1, 2, 3, 4];
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 16 }}>
      {bars.map((b) => (
        <div
          key={b}
          style={{
            width: 4,
            height: 4 + b * 3,
            borderRadius: 2,
            background: b <= strength ? 'var(--color-accent)' : 'var(--color-border)',
            transition: 'background 0.3s',
          }}
        />
      ))}
    </div>
  );
}

export default function BluetoothPage() {
  const navigate = useNavigate();
  const bluetooth = useAppStore((s) => s.bluetooth);
  const demoMode = useAppStore((s) => s.preferences.demoMode);
  const setPreference = useAppStore((s) => s.setPreference);
  const { connect, disconnect } = useBluetooth();
  const [foundDevices, setFoundDevices] = useState<FoundDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const addActivity = useAppStore((s) => s.addActivity);
  const setBluetooth = useAppStore((s) => s.setBluetooth);
  const bleConfig = getBLEConfig();

  const isConnected = bluetooth.status === 'connected';
  const isConnecting = bluetooth.status === 'connecting';
  const isError = bluetooth.status === 'error';

  const statusLabel = isConnected
    ? `Connected to ${bluetooth.deviceName ?? 'ESP32'}`
    : isConnecting
    ? 'Connecting…'
    : scanning
    ? 'Scanning…'
    : isError
    ? 'Connection Failed'
    : 'Ready to Connect';

  async function handleScan() {
    setFoundDevices([]);
    setScanning(true);
    setInfoNotice(null);
    setBluetooth({ status: 'scanning', errorMessage: null });
    addActivity({
      category: 'bluetooth',
      level: 'info',
      title: 'Scanning for devices…',
      detail: null,
      isHardwareConfirmed: false,
    });
    try {
      await bluetoothAdapter.startScan((name, address) => {
        setFoundDevices((prev) => {
          const exists = prev.some((d) => d.address === address);
          return exists ? prev : [...prev, { name, address }];
        });
        setBluetooth({ status: 'ready', deviceName: name, deviceAddress: address });
        addActivity({
          category: 'bluetooth',
          level: 'success',
          title: `Found: ${name}`,
          detail: address,
          isHardwareConfirmed: false,
        });
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const isCancellation =
        msg.toLowerCase().includes('cancelled') ||
        msg.toLowerCase().includes('canceled') ||
        msg.toLowerCase().includes('user cancelled');

      if (isCancellation) {
        setBluetooth({ status: 'disconnected', errorMessage: null });
        setInfoNotice('Device selection cancelled. Tap "Scan for Devices" to try again.');
      } else {
        setBluetooth({ status: 'error', errorMessage: msg });
      }
    } finally {
      setScanning(false);
    }
  }

  async function handleDisconnect() {
    await disconnect();
    setFoundDevices([]);
    setInfoNotice(null);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2>Bluetooth</h2>
            <p>Manage BLE device connection and pairing</p>
          </div>
          <span
            className={`badge ${isConnected ? 'badge-connected' : 'badge-disconnected'}`}
            style={{ padding: '5px 12px', fontSize: 11 }}
          >
            {isConnected ? '● Connected' : isConnecting ? '● Connecting' : '○ Disconnected'}
          </span>
        </div>
      </div>

      {!isWebBTSupported && (
        <div className="alert warning" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <WifiOff size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              Web Bluetooth is unavailable in this browser (unsupported on iOS Safari and non-Chromium engines). Use <strong>Chrome/Edge on Android or Desktop</strong> over HTTPS, or explore in <strong>Demo Mode</strong>.
            </span>
          </div>
          {!demoMode && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ minHeight: 44 }}
              onClick={() => {
                setPreference('demoMode', true);
                navigate('/');
              }}
            >
              Switch to Isolated Demo Mode
            </button>
          )}
        </div>
      )}
      {isWebBTSupported && !isHTTPS && (
        <div className="alert warning" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              Web Bluetooth requires a secure context (HTTPS or localhost). Open the production HTTPS origin or use <strong>Demo Mode</strong> locally.
            </span>
          </div>
          {!demoMode && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ minHeight: 44 }}
              onClick={() => {
                setPreference('demoMode', true);
                navigate('/');
              }}
            >
              Enter Demo Mode
            </button>
          )}
        </div>
      )}

      {/* Status & Radar Card with Error Shake */}
      <motion.div
        animate={isError ? { x: [-6, 6, -4, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.36 }}
        className="glass-card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          padding: '24px 20px',
          gap: 16,
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 20,
        }}
      >
        {/* Radar Animation */}
        <div
          style={{
            position: 'relative',
            width: 96,
            height: 96,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {(scanning || isConnecting) &&
            [0, 0.7, 1.4].map((delay, idx) => (
              <motion.div
                key={idx}
                initial={{ scale: 0.75, opacity: 0.7 }}
                animate={{ scale: 2.1, opacity: 0 }}
                transition={{ duration: 2.1, delay, repeat: Infinity, ease: 'easeOut' }}
                style={{
                  position: 'absolute',
                  width: 64,
                  height: 64,
                  borderRadius: '50%',
                  border: '2px solid #3B82F6',
                  pointerEvents: 'none',
                  willChange: 'transform, opacity',
                }}
              />
            ))}

          <motion.div
            animate={isConnected ? { scale: [1, 1.08, 1] } : { scale: 1 }}
            transition={MOTION_SPRINGS.snappy}
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              background: isConnected
                ? 'var(--color-accent)'
                : isError
                ? '#ef4444'
                : scanning || isConnecting
                ? 'var(--color-accent)'
                : 'var(--color-surface-raised)',
              border: `2px solid ${isError ? '#ef4444' : 'var(--color-accent)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isConnected || scanning || isConnecting || isError ? '#fff' : 'var(--color-accent)',
              zIndex: 1,
              position: 'relative',
              boxShadow: isConnected ? 'var(--color-accent-glow)' : 'none',
            }}
          >
            {isError ? (
              <BluetoothOff size={30} aria-hidden="true" />
            ) : isConnected ? (
              <CheckCircle size={30} aria-hidden="true" />
            ) : (
              <Bluetooth size={30} aria-hidden="true" />
            )}
          </motion.div>
        </div>

        <div style={{ width: '100%' }}>
          <h3 style={{ margin: 0, marginBottom: 4, fontSize: 'var(--text-lg)' }}>{statusLabel}</h3>
          {isConnected && bluetooth.deviceAddress && (
            <div
              className="tabular-numbers"
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--color-text-tertiary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              {bluetooth.deviceAddress}
              <SignalBars strength={3} />
            </div>
          )}

          {infoNotice && (
            <div
              style={{
                marginTop: 12,
                padding: '10px 14px',
                borderRadius: 12,
                background: 'rgba(59, 130, 246, 0.1)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                color: 'var(--color-text-secondary)',
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                textAlign: 'left',
              }}
            >
              <Info size={15} style={{ color: '#3b82f6', flexShrink: 0 }} />
              <span>{infoNotice}</span>
            </div>
          )}

          {isError && bluetooth.errorMessage && (
            <div className="alert error" style={{ marginTop: 12, textAlign: 'left', fontSize: 12 }}>
              <AlertCircle size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{bluetooth.errorMessage}</span>
            </div>
          )}
        </div>

        {isConnected ? (
          <button
            type="button"
            className="btn btn-secondary btn-lg"
            onClick={handleDisconnect}
            style={{ width: '100%', maxWidth: 280, minHeight: 48, borderRadius: 'var(--radius-full)' }}
          >
            <Unlink size={18} aria-hidden="true" /> Disconnect
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={handleScan}
            disabled={scanning || isConnecting || !isWebBTSupported}
            aria-label={scanning ? 'Scanning for devices' : isError ? 'Retry Bluetooth scan' : 'Scan for Bluetooth devices'}
            style={{
              width: '100%',
              maxWidth: 280,
              minHeight: 48,
              borderRadius: 'var(--radius-full)',
              background: '#3B82F6',
              borderColor: '#3B82F6',
            }}
          >
            <RefreshCw
              size={18}
              aria-hidden="true"
              style={scanning ? { animation: 'spin 1s linear infinite' } : {}}
            />
            {scanning ? 'Scanning…' : isConnecting ? 'Connecting…' : isError ? 'Retry Scan' : 'Scan for Devices'}
          </button>
        )}

        {bluetooth.lastConnectedAt && !isConnected && (
          <p className="tabular-numbers" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-disabled)', margin: 0 }}>
            Last connected: {new Date(bluetooth.lastConnectedAt).toLocaleString()}
          </p>
        )}
      </motion.div>

      {isConnected && (
        <SlideUp>
          <div
            className="bt-connected-info glass-card"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '14px 16px',
              borderRadius: 14,
            }}
          >
            <CheckCircle size={22} style={{ color: 'var(--color-accent)', flexShrink: 0 }} aria-hidden="true" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{bluetooth.deviceName}</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-tertiary)' }}>
                BLE Connected · ESP32 Hardware
              </div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleDisconnect} style={{ minHeight: 40 }}>
              Disconnect
            </button>
          </div>
        </SlideUp>
      )}

      {foundDevices.length > 0 && !isConnected && (
        <div className="card">
          <h4 style={{ marginBottom: 12, fontSize: 'var(--text-base)' }}>Discovered Devices</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {foundDevices.map((device, idx) => (
              <SlideUp key={device.address} delay={idx * 0.05}>
                <div
                  className="found-device-card glass-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 14,
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '50%',
                      background: 'rgba(59,130,246,0.12)',
                      color: 'var(--color-accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Bluetooth size={18} aria-hidden="true" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{device.name}</div>
                    <div className="tabular-numbers" style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>
                      {device.address}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => connect(device.address, device.name)}
                    disabled={isConnecting}
                    aria-label={`Connect to ${device.name}`}
                    style={{ fontSize: 12, padding: '8px 14px', minHeight: 40 }}
                  >
                    {isConnecting ? 'Connecting…' : 'Connect'}
                  </button>
                </div>
              </SlideUp>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h4 style={{ margin: 0, fontSize: 'var(--text-base)' }}>ESP32 BLE Configuration</h4>
          <Link
            to="/settings"
            style={{ fontSize: 12, color: 'var(--color-accent)', textDecoration: 'none', fontWeight: 600 }}
          >
            Edit in Settings →
          </Link>
        </div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div>
            <span style={{ color: 'var(--color-text-tertiary)' }}>Service UUID: </span>
            <code className="tabular-numbers" style={{ background: 'var(--color-bg-alt)', padding: '2px 6px', borderRadius: 4, wordBreak: 'break-all' }}>
              {bleConfig.serviceUUID}
            </code>
          </div>
          <div>
            <span style={{ color: 'var(--color-text-tertiary)' }}>TX Char UUID: </span>
            <code className="tabular-numbers" style={{ background: 'var(--color-bg-alt)', padding: '2px 6px', borderRadius: 4, wordBreak: 'break-all' }}>
              {bleConfig.txCharUUID}
            </code>
          </div>
        </div>
      </div>

      <div className="card">
        <h4 style={{ marginBottom: 10, fontSize: 'var(--text-base)' }}>Bluetooth Architecture</h4>
        <div className="alert info" style={{ marginBottom: 12, fontSize: 12 }}>
          <Info size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
          <div>
            {isWebBTSupported ? (
              <>
                <strong>Web Bluetooth Active</strong> — Communicating directly with nearby ESP32 over standard GATT BLE services.
              </>
            ) : (
              <>
                <strong>Demo Mode Active</strong> — MockBluetoothAdapter active for non-BLE browsers.
              </>
            )}
          </div>
        </div>
        <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div><strong>Target hardware:</strong> ESP32-WROOM-32</div>
          <div>
            <strong>Command syntax:</strong>{' '}
            <code className="tabular-numbers" style={{ background: 'var(--color-bg-alt)', padding: '1px 5px', borderRadius: 4 }}>
              L1_ON\n
            </code>
          </div>
        </div>
      </div>
    </div>
  );
}
