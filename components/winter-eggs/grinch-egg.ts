/**
 * Accepted Grinch easter-egg definition copied from the Master build
 * (source/public/art/map/easter-eggs/config.json, id "grinch").
 * Coordinates are normalized map coordinates: u across, v down.
 */
export type GrinchEggCue = {
  file: string;
  at: number;
  gain: number;
  pan: number;
};

export const GRINCH_EGG = {
  id: 'grinch',
  name: 'Гринч',
  tagline: 'Гринч похитил праздник с карты',
  u: 0.1403607666290868,
  v: 0.39120631341600903,
  x: 0.1403607666290868 * 100,
  y: 0.39120631341600903 * 100,
  size: 0.44,
  hit: 0.29,
  volume: 0.9,
  duration: 4.6,
  cooldown: 5,
  cues: [
    { file: 'sounds/grinch/peek.mp3', at: 0.12, gain: 0.66, pan: -0.24 },
    { file: 'sounds/grinch/sting.mp3', at: 0.76, gain: 0.44668, pan: 0 },
    { file: 'sounds/grinch/laugh.mp3', at: 1.14, gain: 0.52625, pan: 0.27 },
    { file: 'sounds/grinch/duck-away.mp3', at: 2.93, gain: 0.62, pan: -0.13 },
  ] satisfies GrinchEggCue[],
  soundRoot: '/art/map/easter-eggs/',
} as const;

export const TRIAL_GAME = {
  title: 'Украденное Рождество',
  kicker: 'ЗАКРЫТОЕ ДОСЬЕ · УКРАДЕННОЕ РОЖДЕСТВО',
  studyMs: 18_000,
  answerMs: 15_000,
} as const;

export const GRINCH_TRIAL_ART = '/trials/assets/game';
