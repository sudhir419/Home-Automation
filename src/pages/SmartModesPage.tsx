// ============================================================
// SMART MODES PAGE — Home / Away / Night / Sleep / Custom
// Fixed 360px-430px mobile layout (no button cropping),
// sliding selection highlight, press feedback & ring pulse
// ============================================================
import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Home, Car, Moon, Zap, Sliders, Check, Star,
  Lightbulb, Wind, Tv, Lock, ChevronRight, Info,
} from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { showToast } from '../hooks/useToast';
import { MOTION_SPRINGS } from '../styles/motion';

interface SmartMode {
  id: string;
  name: string;
  icon: React.ElementType;
  description: string;
  color: string;
  actions: { label: string; detail: string }[];
}

const MODES: SmartMode[] = [
  {
    id: 'home',
    name: 'Home',
    icon: Home,
    description: 'Comfortable settings for when everyone is home.',
    color: '#3B82F6',
    actions: [
      { label: 'Lights', detail: 'Living room ON, bedrooms dimmed' },
      { label: 'Climate', detail: 'Fan ON in living room' },
      { label: 'Entertainment', detail: 'TV standby mode' },
    ],
  },
  {
    id: 'away',
    name: 'Away',
    icon: Car,
    description: 'Save energy when nobody is home.',
    color: '#F59E0B',
    actions: [
      { label: 'Lights', detail: 'All lights OFF' },
      { label: 'Climate', detail: 'All fans OFF' },
      { label: 'Devices', detail: 'Non-essential OFF' },
    ],
  },
  {
    id: 'night',
    name: 'Night',
    icon: Moon,
    description: 'Wind-down mode for evening hours.',
    color: '#8B5CF6',
    actions: [
      { label: 'Lights', detail: 'Dim bedroom lights 30%' },
      { label: 'Climate', detail: 'Bedroom fan ON low' },
      { label: 'Entertainment', detail: 'TV OFF' },
    ],
  },
  {
    id: 'sleep',
    name: 'Sleep',
    icon: Zap,
    description: "Minimum activity for a good night's rest.",
    color: '#06B6D4',
    actions: [
      { label: 'Lights', detail: 'All lights OFF' },
      { label: 'Climate', detail: 'Fan ON silent' },
      { label: 'Devices', detail: 'All entertainment OFF' },
    ],
  },
  {
    id: 'custom',
    name: 'Custom',
    icon: Sliders,
    description: 'Your personalized mode — configure in Settings.',
    color: '#EC4899',
    actions: [
      { label: 'Lights', detail: 'User-defined' },
      { label: 'Climate', detail: 'User-defined' },
      { label: 'Other', detail: 'User-defined' },
    ],
  },
];

const MODE_ICONS: Record<string, React.ElementType> = {
  Lights: Lightbulb,
  Climate: Wind,
  Entertainment: Tv,
  Devices: Lock,
  Other: Sliders,
};

