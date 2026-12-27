import type { Sql, TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { WINTER_TRIAL_COOLDOWN_MS } from '@/lib/game/winter-trials';
import { MAGIC_CORE_RULES_VERSION, advanceMagicCoreState, type MagicCoreState } from './magic-core';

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

export async function readMagicCoreCycle(sql: Sql | TransactionSql, profileId: string): Promise<MagicCoreCycle | null> {
  const [row] = await sql<{ losses: number; cooldown_until: Date | null }[]>`
    select losses, cooldown_until from winter_magic_attempt_cycles where profile_id = ${profileId}
  `;
  return row ? { losses: row.losses, cooldownUntil: row.cooldown_until?.getTime() ?? null } : null;
}

/** Must be called under the existing profile lock, before inserting a new active attempt. */
export async function prepareMagicCoreCycle(tx: TransactionSql, profileId: string, now: number) {
  const timestamp = new Date(now).toISOString();
  await tx`
    insert into winter_magic_attempt_cycles (profile_id, losses, cycle_started_at, cooldown_until)
    values (${profileId}, 0, ${timestamp}::timestamptz, null)
    on conflict (profile_id) do update
      set losses = 0, cycle_started_at = excluded.cycle_started_at, cooldown_until = null
      where winter_magic_attempt_cycles.cooldown_until <= excluded.cycle_started_at
  `;
}

/** Only after the same transaction actually changed an active 1.1 attempt to lost.
 * No amount/token is supplied by the client. A terminal retry cannot enter this path. */
export async function recordMagicCoreLoss(tx: TransactionSql, profileId: string, finishedAt: number) {
  const cycle = await readMagicCoreCycle(tx, profileId);
  const next = lossCycleAfter(cycle, finishedAt);
  const timestamp = new Date(finishedAt).toISOString();
  const cooldown = next.cooldownUntil === null ? null : new Date(next.cooldownUntil).toISOString();
  await tx`
    insert into winter_magic_attempt_cycles (profile_id, losses, cycle_started_at, cooldown_until)
    values (${profileId}, ${next.losses}, ${timestamp}::timestamptz, ${cooldown}::timestamptz)
    on conflict (profile_id) do update
      set losses = excluded.losses,
          cycle_started_at = case
            when winter_magic_attempt_cycles.cooldown_until <= excluded.cycle_started_at
            then excluded.cycle_started_at else winter_magic_attempt_cycles.cycle_started_at end,
          cooldown_until = excluded.cooldown_until
  `;
}

/** Authoritative status after the normal locked attempt begin/play/status tick. */
export async function magicCoreChancesAt(sql: Sql | TransactionSql, profileId: string, serverTime: number): Promise<MagicCoreChances> {
  const [row] = await sql<{
    losses: number | null; cooldown_until: Date | null; completed: boolean; active_attempt_id: string | null;
  }[]>`
    select c.losses, c.cooldown_until,
      exists(select 1 from winter_trial_wins w where w.profile_id=p.id and w.trial_id='magic') as completed,
      (select a.id from winter_trial_attempts a
        where a.profile_id=p.id and a.trial_id='magic' and a.status='active'
          and a.rules_version in (${MAGIC_CORE_ATTEMPT_VERSION}, ${MAGIC_CORE_RULES_VERSION}) limit 1) as active_attempt_id
      from profiles p
      left join winter_magic_attempt_cycles c on c.profile_id=p.id
     where p.id=${profileId}
  `;
  return projectMagicCoreChances(
    row?.losses === null || row?.losses === undefined ? null : {
      losses: row.losses, cooldownUntil: row.cooldown_until?.getTime() ?? null,
    }, serverTime, row?.completed ?? false, row?.active_attempt_id ?? null,
  );
}

/** Read-only projection for the pre-existing cooldown API. Unlike general trials,
 * one expired active magic attempt matters only if it represents the third loss.
 * The actual status action/begin/play seals the result under the profile lock. */
export async function projectMagicCoreCooldown(sql: Sql | TransactionSql, profileId: string) {
  const [row] = await sql<{
    server_time: Date; losses: number | null; cooldown_until: Date | null;
    completed: boolean; play_at: Date | null; game_state: MagicCoreState | null;
  }[]>`
    select clock_timestamp() as server_time, c.losses, c.cooldown_until,
      exists(select 1 from winter_trial_wins w where w.profile_id=d.profile_id and w.trial_id='magic') as completed,
      a.play_at, a.game_state
      from winter_trial_discoveries d
      left join winter_magic_attempt_cycles c on c.profile_id=d.profile_id
      left join winter_trial_attempts a on a.profile_id=d.profile_id and a.trial_id='magic'
        and a.status='active' and a.rules_version in (${MAGIC_CORE_ATTEMPT_VERSION}, ${MAGIC_CORE_RULES_VERSION})
     where d.profile_id=${profileId} and d.trial_id='magic'
  `;
  if (!row || row.completed) return null;
  const serverTime = row.server_time.getTime();
  let cycle: MagicCoreCycle | null = row.losses === null ? null : { losses:row.losses, cooldownUntil:row.cooldown_until?.getTime() ?? null };
  if (row.play_at && row.game_state) {
    const playAt = row.play_at.getTime();
    advanceMagicCoreState(row.game_state, serverTime-playAt);
    const result = row.game_state.result;
    if (result && !result.won && (!cycle || cycle.losses < 3 || (cycle.cooldownUntil ?? Infinity) <= playAt + result.at)) {
      cycle = lossCycleAfter(cycle, playAt+result.at);
    }
  }
  const chances = projectMagicCoreChances(cycle,serverTime);
  return chances.availableAt === null ? null : { serverTime, availableAt: chances.availableAt };
}
