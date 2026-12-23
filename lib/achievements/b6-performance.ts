import type { TransactionSql } from 'postgres';
import { db } from '@/lib/db';

type DbClient = ReturnType<typeof db>;
import { hasDatabase, serverEnv } from '@/lib/env';
import { recordAchievementProgressInTransaction } from '@/lib/repo/achievements';

export type B6ConfirmedSlotEvent = {
  profileId: string;
  seasonId: string | null;
  matchId: string;
  matchdayId?: string | null;
  slotId: string;
  slot: 'GK' | 'OF1' | 'OF2';
  /** Confirmed final multiplier from performance evaluation (x0/x1/x1.5/x2). */
  multiplier: number;
  /** Match kickoff/order timestamp for deterministic streak ordering. */
  matchAt: string;
  /** Finalization timestamp; used for no-retroactive boundary guard. */
  finalizedAt: string;
  /** Source idempotency key (evaluation id / slot+match+rules). */
  sourceEventKey: string;
};

export type B6MatchEvent = {
  matchId: string;
  matchAt: string;
  slots: B6ConfirmedSlotEvent[];
};

export type B6PerformanceProgress = {
  x15PlusSlots: number;
  x2Slots: number;
  hotHandBestStreak: number;
  preciseChoicePct20: number;
  teamBalanceMatches: number;
  consideredSlotEvents: number;
  consideredMatches: number;
};

function isFiniteMultiplier(v: number): boolean {
  return v === 0 || v === 1 || v === 1.5 || v === 2;
}

/** Only confirmed final slot events. Caller must pass already-confirmed rows. */
export function normalizeB6Events(events: B6ConfirmedSlotEvent[]): B6ConfirmedSlotEvent[] {
  const byKey = new Map<string, B6ConfirmedSlotEvent>();
  for (const e of events) {
    if (!e.profileId || !e.matchId || !e.slotId || !e.sourceEventKey) continue;
    if (!isFiniteMultiplier(e.multiplier)) continue;
    if (!Number.isFinite(Date.parse(e.matchAt)) || !Number.isFinite(Date.parse(e.finalizedAt))) continue;
    // dedupe by source event key (idempotent / adjustment-safe)
    if (!byKey.has(e.sourceEventKey)) byKey.set(e.sourceEventKey, e);
  }
  return Array.from(byKey.values()).sort((a, b) => {
    const ta = Date.parse(a.matchAt); const tb = Date.parse(b.matchAt);
    if (ta !== tb) return ta - tb;
    if (a.matchId !== b.matchId) return a.matchId.localeCompare(b.matchId);
    return a.slot.localeCompare(b.slot);
  });
}

export function groupB6EventsByMatch(events: B6ConfirmedSlotEvent[]): B6MatchEvent[] {
  const map = new Map<string, B6MatchEvent>();
  for (const e of normalizeB6Events(events)) {
    const m = map.get(e.matchId) ?? { matchId: e.matchId, matchAt: e.matchAt, slots: [] };
    m.slots.push(e);
    if (Date.parse(e.matchAt) < Date.parse(m.matchAt)) m.matchAt = e.matchAt;
    map.set(e.matchId, m);
  }
  return Array.from(map.values()).sort((a, b) => Date.parse(a.matchAt) - Date.parse(b.matchAt) || a.matchId.localeCompare(b.matchId));
}

export type B6ProgressOptions = {
  /** Safety: if an earlier lineup match is not finalized yet, do not award hot-hand streak. */
  pendingEarlierMatchBlocksHotHand?: boolean;
};

