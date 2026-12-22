import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt } from './attempt';
import { advanceSnowmanState, createSnowmanState, isLegacySnowmanState, SNOWMAN_MAX_PLAY_MS, viewSnowmanState, type SnowmanAction } from './snowman';

const engine = {
  id: 'snowman' as const,
  maxPlayMs: SNOWMAN_MAX_PLAY_MS,
  createState: createSnowmanState,
  advance: advanceSnowmanState,
  view: viewSnowmanState,
};

async function discardLegacyActiveAttempt(tx: TransactionSql, profileId: string) {
  // Old dodge-mechanic attempts are incompatible with 047.5 shootout state.
  // Delete only ACTIVE (not won/lost, no reward row) attempts; player can start fresh.
  await tx`
    delete from winter_trial_attempts
     where profile_id = ${profileId}
       and trial_id = 'snowman'
       and status = 'active'
       and (game_state ? 'lane' or game_state ? 'attackIndex' or game_state ? 'shots')
  `;
}

async function discardLegacyAttemptById(tx: TransactionSql, profileId: string, attemptId: string) {
  await tx`
    delete from winter_trial_attempts
     where id = ${attemptId}
       and profile_id = ${profileId}
       and trial_id = 'snowman'
       and status = 'active'
       and (game_state ? 'lane' or game_state ? 'attackIndex' or game_state ? 'shots')
  `;
}

export async function beginSnowmanAttempt(tx: TransactionSql, profileId: string) {
  await discardLegacyActiveAttempt(tx, profileId);
  return beginTrialAttempt(engine, tx, profileId);
}

export async function actOnSnowmanAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: SnowmanAction) {
  await discardLegacyAttemptById(tx, profileId, attemptId);
  // If legacy was deleted above, shared layer will throw NOT_FOUND; client restarts via begin.
  return actOnTrialAttempt(engine, tx, profileId, attemptId, action);
}

export { isLegacySnowmanState };
