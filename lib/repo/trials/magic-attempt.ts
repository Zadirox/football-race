import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt, voidInterruptedDemoAttempt, readTripleMagicAttemptStatus } from './attempt';
import { advanceMagicCoreState, createMagicCoreState, MAGIC_CORE_MAX_PLAY_MS, viewMagicCoreState, type MagicCoreAction } from './magic-core';
import { MAGIC_CORE_ATTEMPT_VERSION, magicCoreChancesAt } from './magic-core-chances';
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

// ART-11: new engine uses its own rules_version; legacy snapshots cannot be
// interpreted as the new game's state, even if an old client knows attemptId.

const coreEngine = {
  id: 'magic' as const,
  maxPlayMs: MAGIC_CORE_MAX_PLAY_MS,
  rulesVersion: MAGIC_CORE_ATTEMPT_VERSION,
  retirePriorActive: true,
  createState: createMagicCoreState,
  advance: advanceMagicCoreState,
  view: viewMagicCoreState,
};

async function withChances<T extends { serverTime: number; attemptId?: string }>(tx: TransactionSql, profileId: string, data: T) {
  let chances = await magicCoreChancesAt(tx, profileId, data.serverTime);
  // A stale terminal retry from another tab must not expose a new attempt's
  // expired status as still active. Reconcile only that exceptional case.
  if (data.attemptId && chances.activeAttemptId && data.attemptId !== chances.activeAttemptId) {
    chances = await readTripleMagicAttemptStatus(coreEngine, tx, profileId);
  }
  return { ...data, chances };
}

export async function beginMagicCoreAttempt(tx: TransactionSql, profileId: string) {
  return withChances(tx, profileId, await beginTrialAttempt(coreEngine, tx, profileId));
}

export async function actOnMagicCoreAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: MagicCoreAction, receivedMono?: number) {
  return withChances(tx, profileId, await actOnTrialAttempt(coreEngine, tx, profileId, attemptId, action, receivedMono));
}

export function readMagicCoreChanceStatus(tx: TransactionSql, profileId: string) {
  return readTripleMagicAttemptStatus(coreEngine, tx, profileId);
}
