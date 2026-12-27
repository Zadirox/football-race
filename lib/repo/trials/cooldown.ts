import type { Sql, TransactionSql } from 'postgres';
import type { WinterTrialId } from '@/lib/game/winter-trials';

export type LiveTrialId = WinterTrialId;

// Compatibility for already open clients after the removal of trial cooldowns.
export async function readTrialCooldown(_sql: Sql | TransactionSql, _player: string, _id: LiveTrialId): Promise<{ serverTime: number; availableAt: number } | null> {
  return null;
}
