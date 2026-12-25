// ============================================================
// SPATIAL MODE DOCK — Shared-Element Scoped layoutId Pill Morphing
// Visual mode only: changes palette/atmosphere without mutating devices.
// ============================================================
import React, { useRef } from 'react';
import { LayoutGroup, motion } from 'framer-motion';
import { Sun, Target, Film, Leaf, Flame } from 'lucide-react';
import { SpatialModeId, SPATIAL_MODES } from '../../styles/modes';

const MODE_ITEMS: { id: SpatialModeId; icon: React.ElementType }[] = [
  { id: 'morning', icon: Sun },
  { id: 'focus', icon: Target },
  { id: 'cinema', icon: Film },
  { id: 'eco', icon: Leaf },
  { id: 'party', icon: Flame },
];

interface Props {
  activeMode: SpatialModeId;
  onSelectMode: (mode: SpatialModeId) => void;
}

export function SpatialModeDock({ activeMode, onSelectMode }: Props) {
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % MODE_ITEMS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + MODE_ITEMS.length) % MODE_ITEMS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = MODE_ITEMS.length - 1;
    if (nextIdx === null) return;

    e.preventDefault();
    const targetMode = MODE_ITEMS[nextIdx].id;
    onSelectMode(targetMode);
    const btn = buttonRefs.current[targetMode];
    btn?.focus();
    btn?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  };

  return (
    <div
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        position: 'relative',
        zIndex: 20,
      }}
    >
      <LayoutGroup id="spatial-mode-dock">
        <div
          role="radiogroup"
          aria-label="Visual Atmosphere Modes (UI theme only)"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '5px',
            borderRadius: '9999px',
            background: 'var(--surface-elevated, rgba(18, 20, 26, 0.85))',
            backdropFilter: 'blur(20px) saturate(160%)',
            WebkitBackdropFilter: 'blur(20px) saturate(160%)',
            border: '1px solid var(--specular-border, rgba(255, 255, 255, 0.12))',
            boxShadow: '0 10px 28px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
            maxWidth: '100%',
            overflowX: 'auto',
            scrollbarWidth: 'none',
          }}
        >
          {MODE_ITEMS.map((item, idx) => {
            const config = SPATIAL_MODES[item.id];
            const Icon = item.icon;
            const isActive = activeMode === item.id;

            return (
              <button
                key={item.id}
                ref={(el) => {
                  buttonRefs.current[item.id] = el;
                }}
                type="button"
                role="radio"
                aria-checked={isActive}
                tabIndex={isActive ? 0 : -1}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                onClick={(e) => {
                  onSelectMode(item.id);
                  e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
                }}
                style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  minHeight: 44,
                  padding: '8px 14px',
                  borderRadius: '9999px',
                  border: 'none',
                  background: 'transparent',
                  color: isActive ? '#08090B' : 'var(--color-text-secondary, rgba(248, 250, 252, 0.72))',
                  fontSize: '13px',
                  fontWeight: isActive ? 700 : 500,
                  fontFamily: 'var(--font-spatial-heading, "Plus Jakarta Sans", sans-serif)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  WebkitTapHighlightColor: 'transparent',
                  flexShrink: 0,
                }}
              >
                {isActive && (
                  <motion.div
                    layoutId="active-spatial-mode-pill"
                    transition={config.spring}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: '9999px',
                      background: `linear-gradient(135deg, ${config.primaryColor} 0%, ${config.secondaryColor} 100%)`,
                      boxShadow: `0 0 18px ${config.accentGlow}, inset 0 1px 1px rgba(255, 255, 255, 0.45)`,
                      zIndex: 0,
                    }}
                  />
                )}
                <Icon
                  size={15}
                  aria-hidden="true"
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    color: isActive ? '#08090B' : config.primaryColor,
                  }}
                />
                <span style={{ position: 'relative', zIndex: 1 }}>
                  {config.name}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Active Mode Subtitle */}
      <motion.div
        key={activeMode}
        initial={{ opacity: 0, y: 3 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPATIAL_MODES[activeMode].spring}
        style={{
          fontSize: '11px',
          fontFamily: 'var(--font-mono-numbers, "JetBrains Mono", monospace)',
          color: 'var(--color-text-secondary)',
          letterSpacing: '0.04em',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          textAlign: 'center',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: SPATIAL_MODES[activeMode].primaryColor,
          }}
        />
        <span>{SPATIAL_MODES[activeMode].ambientVibe}</span>
      </motion.div>
    </div>
  );
}
