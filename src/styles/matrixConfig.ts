// ============================================================
// MATRIX BACKGROUND CONFIGURATION
// Tunable visual, geometric, physics & performance parameters
// Matched to reference hollow-ring cursor triangulation mesh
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
  /** Maximum alpha for ring links (keeps foreground text WCAG AA readable) */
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
  dotRadiusMin: 1.0,
  dotRadiusMax: 2.3,
  dotAlphaMin: 0.36,
  dotAlphaMax: 0.92,
  ringRadiusDesktop: 162,
  ringRadiusMobile: 114,
  repulsionStrength: 1.05,
  repulsionFeather: 72,
  linkDistance: 102,
  linkMaxAlpha: 0.46,
  pointerFollowSpeed: 10.5,
  nodeSpringSpeed: 11.5,
  maxDevicePixelRatio: 2,
  resizeDebounceMs: 40,
  maxNodes: 2400,
};
