export type CatchupPointsRulesVersion = 'b4_catchup_points_v1';

export const CATCHUP_POINTS_RULES_VERSION: CatchupPointsRulesVersion = 'b4_catchup_points_v1';
export const ACTIVE_WINDOW_GAME_DAYS = 14;

export type PointsSourceKind = 'prediction_hit' | 'exact_score' | 'card_bonus';

export type ActiveParticipant = {
  profileId: string;
  points: number;
  position: number;
  lastActivityGameDate: string | null; // YYYY-MM-DD Moscow game day
};

export type PointsAnchor = {
  top3AveragePoints: number;
  activeCount: number;
  topProfileIds: string[];
};

export type PointsMultiplierResult = {
  gapRatio: number; // 0..1
  gapPercent: number; // 0..100
  multiplier: number;
  band: '<15' | '15-30' | '30-45' | '45-60' | '60-80' | '>=80' | 'no_anchor';
};

export type PointsAwardInput = {
  sourceKind: PointsSourceKind;
  basePoints: number;
  multiplier: number;
};

export type PointsAwardResult = {
  sourceKind: PointsSourceKind;
  basePoints: number;
  multiplier: number;
  compensationPoints: number;
  totalPoints: number;
};

function parseGameDate(date: string): number {
  // Use UTC midnight for date-only arithmetic; game dates are already Moscow calendar dates.
  const t = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(t)) throw new Error(`Invalid game date: ${date}`);
  return t;
}

export function diffGameDays(fromDate: string, toDate: string): number {
  const ms = parseGameDate(toDate) - parseGameDate(fromDate);
  return Math.floor(ms / 86400000);
}

export function isActiveOnGameDay(lastActivityGameDate: string | null, gameDate: string, windowDays = ACTIVE_WINDOW_GAME_DAYS): boolean {
  if (!lastActivityGameDate) return false;
  const diff = diffGameDays(lastActivityGameDate, gameDate);
  return diff >= 0 && diff < windowDays;
}

export function selectActiveParticipants(participants: ActiveParticipant[], gameDate: string, windowDays = ACTIVE_WINDOW_GAME_DAYS): ActiveParticipant[] {
  return participants.filter((p) => isActiveOnGameDay(p.lastActivityGameDate, gameDate, windowDays));
}

export function computeTop3PointsAnchor(active: ActiveParticipant[]): PointsAnchor {
  if (active.length === 0) {
    return { top3AveragePoints: 0, activeCount: 0, topProfileIds: [] };
  }
  const sorted = [...active].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.position !== a.position) return b.position - a.position;
    return a.profileId.localeCompare(b.profileId);
  });
  const top = sorted.slice(0, 3);
  const sum = top.reduce((s, p) => s + p.points, 0);
  // Exact arithmetic: average can be fractional, keep as number but comparisons use ratio.
  return {
    top3AveragePoints: sum / top.length,
    activeCount: active.length,
    topProfileIds: top.map((p) => p.profileId),
  };
}

// Half-up rounding to whole point for non-negative values.
export function roundHalfUp(value: number): number {
  if (!Number.isFinite(value)) throw new Error('roundHalfUp: non-finite');
  if (value < 0) return -roundHalfUp(-value);
  return Math.floor(value + 0.5 + 1e-12);
}

export function computePointsGapRatio(playerPoints: number, top3AveragePoints: number): number {
  if (!Number.isFinite(playerPoints) || !Number.isFinite(top3AveragePoints)) throw new Error('Invalid points');
  if (top3AveragePoints <= 0) return 0;
  if (playerPoints >= top3AveragePoints) return 0;
  const ratio = (top3AveragePoints - playerPoints) / top3AveragePoints;
  return Math.max(0, Math.min(1, ratio));
}

export function pointsMultiplierForGapRatio(gapRatio: number): PointsMultiplierResult {
  if (!Number.isFinite(gapRatio) || gapRatio < 0) throw new Error('Invalid gap ratio');
  // Upper bounds exclusive.
  if (gapRatio < 0.15) return { gapRatio, gapPercent: gapRatio * 100, multiplier: 1.0, band: '<15' };
  if (gapRatio < 0.30) return { gapRatio, gapPercent: gapRatio * 100, multiplier: 1.10, band: '15-30' };
  if (gapRatio < 0.45) return { gapRatio, gapPercent: gapRatio * 100, multiplier: 1.25, band: '30-45' };
  if (gapRatio < 0.60) return { gapRatio, gapPercent: gapRatio * 100, multiplier: 1.50, band: '45-60' };
  if (gapRatio < 0.80) return { gapRatio, gapPercent: gapRatio * 100, multiplier: 1.75, band: '60-80' };
  return { gapRatio: Math.min(1, gapRatio), gapPercent: Math.min(100, gapRatio * 100), multiplier: 2.0, band: '>=80' };
}

export function computePointsMultiplier(playerPoints: number, anchor: PointsAnchor): PointsMultiplierResult {
  if (anchor.activeCount === 0 || anchor.top3AveragePoints <= 0) {
    return { gapRatio: 0, gapPercent: 0, multiplier: 1.0, band: 'no_anchor' };
  }
  const gapRatio = computePointsGapRatio(playerPoints, anchor.top3AveragePoints);
  return pointsMultiplierForGapRatio(gapRatio);
}

export function isEligiblePointsSource(sourceKind: string): sourceKind is PointsSourceKind {
  return sourceKind === 'prediction_hit' || sourceKind === 'exact_score' || sourceKind === 'card_bonus';
}

export function computeCompensatedPoints(input: PointsAwardInput): PointsAwardResult {
  if (!isEligiblePointsSource(input.sourceKind)) {
    throw new Error(`Catch-up points not allowed for source: ${input.sourceKind}`);
  }
  if (!Number.isFinite(input.basePoints) || input.basePoints < 0 || !Number.isInteger(input.basePoints)) {
    throw new Error('basePoints must be a non-negative integer');
  }
  if (!Number.isFinite(input.multiplier) || input.multiplier < 1 || input.multiplier > 2) {
    throw new Error('multiplier must be within [1,2]');
  }
  const totalPoints = roundHalfUp(input.basePoints * input.multiplier);
  const compensationPoints = Math.max(0, totalPoints - input.basePoints);
  return {
    sourceKind: input.sourceKind,
    basePoints: input.basePoints,
    multiplier: input.multiplier,
    compensationPoints,
    totalPoints,
  };
}

export function buildPointsAwardIdempotencyKey(parts: {
  seasonId: string;
  profileId: string;
  sourceKind: PointsSourceKind;
  sourceEventKey: string;
  rulesVersion?: string;
}): string {
  const rv = parts.rulesVersion ?? CATCHUP_POINTS_RULES_VERSION;
  return `catchup_points:${rv}:${parts.seasonId}:${parts.profileId}:${parts.sourceKind}:${parts.sourceEventKey}`;
}
