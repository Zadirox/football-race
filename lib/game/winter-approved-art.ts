import type { TacticalItem } from './tactical-inventory';

export type WinterDivisionArt = 'amateur' | 'professional' | 'master' | 'elite' | 'legend';
export type WinterRewardArtDivision = Exclude<WinterDivisionArt, 'amateur'>;

/** Exact owner-approved Variant A. Opening ordinary card packs does not consume these paths. */
export const winterDivisionArt = (division: WinterDivisionArt) => `/assets/divisions/${division}.png`;
export const winterPromotionPackArt = (division: WinterRewardArtDivision) => `/assets/packs/${division}-pack.png`;
export const winterBriefcaseArt = (division: WinterRewardArtDivision) => `/assets/cases/${division}-case.png`;

const tacticalArtNames: Readonly<Record<TacticalItem, string>> = {
  shield: 'winter-shield-football-champion',
  'second-chance': 'golden-second-chance-dice',
  cleanse: 'winter-cleansing-potion-broken-chain',
  trip: 'devilish-cleat-trap',
};
export const winterTacticalArt = (item: TacticalItem) => `/assets/items/${tacticalArtNames[item]}.png`;
