import type { TransactionSql } from 'postgres';
import { SECRET_HUNTER_METRIC } from '@/lib/game/winter-trials';
import { recordAchievementProgressInTransaction } from '@/lib/repo/achievements';
import { awardNewYearFoundation } from '@/lib/repo/new-year-2027';

/** Idempotent: ensures secret_hunter Santa gift foundation is awarded/fulfilled for a player
 *  who already has >= 8 distinct confirmed winter trial wins. Safe to call repeatedly.
 *  Does not grant aura/achievement (use reconcileWinterTrialProgress for that). */
export async function ensureSecretHunterSantaReward(tx: TransactionSql, profileId: string, progress: number) {
  if (progress < 8) return { awarded: false, chestId: null, pendingDelivery: false };
  try {
    const res = await awardNewYearFoundation(tx, {
      profileId,
      foundation: 'secret_hunter',
      now: new Date(),
      details: { distinctTrialsWon: progress, source: 'winter_trial_recovery' },
      createObligationIfMissing: true,
    });
    return { awarded: res.awarded, chestId: res.chestId, pendingDelivery: Boolean(res.pendingDelivery), blockedReason: res.blockedReason };
  } catch (err) {
    console.error('[ny2027] secret_hunter santa recovery failed', { profileId, progress, err });
    return { awarded: false, chestId: null, pendingDelivery: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Idempotent reconcile: syncs achievement progress to actual unique confirmed wins.
 *  Also ensures Santa foundation is fulfilled for 8/8 players (idempotent recovery). */
export async function reconcileWinterTrialProgress(tx: TransactionSql, profileId: string) {
  const [profile] = await tx<{ id: string }[]>`
    select id from profiles where id = ${profileId} for update
  `;
  if (!profile) return [];
  const [total] = await tx<{ progress: number }[]>`
    select count(distinct trial_id)::int as progress
      from winter_trial_wins where profile_id = ${profileId}
  `;
  const progress = total?.progress ?? 0;
  const grants = await recordAchievementProgressInTransaction(tx, {
    profileId,
    seasonId: null,
    metric: SECRET_HUNTER_METRIC,
    value: progress,
    absolute: true,
  });
  // Idempotent delivery recovery for 8/8 players (covers HOTFIX 047.6 missed awards).
  await ensureSecretHunterSantaReward(tx, profileId, progress);
  return grants;
}

/** Called inside the verifier's transaction after it validated and sealed the attempt. */
export async function creditVerifiedTrialWin(tx: TransactionSql, profileId: string, attemptId: string) {
  // Serialize wins in different trials for the same player before reading the absolute count.
  const [profile] = await tx<{ id: string }[]>`
    select id from profiles where id = ${profileId} for update
  `;
  if (!profile) return [];

  const [win] = await tx<{ trial_id: string }[]>`
    insert into winter_trial_wins (profile_id, trial_id, attempt_id, won_at)
    select profile_id, trial_id, id, finished_at
      from winter_trial_attempts
     where id = ${attemptId} and profile_id = ${profileId} and status = 'won'
    on conflict (profile_id, trial_id) do nothing
    returning trial_id
  `;
  let confirmedWonAttempt = Boolean(win);
  if (!win) {
    // Idempotent repair: if win row already exists, continue to reconcile progress.
    // If no win row and attempt is not a won attempt, nothing to credit.
    const [existing] = await tx<{ trial_id: string }[]>`
      select w.trial_id
        from winter_trial_wins w
        join winter_trial_attempts a
          on a.profile_id = w.profile_id and a.trial_id = w.trial_id
       where w.profile_id = ${profileId} and a.id = ${attemptId}
       limit 1
    `;
    if (!existing) return [];
    confirmedWonAttempt = true;
  }

  const [total] = await tx<{ progress: number }[]>`
    select count(distinct trial_id)::int as progress
      from winter_trial_wins where profile_id = ${profileId}
  `;
  const progress = total!.progress;
  const grants = await recordAchievementProgressInTransaction(tx, {
    profileId,
    seasonId: null,
    metric: SECRET_HUNTER_METRIC,
    value: progress,
    absolute: true,
  });

  // NY2027: confirmed 8/8 win awards Santa gift as independent right (no January window).
  // Must run for any confirmed won attempt when 8/8 is reached (including HOTFIX 047.6 atomic path
  // where win row was inserted by CTE before this call). Idempotent via awardNewYearFoundation.
  if (confirmedWonAttempt && progress >= 8) {
    // A4: no outer savepoint around obligation. awardNewYearFoundation writes durable obligation in main tx
    // and handles chest-delivery failure in its own savepoint (delivery can be retried idempotently).
    await ensureSecretHunterSantaReward(tx, profileId, progress);
  }

  return grants;
}
