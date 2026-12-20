import { isActiveOnGameDay, roundHalfUp, type ActiveParticipant } from './points';

export type CatchupDistanceRulesVersion = 'b4_catchup_distance_v1';
export const CATCHUP_DISTANCE_RULES_VERSION: CatchupDistanceRulesVersion = 'b4_catchup_distance_v1';
export const DISTANCE_ACTIVE_WINDOW_GAME_DAYS = 14;
export const DISTANCE_COVERAGE_THRESHOLD = 0.8; // 80%
export const DISTANCE_MAX_CUBES_PER_DAY = 3;
export const DISTANCE_BANK_MAX_UNUSED = 6;

export type DistanceRewardTier = 'none' | 'wood_1' | 'silver_1' | 'silver_2' | 'silver_3';

export type DistanceAnchor = {
  top3AveragePosition: number;
  activeCount: number;
  topProfileIds: string[];
};

export type DistanceReward = {
  tier: DistanceRewardTier;
  wood: number;
  silver: number;
  total: number;
};

export type DistanceGapResult = {
  gapRatio: number;
  gapPercent: number;
  band: '<15' | '15-30' | '30-50' | '50-70' | '>=70' | 'no_anchor';
};

export type DistanceAwardInput = {
  gameDate: string;
  playerPosition: number;
  anchor: DistanceAnchor;
  availablePredictions: number;
  answeredPredictions: number;
  unusedCompensationCubesBefore: number;
  hasAnyAvailablePredictions: boolean;
};

export type DistanceAwardResult = {
  gameDate: string;
  qualified: boolean;
  qualificationReason: string | null;
  gap: DistanceGapResult;
  reward: DistanceReward;
  bankUnusedBefore: number;
  bankUnusedAfter: number;
  bankCapApplied: boolean;
};

export function computeTop3DistanceAnchor(active: ActiveParticipant[]): DistanceAnchor {
  if (active.length === 0) return { top3AveragePosition: 0, activeCount: 0, topProfileIds: [] };
  const sorted = [...active].sort((a, b) => {
    if (b.position !== a.position) return b.position - a.position;
    if (b.points !== a.points) return b.points - a.points;
    return a.profileId.localeCompare(b.profileId);
  });
  const top = sorted.slice(0, 3);
  const sum = top.reduce((s, p) => s + p.position, 0);
  return { top3AveragePosition: sum / top.length, activeCount: active.length, topProfileIds: top.map((p) => p.profileId) };
}

export function computeDistanceGapRatio(playerPosition: number, top3AveragePosition: number): number {
  if (!Number.isFinite(playerPosition) || !Number.isFinite(top3AveragePosition)) throw new Error('Invalid positions');
  if (top3AveragePosition <= 0) return 0;
  if (playerPosition >= top3AveragePosition) return 0;
  const ratio = (top3AveragePosition - playerPosition) / top3AveragePosition;
  return Math.max(0, Math.min(1, ratio));
}

export function distanceGapBand(gapRatio: number): DistanceGapResult {
  if (!Number.isFinite(gapRatio) || gapRatio < 0) throw new Error('Invalid gap ratio');
  if (gapRatio < 0.15) return { gapRatio, gapPercent: gapRatio * 100, band: '<15' };
  if (gapRatio < 0.30) return { gapRatio, gapPercent: gapRatio * 100, band: '15-30' };
  if (gapRatio < 0.50) return { gapRatio, gapPercent: gapRatio * 100, band: '30-50' }; // upper bound 50 exclusive
  if (gapRatio < 0.70) return { gapRatio, gapPercent: gapRatio * 100, band: '50-70' };
  return { gapRatio: Math.min(1, gapRatio), gapPercent: Math.min(100, gapRatio * 100), band: '>=70' };
}

