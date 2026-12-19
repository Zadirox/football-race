import type { TransactionSql } from 'postgres';
import { actOnTrialAttempt, beginTrialAttempt } from './attempt';
import { advanceFootballState, createFootballState, FOOTBALL_MAX_PLAY_MS, viewFootballState, type FootballAction } from './football';
import { WINTER_TRIAL_VERSION } from '@/lib/game/winter-trials';

const engine = {
  id: 'fan' as const,
  maxPlayMs: FOOTBALL_MAX_PLAY_MS.fan,
  createState: (seed: string) => createFootballState('fan', seed),
  advance: (state: any, elapsedMs: number, action?: FootballAction) => advanceFootballState('fan', state, elapsedMs, action),
  view: (state: any, playAt: number, now: number) => viewFootballState('fan', state, playAt, now),
};

export async function beginFanAttempt(tx: TransactionSql, profileId: string) {
  const snapshot = await beginTrialAttempt(engine as any, tx, profileId);
  const trial = snapshot.trial as { phase?: unknown };
  const phase = trial.phase;
  if (phase !== 'completed' && phase !== 'cooldown') return snapshot;
  // Read only: reopening a terminal attempt does not call the verifier or
  // replay awards. Old rules/archives without a compatible review stay opaque.
  const [previous] = await tx<{ play_at: Date; game_state: Parameters<typeof viewFootballState>[1] }[]>`
    select play_at, game_state from winter_trial_attempts
      where profile_id = ${profileId} and trial_id = 'fan' and rules_version = ${WINTER_TRIAL_VERSION}
        and (case when ${phase === 'completed'} then status = 'won' else status in ('lost','expired') end)
      order by finished_at desc limit 1
  `;
  if (!previous?.game_state?.result) return snapshot;
  const old = viewFootballState('fan', previous.game_state, previous.play_at.getTime(), snapshot.serverTime);
  if (old.phase !== 'done' || !('review' in old) || !old.review) return snapshot;
  return { ...snapshot, lastReview: old.review };
}

export function actOnFanAttempt(tx: TransactionSql, profileId: string, attemptId: string, action?: FootballAction) {
  return actOnTrialAttempt(engine as any, tx, profileId, attemptId, action);
}
