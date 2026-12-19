import { traceDirectTrialInput } from './input-trace';
import type { SnowmanAction } from '@/lib/repo/trials/snowman';
import { SNOWMAN_THROW_COOLDOWN_MS } from '@/lib/game/winter-trials';

type Target = { id: number; key: number; x: number; y: number; tone: number; endsAt: number; inFlight: boolean };
type Warning = { lane: number; impactAt: number; startsAt: number; source: number };
type Impact = { id: number; at: number; x: number; y: number };
export type SnowmanLocalShot = { id: number; x: number; y: number; lane: number; at: number };
type Flash = { kind: string; lane: number; at: number };
export type SnowmanArena = {
  phase: 'arena'; deadlineAt: number; readyAt: number; nextAction: number; lane: number;
  hits: number; required: number; strikes: number; maxStrikes: number;
  warning: Warning | null; flash: Flash | null; impact?: Impact | null; targets: Target[];
};
export type SnowmanView = SnowmanArena
  | { phase: 'countdown'; playAt: number }
  | { phase: 'done'; result: { won: boolean; reason: string; score: string }; review?: unknown }
  | { phase: 'completed' }
  | { phase: 'cooldown'; availableAt: number };
export type SnowmanData = { attemptId?: string; serverTime: number; trial: SnowmanView; secretHunterRewardUnlocked?: boolean };
export type SnowmanIntent = { type: 'move'; lane: number } | { type: 'throw'; id: number };
type Notice = 'lost' | 'recovered' | 'stale' | 'expired' | 'background';
export type SnowmanFeedback = { lane: number; readyAt: number; targets: readonly number[] };
type Job = { action: SnowmanIntent; at: number };

/** Match authority is isolated to the confirmed snapshot. Local lane and shot
 * indicators do not predict hits or award anything. */
