import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt } from './attempt';
import { advanceGiftState, createGiftState, GIFT_MAX_PLAY_MS, viewGiftState, type GiftAction } from './gift';

const engine = {
  id: 'gift' as const,
  maxPlayMs: GIFT_MAX_PLAY_MS,
  createState: (seed: string) => createGiftState(seed),
  advance: (state: any, elapsedMs: number, action?: GiftAction) => advanceGiftState(state, elapsedMs, action),
  view: (state: any, playAt: number, now: number) => viewGiftState(state, playAt, now),
};

export function beginGiftAttempt(tx: TransactionSql, profileId: string) {
  return beginTrialAttempt(engine as any, tx, profileId);
}

export function actOnGiftAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: GiftAction) {
  return actOnTrialAttempt(engine as any, tx, profileId, attemptId, action);
}
