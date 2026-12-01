// ============================================================
// MATRIX BACKGROUND CONFIGURATION
// Tunable visual, geometric, physics & performance parameters
// ============================================================

export interface MatrixBackgroundConfig {
  /** Minor square cell spacing in CSS px */
  minorGridSpacing: number;
  /** Draw a brighter major grid line every N minor cells */
  majorGridEvery: number;
  /** Line widths in CSS px */
  minorLineWidth: number;
  majorLineWidth: number;
  /** Minimum & maximum intersection dot radius in CSS px */
  dotRadiusMin: number;
  dotRadiusMax: number;
  /** Baseline alpha range for resting intersection dots */
  dotAlphaMin: number;
  dotAlphaMax: number;
  /** Repulsion hollow ring radius on desktop (>640px) and compact mobile */
  ringRadiusDesktop: number;
  ringRadiusMobile: number;
  /** How strongly interior dots are pushed to the ring edge */
  repulsionStrength: number;
  /** Soft outer feather margin beyond ringRadius */
  repulsionFeather: number;
  /** Maximum distance (CSS px) between two nodes to draw a connecting link */
  linkDistance: number;
  /** Maximum alpha for ring links (keeps contrast subtle behind cards) */
  linkMaxAlpha: number;
  /** Exponential follow speed for eased pointer tracking */
  pointerFollowSpeed: number;
  /** Spring rate returning displaced nodes toward their grid home */
  nodeSpringSpeed: number;
  /** Maximum DPR cap to avoid unnecessary GPU fill cost on 3x phones */
  maxDevicePixelRatio: number;
  /** ResizeObserver debounce delay (ms) */
  resizeDebounceMs: number;
  /** Hard cap on simulated intersection nodes for ultra-large displays */
  maxNodes: number;
}

export const MATRIX_CONFIG: MatrixBackgroundConfig = {
  minorGridSpacing: 40,
  majorGridEvery: 4,
  minorLineWidth: 1,
  majorLineWidth: 1,
  dotRadiusMin: 0.9,
  dotRadiusMax: 2.15,
  dotAlphaMin: 0.34,
  dotAlphaMax: 0.9,
  ringRadiusDesktop: 152,
  ringRadiusMobile: 112,
  repulsionStrength: 1.0,
  repulsionFeather: 68,
  linkDistance: 88,
  linkMaxAlpha: 0.36,
  pointerFollowSpeed: 13.5,
  nodeSpringSpeed: 14.0,
  maxDevicePixelRatio: 2,
  resizeDebounceMs: 90,
  maxNodes: 2400,
};
