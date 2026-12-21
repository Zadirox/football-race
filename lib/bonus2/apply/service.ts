export const BONUS2_UNIFIED_ACCRUAL_FLAG = 'BONUS2_UNIFIED_ACCRUAL_ENABLED';

export function isBonus2UnifiedAccrualEnabled(): boolean {
  return process.env[BONUS2_UNIFIED_ACCRUAL_FLAG] === 'true';
}

export type AccrualPath = 'legacy_lineup_bonus' | 'bonus2_performance_v3';

export function assertAccrualPathAllowed(opts: { requested: AccrualPath; bonus2Enabled: boolean; eventHasBonus2Applied?: boolean; eventHasLegacyApplied?: boolean; }) {
  // Mutual exclusion for one event: never allow both paths to apply.
  if (opts.requested === 'legacy_lineup_bonus') {
    if (opts.bonus2Enabled) {
      throw new Error('Mutual exclusion: legacy lineup_bonus path is disabled when BONUS2_UNIFIED_ACCRUAL_ENABLED=true');
    }
    if (opts.eventHasBonus2Applied) {
      throw new Error('Mutual exclusion: event already has bonus2 performance accrual');
    }
  }
  if (opts.requested === 'bonus2_performance_v3') {
    if (!opts.bonus2Enabled) {
      throw new Error('Mutual exclusion: bonus2 performance path is disabled (feature flag off)');
    }
    if (opts.eventHasLegacyApplied) {
      throw new Error('Mutual exclusion: event already has legacy lineup_bonus accrual');
    }
  }
}
