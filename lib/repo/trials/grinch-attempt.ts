import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt } from './attempt';
import { advanceGrinchState, createGrinchState, GRINCH_MAX_PLAY_MS, viewGrinchState } from './grinch';
import type { GrinchAction } from './grinch-master.mjs';

const engine = {
  id: 'grinch' as const,
  maxPlayMs: GRINCH_MAX_PLAY_MS,
  createState: createGrinchState,
  advance: advanceGrinchState,
  view: viewGrinchState,
};

export function beginGrinchAttempt(tx: TransactionSql, profileId: string) {
  return beginTrialAttempt(engine, tx, profileId);
}

export function actOnGrinchAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: GrinchAction) {
  return actOnTrialAttempt(engine, tx, profileId, attemptId, action);
}
