import type { Sql, TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { WINTER_TRIAL_COOLDOWN_MS } from '@/lib/game/winter-trials';
import { MAGIC_CORE_RULES_VERSION } from './magic-core';

/** Версия попытки меняется; сам детерминированный движок ART-11 остаётся 1.0. */
export const MAGIC_CORE_ATTEMPT_VERSION = 'magic-core/1.1.0';
export const MAGIC_CORE_CHANCE_LIMIT = 3 as const;
export type MagicCoreChances = {
  max: typeof MAGIC_CORE_CHANCE_LIMIT;
  remaining: 0 | 1 | 2 | 3;
  availableAt: number | null;
  serverTime: number;
  completed: boolean;
  active: boolean;
  activeAttemptId: string | null;
};

export type MagicCoreCycle = { losses: number; cooldownUntil: number | null };

/** Pure projection, no browser time. Exact end boundary opens all three chances. */
export function projectMagicCoreChances(
  cycle: MagicCoreCycle | null, serverTime: number, completed = false, activeAttemptId: string | null = null,
): MagicCoreChances {
  const active = activeAttemptId !== null;
  if (completed) return { max: 3, remaining: 0, availableAt: null, serverTime, completed: true, active: false, activeAttemptId: null };
  if (!cycle || (cycle.cooldownUntil !== null && serverTime >= cycle.cooldownUntil)) {
    return { max: 3, remaining: 3, availableAt: null, serverTime, completed: false, active, activeAttemptId };
  }
  const remaining = Math.max(0, Math.min(3, 3 - cycle.losses)) as MagicCoreChances['remaining'];
  return {
    max: 3, remaining, availableAt: remaining === 0 ? cycle.cooldownUntil : null,
    serverTime, completed: false, active: remaining > 0 && active,
    activeAttemptId: remaining > 0 ? activeAttemptId : null,
  };
}

export function lossCycleAfter(cycle: MagicCoreCycle | null, finishedAt: number): MagicCoreCycle {
  const prior = !cycle || (cycle.cooldownUntil !== null && finishedAt >= cycle.cooldownUntil) ? 0 : cycle.losses;
  if (prior >= MAGIC_CORE_CHANCE_LIMIT) throw new AppError('CONFLICT_RETRY', 'Перезарядка испытания ещё не завершена.');
  const losses = prior + 1;
  return { losses, cooldownUntil: losses === 3 ? finishedAt + WINTER_TRIAL_COOLDOWN_MS : null };
}

/** Legacy response shape for open tabs. The historical cycle is ignored. */
export async function magicCoreChancesAt(sql: Sql | TransactionSql, profileId: string, serverTime: number): Promise<MagicCoreChances> {
  const [row] = await sql<{
    completed: boolean; active_attempt_id: string | null;
  }[]>`
    select
      exists(select 1 from winter_trial_wins w where w.profile_id=p.id and w.trial_id='magic') as completed,
      (select a.id from winter_trial_attempts a
        where a.profile_id=p.id and a.trial_id='magic' and a.status='active'
          and a.rules_version in (${MAGIC_CORE_ATTEMPT_VERSION}, ${MAGIC_CORE_RULES_VERSION}) limit 1) as active_attempt_id
      from profiles p
     where p.id=${profileId}
  `;
  return projectMagicCoreChances(null, serverTime, row?.completed ?? false, row?.active_attempt_id ?? null);
}