export function createSnowmanInput({
  initial, now, call, apply, show, notice, wait, launch,
}: {
  initial: SnowmanData & { attemptId: string };
  now: () => number;
  call: (action?: SnowmanAction) => Promise<SnowmanData>;
  apply: (data: SnowmanData) => void;
  show: (feedback: SnowmanFeedback | null) => void;
  notice: (message: Notice) => void;
  launch?: (shot: SnowmanLocalShot) => void;
  wait: (callback: () => void, delay: number) => () => void;
}) {
  const queue: Job[] = [];
  let state: SnowmanData = initial;
  let running = false, disposed = false, check = false, hidden = false, ready = true;
  let inFlight: Job | undefined;
  let cancelWake: (() => void) | undefined;
  const arena = () => state.trial.phase === 'arena' ? state.trial : undefined;
  const trace = (stage: Parameters<typeof traceDirectTrialInput>[0]['stage'], kind: string, reason?: string, seq = arena()?.nextAction) =>
    traceDirectTrialInput({ trial: 'snowman', attemptId: initial.attemptId, phase: state.trial.phase, kind, stage, seq, reason });
  const outstanding = () => inFlight ? [inFlight, ...queue] : queue;
  const view = (trial: SnowmanArena): SnowmanFeedback => {
    let lane = trial.lane, readyAt = trial.readyAt;
    const targets: number[] = [];
    for (const { action, at } of outstanding()) {
      if (action.type === 'move') lane = action.lane;
      else { targets.push(action.id); readyAt = Math.max(readyAt, at + SNOWMAN_THROW_COOLDOWN_MS); }
    }
    return { lane, readyAt, targets };
  };
  function paint() {
    const trial = arena();
    show(trial ? view(trial) : null);
  }
  function discard(reason: string) {
    for (const job of queue.splice(0)) trace('drop', job.action.type, reason);
  }

  async function drain() {
    if (disposed || hidden || running) return;
    cancelWake?.(); cancelWake = undefined;
    const before = arena();
    let job = ready ? queue[0] : undefined;
    while (job) {
      const { action } = job, t = now();
      const target = action.type === 'throw' && before?.targets.find(item => item.id === action.id);
      if (!before || t >= before.deadlineAt || action.type === 'throw' && (!target || target.inFlight || target.endsAt <= t)) {
        queue.shift(); trace('drop', action.type, 'expired-before-send');
        notice('expired');
        paint();
        job = queue[0];
      } else if (action.type === 'throw' && t < before.readyAt) {
        cancelWake = wait(() => void drain(), Math.max(1, before.readyAt - t));
        return;
      } else break;
    }
    const recovering = !ready;
    if (!job && !check) return;
    check = false;
    inFlight = job && queue.shift();
    running = true;
    const sequence = before?.nextAction;
    const kind = job?.action.type ?? 'poll';
    trace('request', kind, undefined, sequence);
    try {
      const result = await call(job && sequence !== undefined ? { ...job.action, sequence } : undefined);
      if (disposed) return;
      trace('response', kind, undefined, sequence);
      const after = result.trial;
      if (result.attemptId !== initial.attemptId || result.serverTime < state.serverTime ||
        before && after.phase === 'arena' && (after.nextAction < before.nextAction || after.deadlineAt !== before.deadlineAt) ||
        state.trial.phase === 'done' && after.phase !== 'done') {
        throw Error('Stale attempt');
      }
      if (before && after.phase !== 'arena') {
        discard('round-ended');
      } else if (before && after.phase === 'arena' && (job ? after.nextAction !== before.nextAction + 1
        : after.nextAction !== before.nextAction)) {
        discard('server-sequence');
        notice('stale');
      } else if (job?.action.type === 'throw' && before && after.phase === 'arena' && after.readyAt <= before.readyAt) {
        trace('drop', kind, 'server-rejected', sequence);
        notice('expired');
      } else if (recovering) {
        notice('recovered');
      }
      state = result;
      apply(result);
      inFlight = undefined;
      paint();
      trace('apply', kind, undefined, sequence);
      ready = true;
    } catch {
      if (disposed) return;
      trace('drop', kind, 'uncertain-response', sequence);
      discard('requires-reconciliation');
      inFlight = undefined;
      paint();
      ready = false;
      notice('lost');
      check = !!job;
    } finally { running = false; }
    if (queue.length || check) void drain();
  }

  return {
    send(action: SnowmanIntent) {
      trace('intent', action.type);
      const t = now(), trial = arena();
      let reason: string | undefined;
      if (disposed || hidden) reason = 'not-visible';
      else if (!ready) reason = 'reconciling';
      else if (!trial || t >= trial.deadlineAt) reason = 'phase-deadline';
      if (!reason && trial) {
        const projected = view(trial);
        if (action.type === 'move') {
          if (action.lane < 0 || action.lane > 2 || !Number.isInteger(action.lane)) reason = 'no-such-lane';
          else if (action.lane === projected.lane) reason = 'same-lane';
        } else {
          const target = trial.targets.find(item => item.id === action.id);
          if (!target || target.endsAt <= t || target.inFlight || projected.targets.includes(action.id)) reason = 'not-an-available-target';
          else if (projected.readyAt > t) reason = 'shot-cooldown';
        }
      }
      if (reason) { trace('drop', action.type, reason); return; }
      const previous = queue.at(-1);
      if (action.type === 'move' && previous?.action.type === 'move') {
        queue.pop();
        trace('drop', 'move', 'superseded-lane');
      }
      queue.push({ action, at: t });
      // Only visually acknowledge an admitted gesture. No speculative collision,
      // score, life change, timer extension or successful-shot sound.
      if (action.type === 'throw' && trial) {
        const target = trial.targets.find(item => item.id === action.id);
        if (target) launch?.({ id: target.id, x: target.x, y: target.y, lane: view(trial).lane, at: t });
      }
      paint();
      trace('local', action.type);
      void drain();
    },
    refresh() { check = true; void drain(); },
    setHidden(value: boolean) {
      hidden = value;
      if (value) {
        cancelWake?.(); cancelWake = undefined;
        if (queue.length) {
          discard('tab-hidden'); paint(); notice('background');
        }
      } else {
        check = true;
        void drain();
      }
    },
    dispose() { disposed = true; queue.length = 0; cancelWake?.(); },
  };
}
