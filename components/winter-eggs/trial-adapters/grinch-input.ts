import { traceDirectTrialInput } from './input-trace';

type BoardItem = { id: string; color: string };
export type GrinchView =
  | { phase: 'countdown'; playAt: number }
  | { phase: 'study'; board: BoardItem[]; focus: string[]; deadlineAt: number }
  | { phase: 'recall'; question: { index: number; text: string; options: string[] }; deadlineAt: number }
  | { phase: 'done'; result: { won: boolean; reason: string; score: string } }
  | { phase: 'completed' }
  | { phase: 'cooldown'; availableAt: number };
export type GrinchData = { attemptId?: string; serverTime: number; trial: GrinchView; secretHunterRewardUnlocked?: boolean };
export type GrinchAnswer = { index: number; value: string };
const phaseIndex = (trial: GrinchView) => trial.phase === 'countdown' ? -2 : trial.phase === 'study' ? -1
  : trial.phase === 'recall' ? trial.question.index : 3;

/** One irreversible choice per question. A delayed edge read cannot rewind
 * the current question or repeat a submission. */
export function createGrinchInput({
  initial, now, call, apply, show, notice,
}: {
  initial: GrinchData & { attemptId: string };
  now: () => number;
  call: (answer?: GrinchAnswer) => Promise<GrinchData>;
  apply: (data: GrinchData) => void;
  show: (pending: GrinchAnswer | null) => void;
  notice: (message: 'lost' | 'recovered' | 'unconfirmed' | 'clear') => void;
}) {
  let state: GrinchData = initial;
  let disposed = false, writing = false, reading = false, needsRead = false, hidden = false;
  let revision = 0;
  const trace = (stage: Parameters<typeof traceDirectTrialInput>[0]['stage'], kind: string, reason?: string, seq = phaseIndex(state.trial)) =>
    traceDirectTrialInput({ trial: 'grinch', attemptId: initial.attemptId, phase: state.trial.phase, kind, stage, seq, reason });
  function accept(result: GrinchData) {
    if (result.attemptId !== initial.attemptId || result.serverTime < state.serverTime ||
      phaseIndex(result.trial) < phaseIndex(state.trial)) return false;
    state = result;
    apply(result);
    return true;
  }
  async function refresh(recovery = false) {
    if (disposed || hidden || reading || writing || state.trial.phase === 'done') return;
    const sentAtRevision = revision;
    reading = true;
    trace('request', 'poll');
    let rerun = false;
    try {
      const result = await call();
      if (disposed) return;
      trace('response', 'poll');
      if (sentAtRevision !== revision || writing) {
        trace('drop', 'poll', 'superseded-by-answer');
        rerun = needsRead && !writing;
        return;
      }
      if (!accept(result)) {
        trace('drop', 'poll', 'stale-question');
        return;
      }
      trace('apply', 'poll');
      needsRead = false;
      if (recovery) notice('recovered');
    } catch {
      if (!disposed && sentAtRevision === revision) {
        trace('drop', 'poll', 'read-failed');
        needsRead = true;
        notice('lost');
      }
    } finally {
      reading = false;
      if (rerun) void refresh(true);
    }
  }

  return {
    async send(answer: GrinchAnswer) {
      trace('intent', 'answer', undefined, answer.index);
      const phase = state.trial;
      const reason = disposed || hidden ? 'not-visible' : writing ? 'answer-pending'
        : needsRead ? 'reconciling' : phase.phase !== 'recall' || phase.question.index !== answer.index
          ? 'question-changed' : !phase.question.options.includes(answer.value) ? 'not-an-option'
            : now() >= phase.deadlineAt ? 'deadline' : undefined;
      if (reason) { trace('drop', 'answer', reason, answer.index); return; }
      revision++;
      writing = true;
      notice('clear');
      show(answer);
      trace('local', 'answer', undefined, answer.index);
      try {
        trace('request', 'answer', undefined, answer.index);
        const result = await call(answer);
        if (disposed) return;
        trace('response', 'answer', undefined, answer.index);
        if (!accept(result)) throw Error('Stale question');
        trace('apply', 'answer', undefined, answer.index);
        if (result.trial.phase === 'recall' && result.trial.question.index === answer.index) notice('unconfirmed');
      } catch {
        if (!disposed) {
          trace('drop', 'answer', 'uncertain-response', answer.index);
          needsRead = true;
          notice('lost');
        }
      } finally {
        writing = false;
        if (!disposed) {
          show(null);
          if (needsRead) void refresh(true);
        }
      }
    },
    refresh() { void refresh(needsRead); },
    setHidden(value: boolean) { hidden = value; if (!value) void refresh(needsRead); },
    dispose() { disposed = true; },
  };
}