export function computeB6PerformanceProgress(events: B6ConfirmedSlotEvent[], options: B6ProgressOptions = {}): B6PerformanceProgress {
  const normalized = normalizeB6Events(events);
  const matches = groupB6EventsByMatch(normalized);

  const x15PlusSlots = normalized.filter((e) => e.multiplier >= 1.5).length;
  const x2Slots = normalized.filter((e) => e.multiplier >= 2.0).length;

  // Team balance: all 3 lineup slots confirmed and each >= x1.
  let teamBalanceMatches = 0;
  for (const m of matches) {
    const bySlot = new Map<string, B6ConfirmedSlotEvent>();
    for (const s of m.slots) bySlot.set(s.slot, s);
    const allThree = bySlot.has('GK') && bySlot.has('OF1') && bySlot.has('OF2');
    if (!allThree) continue;
    const ok = ['GK', 'OF1', 'OF2'].every((slot) => (bySlot.get(slot)?.multiplier ?? -1) >= 1.0);
    if (ok) teamBalanceMatches += 1;
  }

  // Precise choice: % of successful slots (multiplier >= 1.0) in sliding window of last 20 finalized slots.
  // Safety: do not award until a full window of 20 confirmed finalized slots exists.
  const window = normalized.slice(-20);
  const successInWindow = window.filter((e) => e.multiplier >= 1.0).length;
  const preciseChoicePct20 = window.length < 20 ? 0 : Math.round((successInWindow / window.length) * 100);

  // Hot hand (option B, agreed by owner):
  // - missed match (no confirmed finalized slots for user) does NOT break streak
  // - confirmed match where user set lineup but no slot got >=1.5 BREAKS streak
  // - confirmed match where at least one slot got >=1.5 increments streak
  // - unknown/preliminary/quarantine are excluded from input => do not break/increment
  // - season boundary: caller should pass events within one season scope when needed; for global lifetime we keep
  //   season boundary as break by default only if caller marks boundary. Here we use match ordering and
  //   break only on confirmed unsuccessful matches. (Season-boundary handling is documented.)
  let streak = 0;
  let best = 0;
  let prevSeasonId: string | null = null;
  for (const m of matches) {
    if (m.slots.length === 0) continue; // missed/no confirmed slots => no break (B)
    const seasonId = m.slots[0]?.seasonId ?? null;
    if (prevSeasonId !== null && seasonId !== null && seasonId !== prevSeasonId) {
      // season boundary breaks streak (safety default)
      streak = 0;
    }
    prevSeasonId = seasonId ?? prevSeasonId;
    const hasHot = m.slots.some((s) => s.multiplier >= 1.5);
    if (hasHot) {
      streak += 1;
      if (streak > best) best = streak;
    } else {
      // confirmed lineup present, but no x1.5+ => break
      streak = 0;
    }
  }

  const hotHandBestStreak = options.pendingEarlierMatchBlocksHotHand ? 0 : best;

  return {
    x15PlusSlots,
    x2Slots,
    hotHandBestStreak,
    preciseChoicePct20,
    teamBalanceMatches,
    consideredSlotEvents: normalized.length,
    consideredMatches: matches.length,
  };
}

export type RecordB6Result = {
  recorded: boolean;
  reason?: string;
  progress?: B6PerformanceProgress;
  grantedCount: number;
};

/**
 * Records B6 achievement progress from an explicit set of CONFIRMED FINAL slot events.
 *
 * Safety:
 * - no-op unless achievementsEnabled and DB are available
 * - no-op unless bonus2 performance achievements activation flag is enabled
 * - caller must pass only confirmed final events (resolved/finalizable, not pending/manual/quarantine)
 * - idempotent by sourceEventKey dedupe + absolute progress + unique grant constraint
 * - no retroactive awards: caller must filter by activation boundary
 */
export async function recordB6PerformanceAchievementsSafe(input: {
  profileId: string;
  seasonId?: string | null;
  events: B6ConfirmedSlotEvent[];
  activationBoundaryIso?: string | null;
  pendingEarlierMatchBlocksHotHand?: boolean;
  sql?: DbClient;
  transaction?: TransactionSql;
}): Promise<RecordB6Result> {
  if (!hasDatabase() || !serverEnv().achievementsEnabled) return { recorded: false, reason: 'disabled_or_no_db', grantedCount: 0 };
  // Separate activation gate: no real rewards before explicit production permission.
  if (process.env.BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED !== 'true') {
    return { recorded: false, reason: 'bonus2_performance_achievements_disabled', grantedCount: 0 };
  }

  const boundaryMs = input.activationBoundaryIso ? Date.parse(input.activationBoundaryIso) : NaN;
  const filtered = normalizeB6Events(input.events.filter((e) => {
    if (e.profileId !== input.profileId) return false;
    if (!Number.isFinite(boundaryMs)) return false; // no boundary => no retroactive / no activation
    const t = Date.parse(e.finalizedAt);
    return Number.isFinite(t) && t >= boundaryMs;
  }));
  if (filtered.length === 0) return { recorded: false, reason: 'no_confirmed_events_after_boundary', grantedCount: 0 };

  const progress = computeB6PerformanceProgress(filtered, { pendingEarlierMatchBlocksHotHand: input.pendingEarlierMatchBlocksHotHand });

  const seasonId = input.seasonId ?? null;

  const metrics: Array<{ metric: string; value: number }> = [
    { metric: 'b6_confirmed_x15_plus_slots', value: progress.x15PlusSlots },
    { metric: 'b6_confirmed_x2_slots', value: progress.x2Slots },
    { metric: 'b6_hot_hand_streak', value: progress.hotHandBestStreak },
    { metric: 'b6_precise_choice_pct20', value: progress.preciseChoicePct20 },
    { metric: 'b6_team_balance_matches', value: progress.teamBalanceMatches },
  ];

  // One bounded write set. Do not reconcile unrelated pre-activation rewards.
  const record = async (tx:TransactionSql) => {
    let count = 0;
    for (const { metric, value } of metrics) {
      const grants = await recordAchievementProgressInTransaction(tx, {
        profileId: input.profileId, seasonId, metric, value, absolute: true,
      });
      count += grants.length;
    }
    return count;
  };
  const grantedCount = input.transaction ? await record(input.transaction) : await (input.sql??db()).begin(record);
  return { recorded: true, progress, grantedCount };
}
