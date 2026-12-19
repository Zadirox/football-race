export type TriumphAchievementDirection = 'predictions' | 'accuracy' | 'collection' | 'lineup_activity';

export type TriumphAchievementThresholdKey =
  | 'predictions_correct_50'
  | 'predictions_active_days_15'
  | 'accuracy_perfect_day_or_3_exact'
  | 'accuracy_exact_total_15'
  | 'accuracy_exact_day_2'
  | 'collection_legendary_7'
  | 'collection_full_team_first'
  | 'collection_epic_15'
  | 'collection_unique_40'
  | 'activity_full_squad_bonus_or_streak_30'
  | 'activity_streak_block_14'
  | 'activity_bonus_40';

export type TriumphAchievementLevel = 1 | 2 | 3 | 4;

export type ThresholdDef = {
  key: TriumphAchievementThresholdKey;
  direction: TriumphAchievementDirection;
  level: TriumphAchievementLevel;
  priority: number; // lower = higher priority within direction
  kind: 'daily' | 'accumulative' | 'oneoff';
  counterKey?: string;
  target?: number;
};

// Priority: lower number wins within same direction/day.
export const THRESHOLDS: readonly ThresholdDef[] = [
  { key: 'predictions_correct_50', direction: 'predictions', level: 1, priority: 10, kind: 'accumulative', counterKey: 'correct_ordinary_answers', target: 50 },
  { key: 'predictions_active_days_15', direction: 'predictions', level: 1, priority: 20, kind: 'accumulative', counterKey: 'active_correct_days', target: 15 },

  { key: 'accuracy_perfect_day_or_3_exact', direction: 'accuracy', level: 3, priority: 10, kind: 'daily' },
  { key: 'accuracy_exact_total_15', direction: 'accuracy', level: 2, priority: 20, kind: 'accumulative', counterKey: 'exact_scores_total', target: 15 },
  { key: 'accuracy_exact_day_2', direction: 'accuracy', level: 1, priority: 30, kind: 'daily' },

  { key: 'collection_legendary_7', direction: 'collection', level: 3, priority: 10, kind: 'accumulative', counterKey: 'legendary_new', target: 7 },
  { key: 'collection_full_team_first', direction: 'collection', level: 2, priority: 20, kind: 'oneoff' },
  { key: 'collection_epic_15', direction: 'collection', level: 2, priority: 30, kind: 'accumulative', counterKey: 'epic_new', target: 15 },
  { key: 'collection_unique_40', direction: 'collection', level: 1, priority: 40, kind: 'accumulative', counterKey: 'unique_new', target: 40 },

  { key: 'activity_full_squad_bonus_or_streak_30', direction: 'lineup_activity', level: 2, priority: 10, kind: 'oneoff' },
  { key: 'activity_streak_block_14', direction: 'lineup_activity', level: 1, priority: 20, kind: 'accumulative', counterKey: 'streak_blocks_14', target: 1 },
  { key: 'activity_bonus_40', direction: 'lineup_activity', level: 1, priority: 30, kind: 'accumulative', counterKey: 'lineup_bonuses_triggered', target: 40 },
] as const;

export const THRESHOLD_BY_KEY = new Map(THRESHOLDS.map((t) => [t.key, t]));
export const THRESHOLDS_BY_DIRECTION = new Map<TriumphAchievementDirection, ThresholdDef[]>();
for (const t of THRESHOLDS) {
  const arr = THRESHOLDS_BY_DIRECTION.get(t.direction) ?? [];
  arr.push(t);
  arr.sort((a, b) => a.priority - b.priority);
  THRESHOLDS_BY_DIRECTION.set(t.direction, arr);
}

export function isAtOrAfterBoundary(occurredAt: Date, boundaryStartedAt: Date): boolean {
  return occurredAt.getTime() >= boundaryStartedAt.getTime();
}

export function gameDateIso(date: Date): string {
  // UTC game date
  return date.toISOString().slice(0, 10);
}

export type DailyCandidate = {
  thresholdKey: TriumphAchievementThresholdKey;
  level: TriumphAchievementLevel;
  priority: number;
  sourceEventKey: string;
  earnedAt: Date;
};

export function pickDailyWinner(candidates: DailyCandidate[]): DailyCandidate | null {
  if (candidates.length === 0) return null;
  return [...candidates].sort((a, b) => a.priority - b.priority || a.earnedAt.getTime() - b.earnedAt.getTime() || a.thresholdKey.localeCompare(b.thresholdKey))[0] ?? null;
}
