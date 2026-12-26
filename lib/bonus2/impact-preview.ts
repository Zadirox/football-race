import { computeCompensatedPoints } from './catchup/points';
import { getPerformanceRulesV3 } from './performance/config_v3';
import { evaluatePerformance } from './performance/evaluator';
import type { CardRarity, NormalizedPlayerMatchStats, PerformancePosition } from './performance/types';

export function previewImpact(
  stats: NormalizedPlayerMatchStats,
  position: PerformancePosition,
  rarity: CardRarity,
  compensation: number | null,
) {
  const evaluation=evaluatePerformance({stats, position, rarity, rules:getPerformanceRulesV3()});
  const reward=evaluation.calculatedReward;
  if (evaluation.participated!==true || !reward) return null;
  const partial=!evaluation.finalizableNow;
  const multiplier=partial ? reward.provisionalMultiplier : reward.provenMultiplier;
  // ×0 предварительной ветки при неопределённом базовом критерии означает отсутствие оценки.
  if(partial && multiplier===0) return {multiplier:null,points:null,partial:true};
  const points=compensation!==null && Number.isFinite(compensation) && compensation>=1 && compensation<=2
    ? computeCompensatedPoints({sourceKind:'card_bonus',basePoints:reward.provisionalPoints,multiplier:compensation}).totalPoints
    : null;
  return {multiplier,points,partial};
}
