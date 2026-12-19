import { projectWarehouseParts } from '@/public/trials/chaos/warehouse-pending.js';
import type { FootballAction } from '@/lib/repo/trials/football';
import type { GiftAction } from '@/lib/repo/trials/gift';
import type { PassengerAction } from '@/lib/repo/trials/passenger';

export type ModuleId = 'gift' | 'fan' | 'passenger' | 'manholeUltra';
export type ModuleAction = Exclude<FootballAction, { type: 'tick' }> | GiftAction | PassengerAction;

export type ModuleControlState = {
  index?: number;
  phase?: string;
  pairs?: string[];
  order?: string[];
  questions?: Array<{ kind?: string; opts?: { id: string }[]; choices?: { id: string }[] }>;
  deadline?: number;
  items?: Array<{ id: number; state: string; at: number; until: number; product?: string; defective?: boolean; order?: number | null }>;
  orders?: Array<{ id: number; state: string; at: number; until: number; filled: unknown[]; need?: string[] }>;
  log?: Array<{ action: string; item?: number; order?: number; chosen?: number | 'return' | 'defect'; ok: boolean }>;
  reviewAnswers?: Array<{ index: number; submitted: boolean }>;
  pending?: unknown;
  history?: unknown[];
};

export type ModuleScope = {
  attempt: string;
  phase: string;
  deadline?: number;
  state?: ModuleControlState;
};

type Intent = {
  id: number;
  scope: ModuleScope;
  action: ModuleAction;
  pairValue?: string;
  expected?: readonly string[];
};
type Refusal = 'phase' | 'deadline' | 'confirming' | 'invalid-selection' | 'already-sent' |
  'changed-attempt' | 'changed-phase' | 'changed-selection' | 'already-applied' |
  'item-unavailable' | 'order-closed' | 'order-incomplete';

function isFootball(id: ModuleId) { return id === 'fan' || id === 'manholeUltra'; }
function isConfirm(action: ModuleAction) {
  return action.type === 'pick' || action.type === 'submit' || action.type === 'claw-drop';
}

function inPhase(game: ModuleId, scope: ModuleScope, action: ModuleAction) {
  if (isFootball(game)) return scope.phase === 'question' && 'round' in action && action.round === scope.state?.index;
  if (game === 'gift') return scope.phase === 'play' && action.type === 'claw-drop';
  return scope.phase === 'play' && (action.type === 'place' || action.type === 'ship');
}

function draft(s: ModuleControlState | undefined, intents: readonly Intent[]) {
  const pairs = s?.pairs?.slice() ?? [];
  const order = s?.order?.slice() ?? [];
  for (const {action, pairValue} of intents) {
    if (action.type === 'pair' && pairValue !== undefined) {
      // An explicit choice, not a second toggle when a late read has already
      // observed the same choice. The only persisted actions are still the
      // original server-validated moves.
      if (pairValue) {
        const at = pairs.indexOf(pairValue);
        if (at >= 0) pairs[at] = '';
        pairs[action.row] = pairValue;
      } else if (pairs[action.row] === action.id) {
        pairs[action.row] = '';
      }
    } else if (action.type === 'order' && !order.includes(action.id)) {
      order.push(action.id);
    } else if (action.type === 'undo') {
      order.pop();
    }
  }
  return { pairs, order };
}

