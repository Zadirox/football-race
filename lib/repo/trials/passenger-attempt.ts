import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt } from './attempt';
import { advancePassengerState, createPassengerState, PASSENGER_MAX_PLAY_MS, viewPassengerState, type PassengerAction } from './passenger';

const engine = {
  id: 'passenger' as const,
  maxPlayMs: PASSENGER_MAX_PLAY_MS,
  createState: (seed: string) => createPassengerState(seed),
  advance: (state: any, elapsedMs: number, action?: PassengerAction) => advancePassengerState(state, elapsedMs, action),
  view: (state: any, playAt: number, now: number) => viewPassengerState(state, playAt, now),
};

export function beginPassengerAttempt(tx: TransactionSql, profileId: string) {
  return beginTrialAttempt(engine as any, tx, profileId);
}

export function actOnPassengerAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: PassengerAction) {
  return actOnTrialAttempt(engine as any, tx, profileId, attemptId, action);
}