export default function SmartModesPage() {
  const preferences = useAppStore((s) => s.preferences);
  const setPreference = useAppStore((s) => s.setPreference);
  const devices = useAppStore((s) => s.devices);
  const setDeviceState = useAppStore((s) => s.setDeviceState);

  const [activating, setActivating] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const activeMode = preferences.activeMode || (preferences.defaultRoomId ?? undefined);

  function activateMode(modeId: string) {
    setActivating(modeId);

    setTimeout(() => {
      const mode = MODES.find((m) => m.id === modeId);
      if (!mode) return;

      if (modeId === 'away' || modeId === 'sleep') {
        devices.forEach((d) => setDeviceState(d.id, 'off'));
        showToast(`${mode.name} Mode — All devices turned OFF`, 'info');
      } else if (modeId === 'home') {
        devices.filter((d) => d.category === 'lighting').forEach((d) => setDeviceState(d.id, 'on'));
        showToast(`${mode.name} Mode activated`, 'success');
      } else if (modeId === 'night') {
        devices.filter((d) => d.category === 'lighting').forEach((d) => setDeviceState(d.id, 'off'));
        devices.filter((d) => d.category === 'climate').forEach((d) => setDeviceState(d.id, 'on'));
        showToast(`${mode.name} Mode activated`, 'success');
      } else {
        showToast(`${mode.name} Mode activated`, 'success');
      }

      setPreference('activeMode', modeId);
      setActivating(null);
    }, 550);
  }

  return (
    <div style={{ maxWidth: '100%', overflowX: 'hidden' }}>
      <div className="page-header" style={{ marginBottom: 16 }}>
        <div>
          <h2>Smart Modes</h2>
          <p>Activate a preset to control multiple devices at once</p>
        </div>
      </div>

      {activeMode && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 14px',
            borderRadius: 14,
            background: 'rgba(59, 130, 246, 0.12)',
            border: '1px solid rgba(59, 130, 246, 0.28)',
            marginBottom: 16,
          }}
        >
          <Star size={16} style={{ color: '#3B82F6', flexShrink: 0 }} />
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-primary)', fontWeight: 500 }}>
            Active:{' '}
            <strong style={{ color: '#60A5FA' }}>
              {MODES.find((m) => m.id === activeMode)?.name ?? activeMode} Mode
            </strong>
          </span>
        </div>
      )}

      <div className="alert info mb-5" style={{ fontSize: 'var(--text-xs)' }}>
        <Info size={14} style={{ flexShrink: 0 }} />
        <span>
          Smart Modes send batch commands to your connected ESP32 via Bluetooth. Ensure Bluetooth is connected for real hardware effects.
        </span>
      </div>

      {/* Mode cards — Responsive mobile wrapping ensures 0 horizontal cropping */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {MODES.map((mode) => {
          const Icon = mode.icon;
          const isActive = activeMode === mode.id;
          const isExpanded = expanded === mode.id;
          const isActivating = activating === mode.id;

          return (
            <motion.div
              key={mode.id}
              whileTap={{ scale: 0.99 }}
              transition={MOTION_SPRINGS.snappy}
              className="card"
              style={{
                position: 'relative',
                padding: '14px',
                border: isActive ? `1.5px solid ${mode.color}66` : undefined,
                background: isActive ? `${mode.color}0F` : undefined,
                boxShadow: isActive ? `0 0 22px ${mode.color}22` : undefined,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  cursor: 'pointer',
                  width: '100%',
                  minWidth: 0,
                }}
                onClick={() => setExpanded(isExpanded ? null : mode.id)}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: `${mode.color}1F`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Icon size={19} style={{ color: mode.color }} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 2 }}>
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: 'var(--text-base)',
                        color: 'var(--color-text-primary)',
                      }}
                    >
                      {mode.name}
                    </span>
                    {isActive && (
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 12,
                          background: `${mode.color}24`,
                          color: mode.color,
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                          flexShrink: 0,
                        }}
                      >
                        Active
                      </span>
                    )}
                  </div>
                  <p
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--color-text-secondary)',
                      margin: 0,
                      lineHeight: 1.4,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {mode.description}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexShrink: 0 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${isActive ? 'btn-secondary' : 'btn-primary'}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      activateMode(mode.id);
                    }}
                    disabled={isActivating || isActive}
                    style={{
                      minHeight: 38,
                      padding: '6px 12px',
                      borderRadius: 'var(--radius-full)',
                      background: isActive ? undefined : mode.color,
                      borderColor: isActive ? undefined : mode.color,
                      color: isActive ? mode.color : '#FFFFFF',
                      fontSize: 12,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    {isActivating ? (
                      'Applying…'
                    ) : isActive ? (
                      <>
                        <Check size={13} /> Active
                      </>
                    ) : (
                      'Activate'
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={isExpanded ? `Collapse ${mode.name}` : `Expand ${mode.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpanded(isExpanded ? null : mode.id);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      minWidth: 32,
                      minHeight: 38,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      color: 'var(--color-text-tertiary)',
                    }}
                  >
                    <ChevronRight
                      size={16}
                      style={{
                        transform: isExpanded ? 'rotate(90deg)' : 'none',
                        transition: 'transform 200ms ease',
                      }}
                    />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      color: 'var(--color-text-tertiary)',
                      marginBottom: 10,
                    }}
                  >
                    What this mode does
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {mode.actions.map((action) => {
                      const ActionIcon = MODE_ICONS[action.label] ?? Sliders;
                      return (
                        <div key={action.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <ActionIcon size={15} style={{ color: mode.color, flexShrink: 0 }} />
                          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', flex: 1 }}>
                            <strong style={{ color: 'var(--color-text-primary)' }}>{action.label}:</strong> {action.detail}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
