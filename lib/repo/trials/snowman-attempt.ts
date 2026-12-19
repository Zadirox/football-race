import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt } from './attempt';
import { advanceSnowmanState, createSnowmanState, SNOWMAN_MAX_PLAY_MS, viewSnowmanState, type SnowmanAction } from './snowman';

const engine = {
  id: 'snowman' as const,
  maxPlayMs: SNOWMAN_MAX_PLAY_MS,
  createState: createSnowmanState,
  advance: advanceSnowmanState,
  view: viewSnowmanState,
};

export function beginSnowmanAttempt(tx: TransactionSql, profileId: string) {
  return beginTrialAttempt(engine, tx, profileId);
}

export function actOnSnowmanAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: SnowmanAction) {
  return actOnTrialAttempt(engine, tx, profileId, attemptId, action);
}
