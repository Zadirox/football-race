import type { Bonus2FeatureFlags } from './feature_flags';
import type { PerformanceEvaluation } from './types';

export type AccrualIntent = {
  evaluationHash: string;
  profileId: string;
  lineupSlotId: string;
  matchId: string;
  seasonId: string;
  ruleVersion: string;
  awardedPointsDelta: number;
  mode: 'shadow' | 'enabled';
  reason: 'initial_award' | 'topup' | 'manual_correction';
};

export type AccrualApplyResult = {
  applied: boolean;
  skipped: boolean;
  reason: string;
  intent: AccrualIntent;
};

/**
 * Controlled single integration point. In shadow/disabled mode it NEVER writes to
 * existing game accrual tables. Real integration (future B4/B5) must call this only
 * after feature flag + idempotency checks + DB transaction.
 */
export async function applyAccrualIntent(intent: AccrualIntent, flags: Bonus2FeatureFlags): Promise<AccrualApplyResult> {
  if (flags.mode === 'disabled') {
    return { applied: false, skipped: true, reason: 'engine_disabled', intent };
  }
  if (flags.mode === 'shadow' || !flags.allowAccrualIntegration) {
    return { applied: false, skipped: true, reason: 'shadow_or_integration_disabled', intent };
  }
  // Enabled path is intentionally not wired to existing tables in B3.1.
  // This prevents accidental dual-write before owner-approved production enable.
  return { applied: false, skipped: true, reason: 'integration_not_wired_in_b3_1', intent };
}

export function buildAccrualIntent(params: {
  evaluation: PerformanceEvaluation;
  profileId: string;
  lineupSlotId: string;
  matchId: string;
  seasonId: string;
  existingAwardedPoints: number;
}): AccrualIntent | null {
  const provisional = params.evaluation.calculatedReward?.provisionalPoints ?? 0;
  const delta = Math.max(0, provisional - params.existingAwardedPoints);
  if (delta <= 0) return null;
  return {
    evaluationHash: (params.evaluation as any).evaluationHash ?? 'missing_hash',
    profileId: params.profileId,
    lineupSlotId: params.lineupSlotId,
    matchId: params.matchId,
    seasonId: params.seasonId,
    ruleVersion: params.evaluation.ruleVersion,
    awardedPointsDelta: delta,
    mode: 'shadow',
    reason: params.existingAwardedPoints > 0 ? 'topup' : 'initial_award',
  };
}
