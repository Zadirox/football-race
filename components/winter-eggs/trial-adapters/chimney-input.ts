import { step, type ChimneyInput, type ChimneyState } from '@/lib/repo/trials/chimney-santa-master.mjs';
import { chimneyFrame, type ChimneySnapshot } from './protocol';
import { traceDirectTrialInput } from './input-trace';

type Board = Extract<ChimneySnapshot['trial'], { phase: 'board' }>;
type Move = ChimneyState['history'][number];

export function createChimneyInput({
  initial, now, paint, write, terminal, failed, attemptId, notice,
}: {
  initial: Board;
  now: () => number;
  paint: (frame: ReturnType<typeof chimneyFrame>) => void;
  write: (sequence: number, input?: ChimneyInput) => Promise<ChimneySnapshot>;
  terminal: (snapshot: ChimneySnapshot) => void;
  failed: () => void;
  attemptId?: string;
  notice?: (reason: 'unknown-undo' | 'stale-board' | 'tab-hidden') => void;
}) {
  let confirmed = initial;
  let unknownUndo = initial.canUndo;
  let knownHistory: Move[] = [];
  let running = false, disposed = false, failedWrite = false, paused = false, check = false, hidden = false;
  const queue: { input: ChimneyInput; expected: Board | null; history: Move[] }[] = [];
  let sent: (typeof queue)[number] | undefined;
  const board = () => queue.at(-1)?.expected ?? confirmed;
  const repaint = (b: Board, previous?: Board) => paint(chimneyFrame(b, previous));
  const trace = (stage: Parameters<typeof traceDirectTrialInput>[0]['stage'], kind: string, reason?: string) =>
    traceDirectTrialInput({ trial: 'chimneySanta', attemptId, phase: 'board', kind, stage, seq: confirmed.nextAction, reason });
  const equivalent = (a: Board, b: Board) => a.nextAction === b.nextAction &&
    a.selected === b.selected && a.moves === b.moves && a.undos === b.undos &&
    a.canUndo === b.canUndo && a.deadlineAt === b.deadlineAt &&
    a.positions.length === b.positions.length && a.positions.every((p, i) => p === b.positions[i]);

  async function drain() {
    if (disposed || failedWrite || running || hidden) return;
    if (now() >= confirmed.deadlineAt) {
      for (const item of queue.splice(0)) trace('drop', item.input.type, 'expired-before-send');
      check = true;
    }
    const job = queue[0];
    if (!job && !check) return;
    check = false;
    running = true;
    sent = job;
    const kind = job?.input.type ?? 'poll';
    trace('request', kind);
    try {
      const answer = await write(confirmed.nextAction, job?.input);
      if (disposed) return;
      trace('response', kind);
      if (answer.trial.phase !== 'board') {
        disposed = true;
        queue.length = 0;
        terminal(answer);
        return;
      }
      // A stale reply must never rewind the accepted sequence or the deadline.
      if (answer.trial.nextAction < confirmed.nextAction || answer.trial.deadlineAt !== confirmed.deadlineAt) {
        throw Error('Stale board');
      }
      const previous = confirmed;
      confirmed = answer.trial;
      if (job?.expected && equivalent(job.expected, confirmed)) {
        queue.shift();
        knownHistory = job.history;
      } else if (!job && equivalent(previous, confirmed)) {
        // A read begun before the gesture does not cancel optimistic moves
        // accumulated during that request, or rebuild the captured DOM node.
      } else {
        const discarded = queue.splice(0);
        for (const item of discarded) if (item !== job) trace('drop', item.input.type, 'server-board-changed');
        if (discarded.some(item => item !== job)) notice?.('stale-board');
        knownHistory = [];
        unknownUndo = confirmed.canUndo;
        repaint(confirmed);
      }
      trace('apply', kind);
      if (queue.length === 0) paused = false;
    } catch {
      if (disposed) return;
      failedWrite = true;
      for (const item of queue.splice(0)) trace('drop', item.input.type, 'requires-reconciliation');
      repaint(confirmed);
      failed();
    } finally { running = false; sent = undefined; }
    // A server snapshot can still be a live board when the conservative clock
    // reaches zero slightly early. A subsequent edge refresh will recheck it.
    if (queue.length || check) void drain();
  }

  return {
    send(input: ChimneyInput) {
      trace('intent', input.type);
      const reason = disposed || hidden ? 'not-visible' : failedWrite ? 'reconciling'
        : now() >= confirmed.deadlineAt ? 'deadline' : paused ? 'waiting-for-board' : undefined;
      if (reason) { trace('drop', input.type, reason); return; }
      const prior = board();
      const last = queue.at(-1);
      const history = [...(last?.history ?? knownHistory)];
      if (input.type === 'undo' && prior.canUndo && history.length === 0) {
        // The server intentionally doesn't expose an earlier undo stack.
        paused = true;
        queue.push({ input, expected: null, history });
        notice?.('unknown-undo');
        trace('local', input.type, 'await-board');
        void drain();
        return;
      }
      const state: ChimneyState = {
        parts: prior.parts, pos: [...prior.positions], selected: prior.selected, history,
        moves: prior.moves, undos: prior.undos, slide: null, deadline: Infinity, result: null,
        initialPos: [], moveLog: [], layout: 0, profile: 'classic',
      };
      if (!step(state, input, 0)) { trace('drop', input.type, 'no-legal-change'); return; }
      const expected = { ...prior, positions: state.pos, selected: state.selected, moves: state.moves,
        undos: state.undos, canUndo: state.history.length > 0 || unknownUndo, nextAction: prior.nextAction + 1 };
      queue.push({ input, expected, history: state.history });
      // Locally show the final slide, but only the server can end the attempt.
      paused = !!state.result;
      repaint(expected, prior);
      trace('local', input.type);
      void drain();
    },
    show() { repaint(confirmed); },
    refresh() { check = true; void drain(); },
    setHidden(value: boolean) {
      hidden = value;
      if (value) {
        const discarded = queue.splice(sent ? 1 : 0);
        for (const item of discarded) trace('drop', item.input.type, 'tab-hidden');
        if (discarded.length) {
          paused = false;
          repaint(sent?.expected ?? confirmed);
          notice?.('tab-hidden');
        }
      } else {
        check = true;
        void drain();
      }
    },
    dispose() { disposed = true; queue.length = 0; },
  };
}
