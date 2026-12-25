// ============================================================
// SPATIAL HOME MODES — Visual Registry & Tuned Spring Physics
// Visual modes control atmosphere ONLY — never trigger device writes.
// ============================================================

export type SpatialModeId = 'morning' | 'focus' | 'cinema' | 'eco' | 'party';

export interface ModeSpringConfig {
  type: 'spring';
  stiffness: number;
  damping: number;
  mass: number;
}

export interface SpatialModeConfig {
  id: SpatialModeId;
  name: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentGlow: string;
  badgeBg: string;
  canvasBg: string;
  spring: ModeSpringConfig;
  meshOrbs: {
    x: string;
    y: string;
    size: string;
    color: string;
    opacity: number;
    scale: number;
  }[];
  temperature: number;
  hvacState: 'Cooling' | 'Heating' | 'Eco' | 'Balanced' | 'Turbo';
  targetDeviceStates: Record<string, 'on' | 'off' | 'dim'>;
  description: string;
  ambientVibe: string;
}

export const SPATIAL_MODES: Record<SpatialModeId, SpatialModeConfig> = {
  morning: {
    id: 'morning',
    name: 'Morning',
    tagline: 'Wake',
    primaryColor: '#F59E0B',
    secondaryColor: '#FDBA74',
    accentGlow: 'rgba(245, 158, 11, 0.34)',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
    canvasBg: '#09080A',
    spring: { type: 'spring', stiffness: 190, damping: 24, mass: 1.0 },
    meshOrbs: [
      { x: '15%', y: '72%', size: '680px', color: '#F59E0B', opacity: 0.24, scale: 1.1 },
      { x: '62%', y: '78%', size: '540px', color: '#FDBA74', opacity: 0.18, scale: 1.0 },
      { x: '-10%', y: '48%', size: '420px', color: '#FB923C', opacity: 0.12, scale: 0.9 },
    ],
    temperature: 22.5,
    hvacState: 'Heating',
    targetDeviceStates: {
      'light-1': 'on',
      'light-2': 'on',
      'fan-living': 'off',
      'ac-bedroom': 'off',
    },
    description: 'Warm gold and soft peach rising gently from the lower edge.',
    ambientVibe: 'Wake · Warm Gold Horizon',
  },
  focus: {
    id: 'focus',
    name: 'Focus',
    tagline: 'Work',
    primaryColor: '#38BDF8',
    secondaryColor: '#06B6D4',
    accentGlow: 'rgba(56, 189, 248, 0.34)',
    badgeBg: 'rgba(6, 182, 212, 0.16)',
    canvasBg: '#08090B',
    spring: { type: 'spring', stiffness: 320, damping: 34, mass: 0.85 },
    meshOrbs: [
      { x: '68%', y: '-12%', size: '580px', color: '#38BDF8', opacity: 0.20, scale: 1.05 },
      { x: '82%', y: '35%', size: '460px', color: '#06B6D4', opacity: 0.14, scale: 0.95 },
      { x: '-15%', y: '65%', size: '380px', color: '#0284C7', opacity: 0.10, scale: 0.85 },
    ],
    temperature: 20.0,
    hvacState: 'Cooling',
    targetDeviceStates: {
      'light-1': 'on',
      'light-2': 'dim',
      'tv-living': 'off',
      'fan-living': 'on',
    },
    description: 'Restrained ice cyan directional edge highlight with crisp settle.',
    ambientVibe: 'Work · Restrained Ice Cyan',
  },
  cinema: {
    id: 'cinema',
    name: 'Cinema',
    tagline: 'Night',
    primaryColor: '#8B5CF6',
    secondaryColor: '#6366F1',
    accentGlow: 'rgba(139, 92, 246, 0.34)',
    badgeBg: 'rgba(139, 92, 246, 0.16)',
    canvasBg: '#06070B',
    spring: { type: 'spring', stiffness: 145, damping: 24, mass: 1.1 },
    meshOrbs: [
      { x: '84%', y: '18%', size: '520px', color: '#8B5CF6', opacity: 0.18, scale: 1.0 },
      { x: '-18%', y: '56%', size: '500px', color: '#4F46E5', opacity: 0.16, scale: 0.95 },
      { x: '45%', y: '86%', size: '440px', color: '#6D28D9', opacity: 0.12, scale: 0.88 },
    ],
    temperature: 21.0,
    hvacState: 'Balanced',
    targetDeviceStates: {
      'light-1': 'off',
      'light-2': 'off',
      'tv-living': 'on',
      'fan-bedroom': 'on',
    },
    description: 'Near-black indigo with subdued violet perimeter halo; legible contrast preserved.',
    ambientVibe: 'Night · Subdued Indigo Perimeter',
  },
  eco: {
    id: 'eco',
    name: 'Eco',
    tagline: 'Away',
    primaryColor: '#34D399',
    secondaryColor: '#2D8A6E',
    accentGlow: 'rgba(52, 211, 153, 0.24)',
    badgeBg: 'rgba(45, 138, 110, 0.16)',
    canvasBg: '#08090B',
    spring: { type: 'spring', stiffness: 225, damping: 30, mass: 1.05 },
    meshOrbs: [
      { x: '52%', y: '25%', size: '520px', color: '#2D8A6E', opacity: 0.13, scale: 0.95 },
      { x: '-8%', y: '75%', size: '440px', color: '#34D399', opacity: 0.10, scale: 0.85 },
      { x: '78%', y: '-8%', size: '400px', color: '#059669', opacity: 0.08, scale: 0.8 },
    ],
    temperature: 24.5,
    hvacState: 'Eco',
    targetDeviceStates: {
      'light-1': 'off',
      'light-2': 'off',
      'tv-living': 'off',
      'fan-living': 'off',
      'ac-bedroom': 'off',
    },
    description: 'Desaturated jade ambiance with receding perimeter intensity.',
    ambientVibe: 'Away · Desaturated Jade Recede',
  },
  party: {
    id: 'party',
    name: 'Party',
    tagline: 'Lounge',
    primaryColor: '#EC4899',
    secondaryColor: '#22D3EE',
    accentGlow: 'rgba(236, 72, 153, 0.34)',
    badgeBg: 'rgba(236, 72, 153, 0.18)',
    canvasBg: '#08090B',
    spring: { type: 'spring', stiffness: 300, damping: 27, mass: 0.9 },
    meshOrbs: [
      { x: '14%', y: '16%', size: '560px', color: '#EC4899', opacity: 0.22, scale: 1.08 },
      { x: '74%', y: '34%', size: '540px', color: '#22D3EE', opacity: 0.18, scale: 1.02 },
      { x: '26%', y: '76%', size: '480px', color: '#8B5CF6', opacity: 0.16, scale: 0.95 },
    ],
    temperature: 19.5,
    hvacState: 'Turbo',
    targetDeviceStates: {
      'light-1': 'on',
      'light-2': 'on',
      'tv-living': 'on',
      'fan-living': 'on',
    },
    description: 'Controlled magenta and cyan lounge bleed without strobing.',
    ambientVibe: 'Lounge · Controlled Magenta & Cyan',
  },
};

export const SPRING_TRANSITIONS = {
  crisp: SPATIAL_MODES.focus.spring,
  smooth: SPATIAL_MODES.eco.spring,
  morphPill: SPATIAL_MODES.morning.spring,
} as const;
