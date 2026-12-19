import { seeded } from './grinch-master.mjs';
import { review, start, step, type SnowmanInput, type SnowmanState } from './snowman-master.mjs';

const SETTINGS = { round: 35_000, hits: 24, strikes: 3, precision: true };
export const SNOWMAN_MAX_PLAY_MS = SETTINGS.round;

type AttemptState = SnowmanState & { nextAction: number };
export type SnowmanAction = SnowmanInput & { sequence: number };

export function createSnowmanState(seed: string): AttemptState {
  return { ...start(seeded(seed + ':snowman'), SETTINGS), nextAction: 0 };
}

export function advanceSnowmanState(state: AttemptState, elapsedMs: number, action?: SnowmanAction): boolean {
  if (elapsedMs < 0 || state.result) return false;
  const advanced = step(state, { type: 'tick' }, elapsedMs);
  if (!action || state.result || action.sequence !== state.nextAction) return advanced;
  step(state, action, elapsedMs);
  state.nextAction++;
  return true;
}

export function viewSnowmanState(state: AttemptState, playAt: number, now: number) {
  if (now < playAt) return { phase: 'countdown' as const, playAt };
  if (state.result) return { phase: 'done' as const, result: state.result, review: review(state) };
  const time = Math.max(state.lastTime, now - playAt);
  const impactTarget = state.impact && state.targets.find(target => target.id === state.impact?.id);
  return {
    phase: 'arena' as const,
    deadlineAt: playAt + state.duration,
    readyAt: playAt + state.readyAt,
    nextAction: state.nextAction,
    lane: state.lane,
    hits: state.hits,
    required: state.required,
    strikes: state.strikes,
    maxStrikes: state.maxStrikes,
    warning: state.warning && {
      lane: state.warning.target, impactAt: playAt + state.warning.at,
      startsAt: playAt + state.warning.warn, source: state.warning.source,
    },
    impact: state.impact && impactTarget && time - state.impact.at < 850 ? {
      id: impactTarget.id, at: playAt + state.impact.at, x: impactTarget.x, y: impactTarget.y,
    } : null,
    flash: state.flash && { kind: state.flash.kind, lane: state.flash.target, at: playAt + state.flash.at },
    targets: state.targets.flatMap((target) => {
      const inFlight = state.shots.some((shot) => !shot.done && shot.id === target.id);
      if (target.begins > time || (target.ends <= time && !inFlight) || state.hitIds.includes(target.id)) return [];
      return [{
        id: target.id, key: target.key, x: target.x, y: target.y, tone: target.tone,
        endsAt: playAt + target.ends, inFlight,
      }];
    }),
  };
}
