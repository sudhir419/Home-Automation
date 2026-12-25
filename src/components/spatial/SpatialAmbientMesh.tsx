// ============================================================
// SPATIAL AMBIENT MESH ENGINE (GPU COMPOSITED AT 60FPS)
// Animates strictly transform & opacity on static pre-rendered gradient
// layers. Single-owner interruptible transitions; honors reduced motion
// and pauses automatically when the document tab is hidden.
// ============================================================
import { memo, useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { SpatialModeId, SPATIAL_MODES } from '../../styles/modes';
import { useAppStore } from '../../store/appStore';

interface Props {
  activeMode: SpatialModeId;
}

export const SpatialAmbientMesh = memo(function SpatialAmbientMesh({ activeMode }: Props) {
  const currentMode = SPATIAL_MODES[activeMode] || SPATIAL_MODES.morning;
  const osReducedMotion = useReducedMotion();
  const motionPreference = useAppStore(
    (s) => s.preferences.motionPreference ?? (s.preferences.reducedMotion ? 'reduced' : 'system')
  );
  const [isTabHidden, setIsTabHidden] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const shouldReduceMotion =
    motionPreference === 'reduced' ||
    (motionPreference === 'system' && Boolean(osReducedMotion));
  const pauseDrift = shouldReduceMotion || isTabHidden;

  return (
    <div
      aria-hidden="true"
      data-testid="spatial-ambient-mesh"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 0,
        overflow: 'hidden',
        background: 'transparent',
      }}
    >
      {/* Pre-rendered gradient layers crossfaded smoothly via opacity + transform */}
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={activeMode}
          initial={{ opacity: 0 }}
          animate={{ opacity: activeMode === 'eco' ? 0.36 : 0.56 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.12 : 0.45, ease: [0.2, 0, 0, 1] }}
          style={{
            position: 'absolute',
            inset: -48,
            transform: 'translate3d(0, 0, 0)',
          }}
        >
          {currentMode.meshOrbs.map((orb, index) => (
            <motion.div
              key={`${activeMode}-orb-${index}`}
              animate={
                pauseDrift
                  ? {
                      transform: `translate3d(${orb.x}, ${orb.y}, 0) scale(${orb.scale})`,
                      opacity: orb.opacity,
                    }
                  : {
                      opacity: orb.opacity,
                      transform: [
                        `translate3d(${orb.x}, ${orb.y}, 0) scale(${orb.scale})`,
                        `translate3d(calc(${orb.x} + 3%), calc(${orb.y} - 2%), 0) scale(${orb.scale * 1.05})`,
                        `translate3d(${orb.x}, ${orb.y}, 0) scale(${orb.scale})`,
                      ],
                    }
              }
              transition={
                pauseDrift
                  ? { duration: 0.2 }
                  : {
                      duration: 12 + index * 3,
                      repeat: Infinity,
                      repeatType: 'mirror',
                      ease: 'easeInOut',
                    }
              }
              style={{
                position: 'absolute',
                width: orb.size,
                height: orb.size,
                borderRadius: '50%',
                background: `radial-gradient(circle, ${orb.color} 0%, ${orb.color}22 38%, ${orb.color}00 72%)`,
                transformOrigin: 'center center',
              }}
            />
          ))}

          {/* Directional Accent Layers per Mode (strictly opacity & transform) */}
          {activeMode === 'morning' && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'radial-gradient(120% 55% at 50% 108%, rgba(245, 158, 11, 0.22) 0%, rgba(253, 186, 116, 0.08) 45%, transparent 75%)',
              }}
            />
          )}

          {activeMode === 'focus' && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'radial-gradient(70% 50% at 95% 8%, rgba(56, 189, 248, 0.16) 0%, rgba(6, 182, 212, 0.04) 52%, transparent 80%)',
              }}
            />
          )}

          {activeMode === 'cinema' && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'radial-gradient(circle at 50% 50%, rgba(8, 9, 11, 0) 40%, rgba(99, 102, 241, 0.14) 88%, rgba(139, 92, 246, 0.18) 100%)',
              }}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
});
