// ============================================================
// LAZY SVG/CSS FLOORPLAN & HIGH-CONTRAST OVERVIEW
// Architectural blueprint + pin/reorder card customization & reset
// Loaded via React.lazy so Three.js never inflates dashboard bundle
// ============================================================
import { useState } from 'react';
import { Contrast, RotateCcw, MapPin } from 'lucide-react';
import type { Device, Room } from '../../models/types';
import { useAppStore } from '../../store/appStore';

interface Props {
  rooms: Room[];
  devices: Device[];
  selectedRoom: string;
  onSelectRoom: (roomId: string) => void;
  isDemo: boolean;
}

export default function FloorplanView({
  rooms,
  devices,
  selectedRoom,
  onSelectRoom,
  isDemo,
}: Props) {
  const highContrast = useAppStore((s) => Boolean(s.preferences.highContrastFloorplan));
  const pinnedIds = useAppStore((s) => s.preferences.pinnedDeviceIds ?? []);
  const setPreference = useAppStore((s) => s.setPreference);
  const resetCardPreferences = useAppStore((s) => s.resetCardPreferences);
  const [focusedRoomName, setFocusedRoomName] = useState<string | null>(null);

  return (
    <section
      className="glass-card"
      aria-label="Interactive Home Floorplan"
      style={{
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        border: highContrast ? '2px solid #FFFFFF' : undefined,
        background: highContrast ? '#050608' : undefined,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <MapPin size={16} style={{ color: 'var(--color-accent)' }} aria-hidden="true" />
          <div>
            <h3 style={{ fontSize: 15, margin: 0, color: 'var(--color-text-primary)' }}>
              Spatial Floorplan ({isDemo ? 'Simulated Layout' : 'Configured Rooms'})
            </h3>
            <p style={{ fontSize: 11, margin: 0, color: 'var(--color-text-secondary)' }}>
              {focusedRoomName ? `Inspecting: ${focusedRoomName}` : 'Tap any room zone to filter devices'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-pressed={highContrast}
            onClick={() => setPreference('highContrastFloorplan', !highContrast)}
            style={{ minHeight: 44 }}
          >
            <Contrast size={14} aria-hidden="true" />
            <span>{highContrast ? 'Standard Contrast' : 'High Contrast'}</span>
          </button>
          {pinnedIds.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={resetCardPreferences}
              style={{ minHeight: 44 }}
            >
              <RotateCcw size={14} aria-hidden="true" /> Reset Pinned ({pinnedIds.length})
            </button>
          )}
        </div>
      </div>

      {/* Isometric CSS/SVG Grid Blueprint */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 10,
          padding: 12,
          borderRadius: 14,
          background: highContrast
            ? '#000000'
            : 'linear-gradient(135deg, rgba(59,130,246,0.06) 0%, rgba(16,19,27,0.8) 100%)',
          border: highContrast ? '1.5px solid #93C5FD' : '1px dashed var(--color-border-strong)',
        }}
      >
        {rooms.map((room) => {
          const roomDevices = devices.filter((d) => d.roomId === room.id);
          const onDevices = roomDevices.filter((d) => d.confirmedState === 'on');
          const isSelected = selectedRoom === room.id;

          return (
            <button
              key={room.id}
              type="button"
              onClick={() => {
                onSelectRoom(isSelected ? 'all' : room.id);
                setFocusedRoomName(room.name);
              }}
              aria-pressed={isSelected}
              style={{
                minHeight: 88,
                padding: 12,
                borderRadius: 12,
                border: isSelected
                  ? '2px solid var(--color-accent)'
                  : highContrast
                    ? '1.5px solid #FFFFFF'
                    : '1px solid var(--color-border)',
                background: isSelected
                  ? 'rgba(59, 130, 246, 0.20)'
                  : highContrast
                    ? '#11141C'
                    : 'rgba(255, 255, 255, 0.03)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 6,
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  {room.name}
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: onDevices.length > 0 ? '#3B82F6' : '#475569',
                  }}
                />
              </div>
              <div
                className="tabular-nums"
                style={{
                  fontSize: 11,
                  fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
                  color: highContrast ? '#E2E8F0' : 'var(--color-text-secondary)',
                }}
              >
                {onDevices.length}/{roomDevices.length} active
              </div>
              {room.simulatedPresence && isDemo && (
                <span style={{ fontSize: 10, color: 'var(--color-text-tertiary)' }}>
                  Presence: {room.simulatedPresence}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
