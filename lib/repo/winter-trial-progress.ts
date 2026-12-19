import type { TransactionSql } from 'postgres';
import { SECRET_HUNTER_METRIC } from '@/lib/game/winter-trials';
import { recordAchievementProgressInTransaction } from '@/lib/repo/achievements';
import { awardNewYearFoundation } from '@/lib/repo/new-year-2027';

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
  if (!win) return [];

  const [total] = await tx<{ progress: number }[]>`
    select count(*)::int as progress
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
  // Only on a NEW confirmed win transition (this function returns early when no new win row was inserted).
  // This prevents retroaward for old 8/8.
  if (progress >= 8) {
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
