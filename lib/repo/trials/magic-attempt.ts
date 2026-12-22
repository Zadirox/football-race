import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt, voidInterruptedDemoAttempt } from './attempt';
import { advanceMagicState, createMagicState, MAGIC_MAX_PLAY_MS, viewMagicState, type MagicAction } from './magic';

const engine = {
  id: 'magic' as const,
  maxPlayMs: MAGIC_MAX_PLAY_MS,
  createState: createMagicState,
  advance: advanceMagicState,
  view: viewMagicState,
};

export function beginMagicAttempt(tx: TransactionSql, profileId: string) {
  return beginTrialAttempt(engine, tx, profileId);
}

export function actOnMagicAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: MagicAction) {
  return actOnTrialAttempt(engine, tx, profileId, attemptId, action);
}

export function voidInterruptedMagicDemoAttempt(tx: TransactionSql, profileId: string, attemptId: string) {
  return voidInterruptedDemoAttempt(engine, tx, profileId, attemptId);
}
