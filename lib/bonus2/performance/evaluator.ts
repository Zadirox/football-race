import { BASE_POINTS, LEVEL_MULTIPLIER } from './types';
import crypto from 'node:crypto';
import type {
  BonusLevel,
  CardRarity,
  Criterion,
  CriterionEval,
  EvaluateInput,
  LevelEval,
  PerformanceEvaluation,
} from './types';

function evalCriterion(c: Criterion, stats: NonNullable<EvaluateInput['stats']>): CriterionEval {
  const result = c.test(stats);
  return { id: c.id, label: c.label, fields: c.fields, result };
}

function evalLevel(level: LevelEval['level'], criteria: Criterion[], stats: NonNullable<EvaluateInput['stats']>): LevelEval {
  const evals = criteria.map((c) => evalCriterion(c, stats));
  const matchedCriterionIds = evals.filter((e) => e.result === true).map((e) => e.id);
  const unknownCriterionIds = evals.filter((e) => e.result === null).map((e) => e.id);
  const achieved = matchedCriterionIds.length > 0;
  const unknown = !achieved && unknownCriterionIds.length > 0;
  const definitelyNotMet = !achieved && !unknown;
  return { level, achieved, unknown, definitelyNotMet, criteria: evals, matchedCriterionIds, unknownCriterionIds };
}

function maxProven(levels: { x1: LevelEval; x1_5: LevelEval; x2: LevelEval }): BonusLevel {
  if (levels.x2.achieved) return 'x2';
  if (levels.x1_5.achieved) return 'x1_5';
  if (levels.x1.achieved) return 'x1';
  return 'x0';
}

function blockedHigherLevels(maxProvenLevel: BonusLevel, levels: { x1: LevelEval; x1_5: LevelEval; x2: LevelEval }): Array<'x1' | 'x1_5' | 'x2'> {
  const blocked: Array<'x1' | 'x1_5' | 'x2'> = [];
  const order: Array<'x1' | 'x1_5' | 'x2'> = ['x1', 'x1_5', 'x2'];
  const rank: Record<BonusLevel, number> = { x0: 0, x1: 1, x1_5: 2, x2: 3 };
  for (const lvl of order) {
    if (rank[lvl] <= rank[maxProvenLevel]) continue;
    if (levels[lvl].unknown) blocked.push(lvl);
  }
  return blocked;
}

function reward(rarity: CardRarity, proven: BonusLevel, provisional: BonusLevel) {
  const basePoints = BASE_POINTS[rarity];
  const provenMultiplier = LEVEL_MULTIPLIER[proven];
  const provisionalMultiplier = LEVEL_MULTIPLIER[provisional];
  return {
    rarity,
    basePoints,
    provenMultiplier,
    provisionalMultiplier,
    provenPoints: basePoints * provenMultiplier,
    provisionalPoints: basePoints * provisionalMultiplier,
    topupPossible: provisionalMultiplier < 2 && provisionalMultiplier >= 0 && provenMultiplier > provisionalMultiplier ? false : (LEVEL_MULTIPLIER[proven] < 2 && provisional !== proven ? false : provisionalMultiplier < Math.max(provisionalMultiplier, 0)),
  };
}

function hasAnyStatValue(stats: NonNullable<EvaluateInput['stats']>): boolean {
  const keys: Array<keyof NonNullable<EvaluateInput['stats']>> = [
    'minutesPlayed', 'rating', 'goals', 'assists', 'saves', 'goalsConceded', 'penaltiesSaved',
    'tacklesWon', 'interceptions', 'clearances', 'keyPasses', 'dribblesWon', 'shotsOnTarget',
    'passesTotal', 'accuratePassesPercent',
  ];
  return keys.some((k) => typeof stats[k] === 'number' && Number.isFinite(stats[k] as number));
}

