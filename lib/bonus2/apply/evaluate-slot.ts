import { createHash } from 'node:crypto';
import { evaluatePerformance } from '../performance/evaluator';
import { getPerformanceRulesV3 } from '../performance/config_v3';
import type { NormalizedPlayerMatchStats } from '../performance/types';
import { CATCHUP_POINTS_RULES_VERSION } from '../catchup/points';
import type { ApplyPackage, PerformanceEvalInput } from './accrual-apply';

type Slot = Pick<PerformanceEvalInput,'seasonId'|'profileId'|'matchId'|'lineupSlotId'|'cardInstanceId'|'cardRarity'|'positionGroup'> &
  { matchdayId: string; gameDate: string; multiplier: number; snapshotId: string };

// Только после подтверждения связи игрока и матча с поставщиком.
export function evaluateSlot(slot: Slot, stats: NormalizedPlayerMatchStats, mode:'enabled'|'shadow'='enabled'): ApplyPackage {
  const { gameDate, multiplier, snapshotId, ...ids } = slot;
  if (!stats.providerPlayerId || !stats.providerMatchId) throw new Error('Не подтверждены идентификаторы');
  const ev = evaluatePerformance({stats, position: slot.positionGroup, rarity: slot.cardRarity, rules:getPerformanceRulesV3()});
  const reward = ev.calculatedReward;
  if (!reward) throw new Error('Оценка не готова к начислению');
  const awardedPoints = mode==='shadow'?0:reward.provisionalPoints;
  const sourceEventKey = 'card_bonus:' + slot.lineupSlotId;
  return {
    performanceEvaluations: [{...ids, ...ev, ...reward, awardedPoints, provider:stats.provider,
      providerPlayerId:stats.providerPlayerId, providerMatchId:stats.providerMatchId,
      possibleHigherBlockedByUnknown:ev.possibleHigherLevelBlockedByUnknown, sourceStats:{...stats},
      evaluationHash:createHash('sha256').update(JSON.stringify([ids,stats,ev.ruleVersion])).digest('hex'),
      engineMode:mode, sourceEventKey, finalizedAt:ev.finalizableNow ? new Date().toISOString() : null}],
    pointsCompensations: awardedPoints ? [{seasonId:ids.seasonId, profileId:ids.profileId, matchdayId:ids.matchdayId,
      gameDate, multiplier, snapshotId, basePoints:awardedPoints, sourceEventKey, sourceKind:'card_bonus',
      rulesVersion:CATCHUP_POINTS_RULES_VERSION, engineMode:'enabled'}] : [],
    distanceCompensations:[]
  };
}
