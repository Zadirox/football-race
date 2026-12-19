import type { MagicAction } from '@/lib/repo/trials/magic';
import type { MagicSnapshot } from './protocol';
import { traceDirectTrialInput } from './input-trace';

type Ring = Extract<MagicSnapshot['trial'], { phase: 'input' }>;
type Notice = 'lost' | 'recovered' | 'stale' | 'background';
type Job = { position: number; index: number };

/** Holds only player input for the current ring. Acknowledgements and all
 * correctness/advancement still come from the server with round + position. */
export function createMagicInput(options: {
  attemptId: string;
  initial: Ring;
  now: () => number;
  stamp: () => number;
  write: (action?: MagicAction) => Promise<MagicSnapshot>;
  show: (pending: readonly number[]) => void;
  apply: (data: MagicSnapshot, from: number, acceptedRune: number | null) => void;
  notice: (message: Notice) => void;
}) {
  const { initial, attemptId, now, stamp, write, show, apply, notice } = options;
  const ringLength = initial.ringLength ?? 0;
  let confirmed = initial.position;
  let live = true;
  let hidden = false;
  let check = false;
  let syncing = false;
  let ready = true;
  let inFlight: Job | undefined;
  const queue: Job[] = [];
  const trace = (stage: Parameters<typeof traceDirectTrialInput>[0]['stage'], seq = confirmed, kind = 'rune', reason?: string) =>
    traceDirectTrialInput({ trial: 'magic', attemptId, phase: 'input', kind, stage, seq, reason });
  const paint = () => show([...(inFlight ? [inFlight.index] : []), ...queue.map(job => job.index)]);
  const sameRing = (trial: MagicSnapshot['trial']): trial is Ring => trial.phase === 'input'
    && trial.round === initial.round && trial.deadlineAt === initial.deadlineAt;

  async function drain() {
    if (!live || syncing || hidden) return;
    if (now() >= initial.deadlineAt && queue.length) {
      for (const job of queue.splice(0)) trace('drop', job.position, 'rune', 'expired-before-send');
      paint();
      check = true;
    }
    if (!check && (!ready || !queue.length)) return;
    const recovering = !ready;
    const job = recovering ? undefined : queue.shift();
    check = false;
    inFlight = job;
    syncing = true;
    const kind = job ? 'rune' : 'poll';
    const from = stamp();
    trace('request', job?.position, kind);
    try {
      const data = await write(job && { round: initial.round, position: job.position, rune: job.index });
      if (!live) return;
      trace('response', job?.position, kind);
      if (!('attemptId' in data) || data.attemptId !== attemptId) throw Error('Different attempt');
      const trial = data.trial;
      const remains = sameRing(trial);
      if (remains && trial.position < confirmed) throw Error('Stale ring');
      const acceptedRune = job && (remains && trial.position === job.position + 1
        || trial.phase === 'prepare' && trial.round === initial.round + 1 && job.position + 1 === ringLength)
        ? job.index : null;
      const changed = remains && trial.position !== (job ? job.position + 1 : confirmed);
      if (!remains || changed) {
        for (const item of queue.splice(0)) trace('drop', item.position, 'rune', remains ? 'server-position' : 'round-ended');
      }
      if (recovering) notice('recovered');
      else if (changed) notice('stale');
      if (remains) confirmed = trial.position;
      else live = false;
      ready = true;
      inFlight = undefined;
      paint();
      trace('apply', job?.position, kind, changed ? 'server-position' : undefined);
      apply(data, from, acceptedRune);
    } catch {
      if (!live) return;
      trace('drop', job?.position, kind, 'uncertain-response');
      for (const item of queue.splice(0)) trace('drop', item.position, 'rune', 'requires-reconciliation');
      inFlight = undefined;
      paint();
      ready = false;
      notice('lost');
      // Exactly one read after an uncertain write. Never resend its rune.
      check = Boolean(job);
    } finally { syncing = false; }
    if (queue.length || check) void drain();
  }

  return {
    send(index: number) {
      const position = confirmed + (inFlight ? 1 : 0) + queue.length;
      trace('intent', position);
      const reason = !live || hidden ? 'not-visible' : !ready ? 'reconciling'
        : now() >= initial.deadlineAt ? 'deadline' : position >= ringLength ? 'ring-full'
          : !Number.isInteger(index) || index < 0 || index > 5 ? 'not-a-rune' : undefined;
      if (reason) { trace('drop', position, 'rune', reason); return; }
      queue.push({ position, index });
      paint();
      trace('local', position);
      void drain();
    },
    refresh() { check = true; void drain(); },
    setHidden(value: boolean) {
      hidden = value;
      if (value) {
        const discarded = queue.splice(0);
        for (const item of discarded) trace('drop', item.position, 'rune', 'tab-hidden');
        if (discarded.length) { paint(); notice('background'); }
      } else {
        check = true;
        void drain();
      }
    },
    dispose() { live = false; queue.length = 0; },
  };
}
