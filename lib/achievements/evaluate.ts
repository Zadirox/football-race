import type { AchievementTier } from './types';

const TIER_ORDER: AchievementTier[] = ['bronze', 'silver', 'gold', 'diamond'];
const TIER_RANK: Record<AchievementTier, number> = {
  bronze: 0,
  silver: 1,
  gold: 2,
  diamond: 3,
};

export function tierRank(tier: AchievementTier): number {
  return TIER_RANK[tier];
}

export function shouldReplaceTier(current: AchievementTier | null, next: AchievementTier): boolean {
  if (current === null) return true;
  return tierRank(next) > tierRank(current);
}

export function highestTierForProgress(thresholds: number[], progress: number): AchievementTier | null {
  let highest: AchievementTier | null = null;
  for (let i = 0; i < thresholds.length && i < TIER_ORDER.length; i += 1) {
    const threshold = thresholds[i];
    const tier = TIER_ORDER[i];
    if (threshold !== undefined && tier !== undefined && progress >= threshold) {
      highest = tier;
    }
  }
  return highest;
}
