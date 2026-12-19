export const SNOWMAN_EGG = {
  id: 'snowman',
  u: 0.9188275084554679,
  v: 0.6798196166854565,
  x: 0.9188275084554679 * 100,
  y: 0.6798196166854565 * 100,
  size: 0.42,
  hit: 0.3,
  label: 'Снеговик',
  title: 'Снежная дуэль',
  aria: 'Осмотреть снеговика',
} as const;

export const SNOWMAN_CUES = [
  { file: '/art/map/easter-eggs/sounds/snowman/windup.mp3', at: 0.14, gain: 0.43102, pan: 0.27 },
  { file: '/art/map/easter-eggs/sounds/snowman/flight.mp3', at: 0.64, gain: 0.47613, pan: 0.18 },
  { file: '/art/map/easter-eggs/sounds/snowman/impact.mp3', at: 1.02, gain: 0.43287, pan: 0 },
  { file: '/art/map/easter-eggs/sounds/snowman/settle.mp3', at: 1.15, gain: 0.45, pan: 0 },
  { file: '/art/map/easter-eggs/sounds/snowman/react.mp3', at: 1.48, gain: 0.46, pan: 0.17 },
] as const;

export const SNOWMAN_TRIAL_ART = '/trials/assets/game';
