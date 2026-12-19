import { randomUUID } from 'node:crypto';
import type { JSONValue, TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { SECRET_HUNTER_ID, WINTER_TRIAL_COOLDOWN_MS, WINTER_TRIAL_COUNTDOWN_MS, WINTER_TRIAL_VERSION, type WinterTrialId } from '@/lib/game/winter-trials';
import { creditVerifiedTrialWin } from '@/lib/repo/winter-trial-progress';


type TrialState = JSONValue & { result: { at: number; won: boolean } | null };

export type TrialEngine<State extends TrialState, Action, View> = {
  id: WinterTrialId;
  maxPlayMs: number;
  createState: (seed: string) => State;
  advance: (state: State, elapsedMs: number, action?: Action) => boolean;
  view: (state: State, playAt: number, now: number) => View;
};

type TrialRow<State> = {
  id: string;
  profile_id: string;
  rules_version: string;
  play_at: Date;
  status: 'active' | 'won' | 'lost' | 'expired';
  game_state: State;
};

async function lockEligiblePlayer(tx: TransactionSql, profileId: string, trialId: WinterTrialId): Promise<void> {
  const [discovery] = await tx<{ id: string }[]>`
    select p.id
      from profiles p
      join winter_trial_discoveries d on d.profile_id = p.id and d.trial_id = ${trialId}
     where p.id = ${profileId} and p.role <> 'spectator'
     for update of p
  `;
  if (!discovery) throw new AppError('FORBIDDEN');
}

async function databaseTime(tx: TransactionSql): Promise<number> {
  const [clock] = await tx<{ now: Date }[]>`select clock_timestamp() as now`;
  return clock!.now.getTime();
}

async function trialWinCount(tx: TransactionSql, profileId: string): Promise<number> {
  const [total] = await tx<{ count: number }[]>`
    select count(*)::int as count from winter_trial_wins where profile_id = ${profileId}
  `;
  return total!.count;
}

async function updateAttempt<State extends TrialState, Action, View>(
  engine: TrialEngine<State, Action, View>,
  tx: TransactionSql,
  row: TrialRow<State>,
  now: number,
  action?: Action,
) {
  if (row.rules_version !== WINTER_TRIAL_VERSION) throw new AppError('CONFLICT');
  const state = row.game_state;
  const playAt = row.play_at.getTime();
  let secretHunterRewardUnlocked = false;
  if (row.status === 'active' && engine.advance(state, now - playAt, action)) {
    const status = state.result ? (state.result.won ? 'won' : 'lost') : 'active';
    const finishedAt = state.result ? new Date(playAt + state.result.at).toISOString() : null;
    await tx`
      update winter_trial_attempts
         set game_state = ${tx.json(state)},
             status = ${status},
             finished_at = ${finishedAt}::timestamptz
       where id = ${row.id}
    `;
    if (status === 'won') {
      const grants = await creditVerifiedTrialWin(tx, row.profile_id, row.id);
      secretHunterRewardUnlocked = grants.some(
        (grant) => grant.achievementId === SECRET_HUNTER_ID && grant.tier === 'diamond' && grant.reward.kind === 'cosmetic',
      );
    }
  }
  return {
    result: state.result,
    view: {
      attemptId: row.id,
      serverTime: now,
      trial: engine.view(state, playAt, now),
      ...(state.result ? { secretHunterProgress: await trialWinCount(tx, row.profile_id),
        ...(!state.result.won ? { cooldownAvailableAt: playAt + state.result.at + WINTER_TRIAL_COOLDOWN_MS } : {}) } : {}),
      ...(secretHunterRewardUnlocked ? { secretHunterRewardUnlocked: true as const } : {}),
    },
  };
}

export async function beginTrialAttempt<State extends TrialState, Action, View>(
  engine: TrialEngine<State, Action, View>,
  tx: TransactionSql,
  profileId: string,
) {
  await lockEligiblePlayer(tx, profileId, engine.id);
  const now = await databaseTime(tx);
  const [active] = await tx<TrialRow<State>[]>`
    select id, profile_id, rules_version, play_at, status, game_state
      from winter_trial_attempts
     where profile_id = ${profileId} and trial_id = ${engine.id} and status = 'active'
     for update
  `;
  if (active) {
    const current = await updateAttempt(engine, tx, active, now);
    if (!current.result || current.result.won) return current.view;
  }

  const [won] = await tx<{ won: boolean }[]>`
    select true as won from winter_trial_wins where profile_id = ${profileId} and trial_id = ${engine.id}
  `;
  if (won) return { serverTime: now, secretHunterProgress: await trialWinCount(tx, profileId), trial: { phase: 'completed' as const } };

  const [failure] = await tx<{ finished_at: Date }[]>`
    select finished_at from winter_trial_attempts
     where profile_id = ${profileId} and trial_id = ${engine.id} and status in ('lost', 'expired')
     order by finished_at desc
     limit 1
  `;
  const availableAt = failure ? failure.finished_at.getTime() + WINTER_TRIAL_COOLDOWN_MS : 0;
  if (availableAt > now) return { serverTime: now, secretHunterProgress: await trialWinCount(tx, profileId), trial: { phase: 'cooldown' as const, availableAt } };

  const seed = randomUUID();
  const state = engine.createState(seed);
  const playAt = now + WINTER_TRIAL_COUNTDOWN_MS;
  const [attempt] = await tx<{ id: string }[]>`
    insert into winter_trial_attempts (profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, game_state)
    values (
      ${profileId}, ${engine.id}, ${WINTER_TRIAL_VERSION}, ${seed}, ${new Date(now).toISOString()},
      ${new Date(playAt).toISOString()}, ${new Date(playAt + engine.maxPlayMs).toISOString()}, ${tx.json(state)}
    )
    returning id
  `;
  return { attemptId: attempt!.id, serverTime: now, trial: engine.view(state, playAt, now) };
}

export async function actOnTrialAttempt<State extends TrialState, Action, View>(
  engine: TrialEngine<State, Action, View>,
  tx: TransactionSql,
  profileId: string,
  attemptId: string,
  action?: Action,
) {
  await lockEligiblePlayer(tx, profileId, engine.id);
  const [attempt] = await tx<TrialRow<State>[]>`
    select id, profile_id, rules_version, play_at, status, game_state
      from winter_trial_attempts
     where id = ${attemptId} and profile_id = ${profileId} and trial_id = ${engine.id}
     for update
  `;
  if (!attempt) throw new AppError('NOT_FOUND');
  return (await updateAttempt(engine, tx, attempt, await databaseTime(tx), action)).view;
}
