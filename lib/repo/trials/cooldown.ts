import type { Sql, TransactionSql } from 'postgres';
import { WINTER_TRIAL_COOLDOWN_MS, WINTER_TRIAL_VERSION } from '@/lib/game/winter-trials';
import { advanceGrinchState } from './grinch';
import { advanceSnowmanState } from './snowman';
import { advanceMagicCoreState } from './magic-core';
import { projectMagicCoreCooldown } from './magic-core-chances';
import { advanceChimneyState } from './chimney-santa';
import { advanceGiftState } from './gift';
import { advancePassengerState } from './passenger';
import { advanceFootballState } from './football';

// Each persisted state is private to its versioned engine. Tick the same engine
// as beginTrialAttempt, without passing game_state or seeds across the wire.
function project<State extends { result: { won: boolean; at: number } | null }>(
  advance: (state: State, elapsed: number) => boolean,
) {
  return (stored: unknown, elapsed: number) => {
    const state = stored as State;
    advance(state, elapsed);
    return state.result;
  };
}
const engines = {
  grinch: project(advanceGrinchState),
  snowman: project(advanceSnowmanState),
  magic: project(advanceMagicCoreState),
  chimneySanta: project(advanceChimneyState),
  gift: project((state: any, elapsed: number) => advanceGiftState(state, elapsed)),
  fan: project((state: any, elapsed: number) => advanceFootballState('fan', state, elapsed)),
  passenger: project((state: any, elapsed: number) => advancePassengerState(state, elapsed)),
  manholeUltra: project((state: any, elapsed: number) => advanceFootballState('manholeUltra', state, elapsed)),
};
export type LiveTrialId = keyof typeof engines;

// A closed tab may leave an active attempt past a phase deadline. Advance only
// the query's private copy. Only begin/play can persist results or grant wins.
export async function readTrialCooldown(sql: Sql | TransactionSql, player: string, id: LiveTrialId) {
  if (id === 'magic') return projectMagicCoreCooldown(sql, player);
  const [row] = await sql<{
    server_time: Date; finished_at: Date | null; play_at: Date; rules_version: string;
    game_state: unknown;
  }[]>`
    select clock_timestamp() as server_time, a.finished_at, a.play_at, a.rules_version, a.game_state
      from winter_trial_attempts a
      join winter_trial_discoveries d using (profile_id, trial_id)
     where a.profile_id = ${player} and a.trial_id = ${id}
       and a.status in ('active','expired','lost')
       and not exists (select 1 from winter_trial_wins w where w.profile_id = a.profile_id and w.trial_id = a.trial_id)
     order by a.started_at desc limit 1
  `;
  if (!row) return null;
  const serverTime = row.server_time.getTime();
  let finished = row.finished_at?.getTime();
  if (finished === undefined) {
    if (row.rules_version !== WINTER_TRIAL_VERSION) return null;
    const play = row.play_at.getTime();
    const result = engines[id](row.game_state, serverTime - play);
    if (!result || result.won) return null;
    finished = play + result.at;
  }
  const availableAt = finished + WINTER_TRIAL_COOLDOWN_MS;
  return availableAt > serverTime ? { serverTime, availableAt } : null;
}
