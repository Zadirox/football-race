import type { TransactionSql } from 'postgres';
import { SECRET_HUNTER_METRIC } from '@/lib/game/winter-trials';
import { recordAchievementProgressInTransaction } from '@/lib/repo/achievements';
import { awardNewYearFoundation } from '@/lib/repo/new-year-2027';

/** Idempotent reconcile: syncs achievement progress to actual unique confirmed wins.
 *  Does NOT retroaward NY2027 santa foundation (that is only for a new 7/8->8/8 transition). */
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
  return recordAchievementProgressInTransaction(tx, {
    profileId,
    seasonId: null,
    metric: SECRET_HUNTER_METRIC,
    value: progress,
    absolute: true,
  });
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
  const isNewWinTransition = Boolean(win);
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

  // NY2027: first confirmed 7->8 transition awards Santa gift as independent right (no January window).
  // Only on a NEW confirmed win transition (real win inserted now / orphan repair that inserted it).
  // Prevents retroaward for old 8/8 players whose progress is only being reconciled.
  if (isNewWinTransition && progress >= 8) {
    try {
      // A4: no outer savepoint around obligation. awardNewYearFoundation writes durable obligation in main tx
      // and handles chest-delivery failure in its own savepoint (delivery can be retried idempotently).
      await awardNewYearFoundation(tx, {
        profileId,
        foundation: 'secret_hunter',
        now: new Date(),
        details: { distinctTrialsWon: progress, source: 'winter_trial_win' },
      });
    } catch (err) {
      // Keep core 8/8 achievement flow intact; NY campaign is optional/flagged.
      console.error('[ny2027] secret_hunter foundation award failed after confirmed 8/8 transition', { profileId, progress, err });
    }
  }

  return grants;
}
