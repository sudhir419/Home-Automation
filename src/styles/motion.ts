// ============================================================
// SHARED MOTION SYSTEM — SINGLE SOURCE OF TRUTH (PHASE 2)
// GPU-composited animations strictly (transform & opacity)
// Durations, Easings & Spring Presets calibrated for 60fps
// ============================================================

export const MOTION_DURATIONS = {
  instant: 0.1, // 100ms
  fast: 0.18,   // 180ms
  base: 0.28,   // 280ms
  slow: 0.45,   // 450ms
} as const;

export const MOTION_EASINGS = {
  standard: [0.0, 0.0, 0.2, 1.0] as const,   // ease-out
  emphasised: [0.2, 0.0, 0.0, 1.0] as const, // emphasised decelerate
} as const;

export const MOTION_SPRINGS = {
  snappy: {
    type: 'spring' as const,
    stiffness: 440,
    damping: 32,
    mass: 0.75,
  },
  gentle: {
    type: 'spring' as const,
    stiffness: 260,
    damping: 26,
    mass: 0.95,
  },
  pill: {
    type: 'spring' as const,
    stiffness: 500,
    damping: 38,
  },
} as const;

export const PAGE_TRANSITION_VARIANTS = {
  initial: { opacity: 0, y: 10 },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.base,
      ease: MOTION_EASINGS.emphasised,
    },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: {
      duration: MOTION_DURATIONS.fast,
      ease: MOTION_EASINGS.standard,
    },
  },
};

export const STAGGER_CONTAINER_VARIANTS = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.04,
    },
  },
};

export const STAGGER_ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.base,
      ease: MOTION_EASINGS.emphasised,
    },
  },
};