function unchanged(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

function warehouseEligibility(scope: ModuleScope, action: ModuleAction, at: number): Refusal | undefined {
  if (action.type !== 'place' && action.type !== 'ship') return;
  const state = scope.state;
  if (!state || typeof state.deadline !== 'number' || typeof scope.deadline !== 'number') return 'phase';
  const elapsed = at - (scope.deadline - state.deadline);
  if (action.type === 'place') {
    const item = state.items?.find((candidate) => candidate.id === action.item);
    if (!item || item.state !== 'waiting' || elapsed < item.at || elapsed >= item.until) return 'item-unavailable';
  }
  const orderId = action.type === 'ship' ? action.order : typeof action.to === 'number' ? action.to : null;
  if (orderId !== null) {
    const order = state.orders?.find((candidate) => candidate.id === orderId);
    if (!order || order.state !== 'open' || elapsed < order.at || elapsed >= order.until) return 'order-closed';
    // Whether the contents are *correct* is deliberately still a server
    // decision. An open but wrong destination must count as an in-game error.
    if (action.type === 'ship' && !order.filled.every(Boolean)) return 'order-incomplete';
  }
}
function valid(game: ModuleId, scope: ModuleScope | null, action: ModuleAction, at: number): Refusal | undefined {
  if (!scope || !inPhase(game, scope, action)) return 'phase';
  if (scope.deadline !== undefined && at >= scope.deadline) return 'deadline';
  if (game === 'passenger') return warehouseEligibility(scope, action, at);
}

export class MasterModuleInput {
  private sequence = 0;
  private waiting: Intent[] = [];
  private working: Intent | null = null;

  constructor(private readonly game: ModuleId) {}

  list() { return this.working ? [this.working, ...this.waiting] : this.waiting.slice(); }
  actions() { return this.list().map((entry) => entry.action); }
  get hasWaiting() { return this.waiting.length > 0; }

  project(scope: ModuleScope) {
    const intents = this.list().filter((entry) => entry.scope.attempt === scope.attempt && inPhase(this.game, scope, entry.action));
    return draft(scope.state, intents);
  }

  propose(scope: ModuleScope | null, action: ModuleAction, at: number):
    { intent: Intent; superseded?: Intent; netEmpty?: boolean } | { reason: Refusal } {
    const reason = valid(this.game, scope, action, at);
    const pending = this.list();
    let queuedFill = false;
    if (reason === 'order-incomplete' && action.type === 'ship' && scope?.state) {
      const { items = [], orders = [] } = scope.state;
      const order = orders.find(order => order.id === action.order);
      if (order?.need) {
        const preceding = pending.filter(entry => entry.scope.attempt === scope.attempt
          && entry.scope.deadline === scope.deadline).map(entry => entry.action);
        const parts = projectWarehouseParts({ items, orders: [order] }, preceding).get(order.id) ?? [];
        queuedFill = order.filled.every((value, index) => Boolean(value) || parts.includes(index));
      }
    }
    // Local admission can depend on pending fills; take() still rechecks the
    // authoritative order after those fills settle, before sending a ship.
    if (!scope || (reason && !queuedFill)) return { reason: reason ?? 'phase' };
    if (pending.some((entry) => entry.scope.attempt === scope.attempt
      && inPhase(this.game, scope, entry.action) && isConfirm(entry.action))) return { reason: 'confirming' };

    // Do not store a server snapshot in every intent. Phase, attempt, round
    // and deadline are enough to compare a retained intent with a later read.
    const intent: Intent = { id: ++this.sequence, scope: {
      attempt: scope.attempt, phase: scope.phase, deadline: scope.deadline,
      state: { index: scope.state?.index },
    }, action };

    if (isFootball(this.game)) {
      const current = this.project(scope);
      const q = scope.state?.questions?.[scope.state?.index ?? -1];
      if (action.type === 'pair') {
        if (q?.kind !== 'match' || !Number.isInteger(action.row) || action.row < 0 || action.row >= current.pairs.length
            || !q.choices?.some(({ id }) => id === action.id)) return { reason: 'invalid-selection' };
        intent.pairValue = current.pairs[action.row] === action.id ? '' : action.id;
        const earlier = this.waiting.at(-1);
        // Only coalesce two unsent alternatives of the same row if no
        // other row changes as a side effect. Never rewrite a sent command.
        if (earlier?.action.type === 'pair' && earlier.action.row === action.row &&
            earlier.scope.attempt === scope.attempt && earlier.scope.deadline === scope.deadline &&
            earlier.action.round === action.round) {
          const prefix = pending.slice(0, -1);
          const desired = draft(scope.state, [...pending, intent]).pairs;
          if (unchanged(desired, draft(scope.state, prefix).pairs)) {
            this.waiting.pop();
            return { intent, superseded: earlier, netEmpty: true };
          }
          if (unchanged(desired, draft(scope.state, [...prefix, intent]).pairs)) {
            this.waiting[this.waiting.length - 1] = intent;
            return { intent, superseded: earlier };
          }
        }
      } else if (action.type === 'order') {
        if (q?.kind !== 'order' || current.order.includes(action.id) ||
            !q.choices?.some(({ id }) => id === action.id)) return { reason: 'invalid-selection' };
      } else if (action.type === 'undo') {
        if (q?.kind !== 'order' || !current.order.length) return { reason: 'invalid-selection' };
        intent.expected = current.order;
      } else if (action.type === 'pick') {
        if (!q?.opts?.some(({ id }) => id === action.id)) return { reason: 'invalid-selection' };
      } else if (action.type === 'submit') {
        if (q?.kind === 'match' && current.pairs.length && current.pairs.every(Boolean)) intent.expected = current.pairs;
        else if (q?.kind === 'order' && current.order.length === 3) intent.expected = current.order;
        else return { reason: 'invalid-selection' };
      }
    } else if (action.type === 'place') {
      if (pending.some((entry) => entry.action.type === 'place' && entry.action.item === action.item)) return { reason: 'already-sent' };
    } else if (action.type === 'ship') {
      if (pending.some((entry) => entry.action.type === 'ship' && entry.action.order === action.order)) return { reason: 'already-sent' };
    }

    this.waiting.push(intent);
    return { intent };
  }

  take(scope: ModuleScope | null, at: number):
    | { intent: Intent }
    | { dropped: Intent; reason: Refusal }
    | null {
    if (this.working) return null;
    const intent = this.waiting.shift();
    if (!intent) return null;
    const { action } = intent;
    const discard = (reason: Refusal) => ({ dropped: intent, reason });
    if (!scope || scope.attempt !== intent.scope.attempt) return discard('changed-attempt');
    if (!inPhase(this.game, scope, action) || scope.deadline !== intent.scope.deadline) return discard('changed-phase');
    if (scope.deadline !== undefined && at >= scope.deadline) return discard('deadline');
    const warehouse = this.game === 'passenger' ? warehouseEligibility(scope, action, at) : undefined;
    if (warehouse) return discard(warehouse);
    const q = scope.state?.questions?.[scope.state?.index ?? -1];
    if (action.type === 'pair') {
      const current = scope.state?.pairs?.[action.row];
      if (intent.pairValue ? current === action.id : current !== action.id) return discard('already-applied');
    }
    if (action.type === 'order' && scope.state?.order?.includes(action.id)) return discard('already-applied');
    if (intent.expected) {
      const actual = (q?.kind === 'match' ? scope.state?.pairs : scope.state?.order) ?? [];
      if (!unchanged(actual, intent.expected)) return discard('changed-selection');
    }
    this.working = intent;
    return { intent };
  }

  settle(id: number) {
    if (this.working?.id === id) this.working = null;
  }

  discardWaiting() {
    const old = this.waiting;
    this.waiting = [];
    return old;
  }

  reset() {
    const old = this.list();
    this.waiting = [];
    this.working = null;
    return old;
  }
}

export function outcomeOfModuleInput(intent: Intent, before: ModuleScope | null, after: ModuleScope | null) {
  if (!after || after.attempt !== intent.scope.attempt) return 'attempt-changed';
  const { action } = intent;
  const state = after.state;
  if (!state) return 'phase-changed';
  if (action.type === 'place' || action.type === 'ship') {
    const entries = (state.log ?? []).slice(before?.state?.log?.length ?? 0);
    const entry = entries.find((entry) => action.type === 'place'
      ? entry.action === 'place' && entry.item === action.item && entry.chosen === action.to
      : entry.action === 'ship' && entry.order === action.order);
    return entry ? entry.ok ? 'applied' : 'recorded-game-error' : 'not-applied';
  }
  if (action.type === 'claw-drop') {
    return after.phase === 'pending' || (state.history?.length ?? 0) > (before?.state?.history?.length ?? 0) ? 'applied' : 'not-applied';
  }
  if (action.type === 'pick' || action.type === 'submit') {
    const round = state.reviewAnswers?.find((completed) => completed.index === action.round);
    return round ? round.submitted ? 'applied' : 'deadline' : 'not-applied';
  }
  if (state.index !== action.round || after.phase !== 'question') return 'phase-changed';
  if (action.type === 'pair') return state.pairs?.[action.row] === intent.pairValue ? 'applied' : 'not-applied';
  if (action.type === 'order') return state.order?.includes(action.id) ? 'applied' : 'not-applied';
  return intent.expected && unchanged(intent.expected.slice(0, -1), state.order ?? []) ? 'applied' : 'not-applied';
}

export function interpolatedServerTime(serverTime: number, received: number, now: number) {
  // A read may be delayed after commit. Do not add its entire RTT again.
  return serverTime + Math.max(0, now - received);
}
export function localTrialTime(time: number | undefined, received: number, now: number) {
  // For the claw a pending phase deadline is its settle time, not the end
  // of the round. The server already supplies elapsed time in each view.
  return Number.isFinite(time) ? Math.max(0, time! + now - received) : 0;
}