export function evaluatePerformance(input: EvaluateInput): PerformanceEvaluation {
  const { stats, position, rarity, rules, manualReview } = input;
  const ruleSet = rules.positions[position];
  if (!ruleSet) throw new Error(`No rules for position ${position}`);

  if (manualReview?.required) {
    return {
      status: 'manual_review',
      participated: stats?.played ?? null,
      baseEligibleProven: false,
      maxProvenLevel: 'x0',
      provisionalLevel: 'x0',
      finalizableNow: false,
      possibleHigherLevelBlockedByUnknown: false,
      blockedLevels: [],
      unknownReasons: [manualReview.reason ?? 'manual_review_required'],
      matchedCriteria: [],
      levelEvals: [],
      ruleVersion: rules.version,
      calculatedReward: {
        rarity,
        basePoints: BASE_POINTS[rarity],
        provenMultiplier: 0,
        provisionalMultiplier: 0,
        provenPoints: 0,
        provisionalPoints: 0,
        topupPossible: false,
      },
      evaluationHash: 'manual_review',
    };
  }

  if (!stats) {
    return {
      status: 'pending_unknown',
      participated: null,
      baseEligibleProven: false,
      maxProvenLevel: 'x0',
      provisionalLevel: 'x0',
      finalizableNow: false,
      possibleHigherLevelBlockedByUnknown: true,
      blockedLevels: ['x1', 'x1_5', 'x2'],
      unknownReasons: ['stats_unavailable'],
      matchedCriteria: [],
      levelEvals: [],
      ruleVersion: rules.version,
      calculatedReward: {
        rarity,
        basePoints: BASE_POINTS[rarity],
        provenMultiplier: 0,
        provisionalMultiplier: 0,
        provenPoints: 0,
        provisionalPoints: 0,
        topupPossible: true,
      },
    };
  }

  // Participation: played===false or played null but minutesPlayed is exactly 0? be conservative.
  const playedKnownFalse = stats.played === false;
  const minutes = stats.minutesPlayed;
  const minutesZero = minutes === 0;
  const minutesPositive = typeof minutes === 'number' && minutes > 0;
  const notParticipated = playedKnownFalse || (stats.played === null && minutesZero && !hasAnyStatValueExceptMinutes(stats));
  const participated = playedKnownFalse ? false : (minutesPositive || stats.played === true ? true : (minutesZero ? false : (hasAnyStatValue(stats) ? true : null)));

  if (notParticipated) {
    return {
      status: 'not_participated',
      participated: false,
      baseEligibleProven: false,
      maxProvenLevel: 'x0',
      provisionalLevel: 'x0',
      finalizableNow: true,
      possibleHigherLevelBlockedByUnknown: false,
      blockedLevels: [],
      unknownReasons: [],
      matchedCriteria: [],
      levelEvals: [],
      ruleVersion: rules.version,
      calculatedReward: {
        rarity,
        basePoints: BASE_POINTS[rarity],
        provenMultiplier: 0,
        provisionalMultiplier: 0,
        provenPoints: 0,
        provisionalPoints: 0,
        topupPossible: false,
      },
      evaluationHash: 'manual_review',
    };
  }

  // If we cannot confirm participation and there are no stats at all, pending.
  if (participated === null && !hasAnyStatValue(stats)) {
    return {
      status: 'pending_unknown',
      participated: null,
      baseEligibleProven: false,
      maxProvenLevel: 'x0',
      provisionalLevel: 'x0',
      finalizableNow: false,
      possibleHigherLevelBlockedByUnknown: true,
      blockedLevels: ['x1', 'x1_5', 'x2'],
      unknownReasons: ['participation_unknown', 'stats_unavailable'],
      matchedCriteria: [],
      levelEvals: [],
      ruleVersion: rules.version,
      calculatedReward: {
        rarity,
        basePoints: BASE_POINTS[rarity],
        provenMultiplier: 0,
        provisionalMultiplier: 0,
        provenPoints: 0,
        provisionalPoints: 0,
        topupPossible: true,
      },
    };
  }

  const x1 = evalLevel('x1', ruleSet.x1, stats);
  const x1_5 = evalLevel('x1_5', ruleSet.x1_5, stats);
  const x2 = evalLevel('x2', ruleSet.x2, stats);
  const levels = { x1, x1_5, x2 };

  const proven = maxProven(levels);
  const blocked = blockedHigherLevels(proven, levels);
  const unknownReasons = collectUnknownReasons(levels, stats, participated);

  // Provisional: if base (x1) is proven, we can award at least x1 now even if higher blocked.
  // If x1 is not proven (false or unknown), no safe positive accrual.
  const provisional: BonusLevel = x1.achieved ? proven : 'x0';
  // But when x1 is proven and higher levels are unknown, we award proven now (which may be x1) and allow topup.
  // provisionalLevel here means "safe to award now" = proven.
  const provisionalAward: BonusLevel = proven;

  const finalizableNow = blocked.length === 0 && !(proven === 'x0' && x1.unknown);
  // Special case: x1 unknown and not achieved => pending (cannot prove even base). Not finalizable.
  const pendingBecauseBaseUnknown = !x1.achieved && x1.unknown;

  const status: PerformanceEvaluation['status'] = pendingBecauseBaseUnknown ? 'pending_unknown'
    : (blocked.length > 0 ? 'pending_unknown' : 'resolved');

  const matchedCriteria = [...x1.criteria, ...x1_5.criteria, ...x2.criteria].filter((c) => c.result === true);

  const basePoints = BASE_POINTS[rarity];
  const provenMultiplier = LEVEL_MULTIPLIER[proven];
  // Safe award now: if base proven, award proven. If base unknown, award 0.
  const safeAwardMultiplier = x1.achieved ? provenMultiplier : 0;

  const resultBase = {
    status,
    participated,
    baseEligibleProven: x1.achieved,
    maxProvenLevel: proven,
    provisionalLevel: (x1.achieved ? proven : 'x0') as BonusLevel,
    finalizableNow: !pendingBecauseBaseUnknown && blocked.length === 0,
    possibleHigherLevelBlockedByUnknown: blocked.length > 0,
    blockedLevels: blocked,
    unknownReasons,
    matchedCriteria,
    levelEvals: [x1, x1_5, x2],
    ruleVersion: rules.version,
    calculatedReward: {
      rarity,
      basePoints,
      provenMultiplier,
      provisionalMultiplier: safeAwardMultiplier,
      provenPoints: basePoints * provenMultiplier,
      provisionalPoints: basePoints * safeAwardMultiplier,
      topupPossible: x1.achieved && blocked.length > 0,
    },
  };
  const evaluationHash = crypto.createHash('sha256').update(JSON.stringify({
    ruleVersion: resultBase.ruleVersion,
    status: resultBase.status,
    maxProvenLevel: resultBase.maxProvenLevel,
    provisionalLevel: resultBase.provisionalLevel,
    baseEligibleProven: resultBase.baseEligibleProven,
    blockedLevels: resultBase.blockedLevels,
    unknownReasons: resultBase.unknownReasons,
    reward: resultBase.calculatedReward,
    stats: stats ? {
      provider: stats.provider, providerPlayerId: stats.providerPlayerId, providerMatchId: stats.providerMatchId,
      played: stats.played, minutesPlayed: stats.minutesPlayed, rating: stats.rating, goals: stats.goals, assists: stats.assists,
      saves: stats.saves, goalsConceded: stats.goalsConceded, penaltiesSaved: stats.penaltiesSaved,
      tacklesWon: stats.tacklesWon, interceptions: stats.interceptions, clearances: stats.clearances,
      keyPasses: stats.keyPasses, dribblesWon: stats.dribblesWon, shotsOnTarget: stats.shotsOnTarget,
    } : null,
  })).digest('hex');
  return { ...resultBase, evaluationHash };
}

function hasAnyStatValueExceptMinutes(stats: NonNullable<EvaluateInput['stats']>): boolean {
  const keys: Array<keyof NonNullable<EvaluateInput['stats']>> = [
    'rating', 'goals', 'assists', 'saves', 'goalsConceded', 'penaltiesSaved',
    'tacklesWon', 'interceptions', 'clearances', 'keyPasses', 'dribblesWon', 'shotsOnTarget',
    'passesTotal', 'accuratePassesPercent',
  ];
  return keys.some((k) => typeof stats[k] === 'number' && Number.isFinite(stats[k] as number));
}

function collectUnknownReasons(
  levels: { x1: LevelEval; x1_5: LevelEval; x2: LevelEval },
  stats: NonNullable<EvaluateInput['stats']>,
  participated: boolean | null,
): string[] {
  const reasons = new Set<string>();
  if (participated === null) reasons.add('participation_unknown');
  if (!hasAnyStatValue(stats)) reasons.add('stats_unavailable');
  for (const lvl of [levels.x1, levels.x1_5, levels.x2]) {
    for (const c of lvl.criteria) {
      if (c.result === null) {
        for (const f of c.fields) reasons.add(`missing:${f}`);
      }
    }
  }
  return [...reasons];
}
