export const WINTER_TRIAL_IDS = [
  'grinch',
  'snowman',
  'gift',
  'fan',
  'passenger',
  'magic',
  'chimneySanta',
  'manholeUltra',
] as const;
export type WinterTrialId = (typeof WINTER_TRIAL_IDS)[number];

export const WINTER_TRIAL_VERSION = 'eight-trials/2.2.0';
export const WINTER_TRIAL_COUNTDOWN_MS = 3_000;
export const SNOWMAN_THROW_COOLDOWN_MS = 155;
export const WINTER_TRIAL_COOLDOWN_MS = 4 * 60 * 60 * 1_000;
export const SECRET_HUNTER_METRIC = 'winter_trials_won';
export const SECRET_HUNTER_ID = 'secret_hunter';
