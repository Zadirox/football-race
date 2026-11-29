import type { AchievementKind, AchievementReward, AchievementTier } from './types';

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

const LIFETIME_SEASON_GRANT_KEY = '00000000-0000-0000-0000-000000000000';

export function achievementGrantKey(input: {
  profileId: string;
  achievementId: string;
  tier: AchievementTier;
  seasonId?: string | null;
}): string {
  return `${input.profileId}:${input.achievementId}:${input.tier}:${input.seasonId ?? LIFETIME_SEASON_GRANT_KEY}`;
}

export function rewardForTier(input: {
  kind: AchievementKind;
  tier: AchievementTier;
  catalogReward?: AchievementReward;
}): AchievementReward {
  if (input.kind === 'progressive' && (input.tier === 'bronze' || input.tier === 'silver')) {
    return { kind: 'badge' };
  }
  return input.catalogReward ?? { kind: 'badge' };
}

const EVENT_METRIC_MAP: Record<string, string> = {
  prediction_submitted: 'predictions_made',
  pack_opened: 'packs_opened',
  board_move: 'board_moves',
  lineup_saved: 'lineups_saved',
  lineup_bonus_received: 'lineup_bonuses_received',
  matchday_participated: 'matchdays_participated',
  correct_answer: 'correct_answers',
  exact_score_hit: 'exact_score_hits',
  season_finished: 'season_finished',
  active_matchday: 'active_matchdays',
  cards_collected: 'cards_collected',
  epic_legend_cards_obtained: 'epic_legend_cards_obtained',
};

export function metricForEvent(event: string): string | undefined {
  return EVENT_METRIC_MAP[event];
}
