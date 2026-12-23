import { randomUUID } from 'node:crypto';
import type { JSONValue, TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { SECRET_HUNTER_ID, WINTER_TRIAL_COOLDOWN_MS, WINTER_TRIAL_COUNTDOWN_MS, WINTER_TRIAL_VERSION, type WinterTrialId } from '@/lib/game/winter-trials';
import { creditVerifiedTrialWin, reconcileWinterTrialProgress } from '@/lib/repo/winter-trial-progress';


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

async function creditWonAttemptIfNeeded(tx: TransactionSql, profileId: string, attemptId: string): Promise<boolean> {
  const grants = await creditVerifiedTrialWin(tx, profileId, attemptId);
  return grants.some(
    (grant) => grant.achievementId === SECRET_HUNTER_ID && grant.tier === 'diamond' && grant.reward.kind === 'cosmetic',
  );
}

async function finalizeWonAttemptAtomically(
  tx: TransactionSql,
  attemptId: string,
  profileId: string,
  gameState: JSONValue,
  finishedAtIso: string,
): Promise<boolean> {
  // Single-statement atomicity: mark attempt won + insert win row in one CTE.
  // Progress/reward reconciliation still runs in the same DB transaction after this.
  const rows = await tx<{ attempt_id: string; win_inserted: boolean }[]>`
    with finished as (
      update winter_trial_attempts
         set game_state = ${tx.json(gameState)},
             status = 'won',
             finished_at = ${finishedAtIso}::timestamptz
       where id = ${attemptId}
         and profile_id = ${profileId}
         and status = 'active'
       returning id, profile_id, trial_id, finished_at
    ), inserted_win as (
      insert into winter_trial_wins (profile_id, trial_id, attempt_id, won_at)
      select profile_id, trial_id, id, finished_at
        from finished
      on conflict (profile_id, trial_id) do nothing
      returning attempt_id
    )
    select f.id as attempt_id, (iw.attempt_id is not null) as win_inserted
      from finished f
      left join inserted_win iw on iw.attempt_id = f.id
  `;
  if (rows.length === 0) {
    // Either already finalized by a concurrent request or state precondition changed.
    const [existing] = await tx<{ status: string }[]>`
      select status from winter_trial_attempts where id = ${attemptId} and profile_id = ${profileId} for update
    `;
    if (!existing) throw new AppError('NOT_FOUND');
    if (existing.status === 'won') {
      return creditWonAttemptIfNeeded(tx, profileId, attemptId);
    }
    throw new AppError('CONFLICT_RETRY');
  }
  // Reconcile progress/reward in same transaction (idempotent, safe for concurrent/retry cases).
  return creditWonAttemptIfNeeded(tx, profileId, attemptId);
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
    if (status === 'won' && finishedAt) {
      secretHunterRewardUnlocked = await finalizeWonAttemptAtomically(tx, row.id, row.profile_id, state, finishedAt);
    } else {
      await tx`
        update winter_trial_attempts
           set game_state = ${tx.json(state)},
               status = ${status},
               finished_at = ${finishedAt}::timestamptz
         where id = ${row.id}
           and status = 'active'
      `;
    }
  } else if (row.status === 'won') {
    // Repair path: a won attempt must always have a matching winter_trial_wins row.
    // If the row is missing (e.g. interrupted crediting), repair idempotently on access.
    secretHunterRewardUnlocked = await creditWonAttemptIfNeeded(tx, row.profile_id, row.id);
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
  if (won) {
    // Idempotent reconcile: win exists but progress/achievement state may be missing.
    await reconcileWinterTrialProgress(tx, profileId);
    return { serverTime: now, secretHunterProgress: await trialWinCount(tx, profileId), trial: { phase: 'completed' as const } };
  }

  // Repair path: orphaned won attempt (status=won) without winter_trial_wins row.
  // This can happen if crediting was interrupted after attempt finalization.
  const [orphanWon] = await tx<TrialRow<State>[]>`
    select id, profile_id, rules_version, play_at, status, game_state
      from winter_trial_attempts
     where profile_id = ${profileId} and trial_id = ${engine.id} and status = 'won'
     order by finished_at desc nulls last
     limit 1
     for update
  `;
  if (orphanWon) {
    await creditWonAttemptIfNeeded(tx, orphanWon.profile_id, orphanWon.id);
    return { serverTime: now, secretHunterProgress: await trialWinCount(tx, profileId), trial: { phase: 'completed' as const } };
  }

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

/** Safe void for a technically interrupted demo (no input yet). No reward, no cooldown. */
export async function voidInterruptedDemoAttempt<State extends TrialState, Action, View>(
  engine: TrialEngine<State, Action, View>,
  tx: TransactionSql,
  profileId: string,
  attemptId: string,
) {
  await lockEligiblePlayer(tx, profileId, engine.id);
  const now = await databaseTime(tx);
  const [row] = await tx<TrialRow<State>[]>`
    select id, profile_id, rules_version, play_at, status, game_state
      from winter_trial_attempts
     where id = ${attemptId} and profile_id = ${profileId} and trial_id = ${engine.id}
     for update
  `;
  if (!row) throw new AppError('NOT_FOUND');
  if (row.status !== 'active') return (await beginTrialAttempt(engine, tx, profileId));

  const playAt = row.play_at.getTime() + WINTER_TRIAL_COUNTDOWN_MS;
  const elapsed = Math.max(0, Math.min(now - playAt, engine.maxPlayMs));
  // Advance to current time to know real phase; do not apply user action.
  const state = row.game_state;
  engine.advance(state, elapsed);
  const view = engine.view(state, playAt, now) as any;
  const phase = (view as { phase?: string })?.phase;
  const demoPhase = phase === 'prepare' || phase === 'show' || phase === 'gap';
  const inputNotStarted = phase === 'input' && Number((view as { position?: number }).position ?? 0) === 0 && Number((view as { entered?: number }).entered ?? 0) === 0;
  if (!demoPhase && !inputNotStarted) {
    // Not safe to void (already in progress/result) - return current authoritative view.
    return (await updateAttempt(engine, tx, row, now)).view;
  }

  // Technical demo interruption: remove the active attempt so player can start again
  // without cooldown/loss. Safe because no input was made and no result was awarded.
  await tx`
    delete from winter_trial_attempts
     where id = ${row.id} and status = 'active'
  `;
  return { serverTime: now, secretHunterProgress: await trialWinCount(tx, profileId), trial: { phase: 'cooldown' as const, availableAt: 0 } };
}
