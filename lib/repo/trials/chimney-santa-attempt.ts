import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt } from './attempt';
import { advanceChimneyState, createChimneyState, CHIMNEY_MAX_PLAY_MS, viewChimneyState, type ChimneyAction } from './chimney-santa';

const engine = {
  id: 'chimneySanta' as const,
  maxPlayMs: CHIMNEY_MAX_PLAY_MS,
  createState: createChimneyState,
  advance: advanceChimneyState,
  view: viewChimneyState,
};

export function beginChimneyAttempt(tx: TransactionSql, profileId: string) {
  return beginTrialAttempt(engine, tx, profileId);
}

export function actOnChimneyAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: ChimneyAction) {
  return actOnTrialAttempt(engine, tx, profileId, attemptId, action);
}