export function rewardForDistanceGap(gapRatio: number): DistanceReward {
  const band = distanceGapBand(gapRatio).band;
  switch (band) {
    case '<15':
    case 'no_anchor':
      return { tier: 'none', wood: 0, silver: 0, total: 0 };
    case '15-30':
      return { tier: 'wood_1', wood: 1, silver: 0, total: 1 };
    case '30-50':
      return { tier: 'silver_1', wood: 0, silver: 1, total: 1 };
    case '50-70':
      return { tier: 'silver_2', wood: 0, silver: 2, total: 2 };
    case '>=70':
      return { tier: 'silver_3', wood: 0, silver: 3, total: 3 };
  }
}

export function predictionCoverage(answered: number, available: number): number {
  if (available <= 0) return 0;
  return answered / available;
}

export function meetsCoverageThreshold(answered: number, available: number, threshold = DISTANCE_COVERAGE_THRESHOLD): boolean {
  if (available <= 0) return false;
  // Use integer comparison to avoid float surprises: answered/available >= 0.8 <=> answered*5 >= available*4
  return answered * 5 >= available * 4;
}

export function computeDistanceCatchupAward(input: DistanceAwardInput): DistanceAwardResult {
  const bankUnusedBefore = Math.max(0, Math.trunc(input.unusedCompensationCubesBefore));
  const available = Math.max(0, Math.trunc(input.availablePredictions));
  const answered = Math.max(0, Math.trunc(input.answeredPredictions));
  const gapRatio = (input.anchor.activeCount === 0 || input.anchor.top3AveragePosition <= 0)
    ? 0
    : computeDistanceGapRatio(input.playerPosition, input.anchor.top3AveragePosition);
  const gap = (input.anchor.activeCount === 0 || input.anchor.top3AveragePosition <= 0)
    ? { gapRatio: 0, gapPercent: 0, band: 'no_anchor' as const }
    : distanceGapBand(gapRatio);

  if (!input.hasAnyAvailablePredictions || available <= 0) {
    return { gameDate: input.gameDate, qualified: false, qualificationReason: 'no_available_predictions', gap, reward: { tier: 'none', wood: 0, silver: 0, total: 0 }, bankUnusedBefore, bankUnusedAfter: bankUnusedBefore, bankCapApplied: false };
  }
  if (!meetsCoverageThreshold(answered, available)) {
    return { gameDate: input.gameDate, qualified: false, qualificationReason: 'coverage_below_80_percent', gap, reward: { tier: 'none', wood: 0, silver: 0, total: 0 }, bankUnusedBefore, bankUnusedAfter: bankUnusedBefore, bankCapApplied: false };
  }

  const rawReward = rewardForDistanceGap(gapRatio);
  const cappedByDay = Math.min(rawReward.total, DISTANCE_MAX_CUBES_PER_DAY);
  const bankSpace = Math.max(0, DISTANCE_BANK_MAX_UNUSED - bankUnusedBefore);
  const grantedTotal = Math.min(cappedByDay, bankSpace);

  // Preserve tier composition proportionally? No - tiers are defined by gap band. If bank cap clips, we grant from the tier's cubes in order (silver preferred by tier; but easier to keep deterministic: grant up to allowed total preserving type order silver then wood not needed here since tiers don't mix).
  let wood = 0;
  let silver = 0;
  if (rawReward.wood > 0) wood = Math.min(rawReward.wood, grantedTotal);
  else silver = Math.min(rawReward.silver, grantedTotal);
  const total = wood + silver;
  const tier: DistanceRewardTier = total === 0 ? 'none' : rawReward.tier;
  const bankCapApplied = total < rawReward.total;
  return {
    gameDate: input.gameDate,
    qualified: true,
    qualificationReason: null,
    gap,
    reward: { tier, wood, silver, total },
    bankUnusedBefore,
    bankUnusedAfter: bankUnusedBefore + total,
    bankCapApplied,
  };
}

export function buildDistanceAwardIdempotencyKey(parts: { seasonId: string; profileId: string; gameDate: string; rulesVersion?: string }): string {
  const rv = parts.rulesVersion ?? CATCHUP_DISTANCE_RULES_VERSION;
  return `catchup_distance:${rv}:${parts.seasonId}:${parts.profileId}:${parts.gameDate}`;
}
