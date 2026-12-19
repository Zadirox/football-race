import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt } from './attempt';
import { advanceFootballState, createFootballState, FOOTBALL_MAX_PLAY_MS, viewFootballState, type FootballAction } from './football';

const engine = {
  id: 'manholeUltra' as const,
  maxPlayMs: FOOTBALL_MAX_PLAY_MS.manholeUltra,
  createState: (seed: string) => createFootballState('manholeUltra', seed),
  advance: (state: any, elapsedMs: number, action?: FootballAction) => advanceFootballState('manholeUltra', state, elapsedMs, action),
  view: (state: any, playAt: number, now: number) => viewFootballState('manholeUltra', state, playAt, now),
};

export function beginManholeUltraAttempt(tx: TransactionSql, profileId: string) {
  return beginTrialAttempt(engine as any, tx, profileId);
}

export function actOnManholeUltraAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: FootballAction) {
  return actOnTrialAttempt(engine as any, tx, profileId, attemptId, action);
}
