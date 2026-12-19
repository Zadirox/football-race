import { TRIUMPH_CHEST_CONFIG, type TriumphChestLevel } from './triumph-chests';

export type EarnedChestRightInput = {
  key: string;
  direction: string;
  baseLevel: TriumphChestLevel;
  earnedAt: Date;
  priority: number; // lower = higher priority within same earnedAt
};

export type PlannedChestAvailability = {
  key: string;
  direction: string;
  baseLevel: TriumphChestLevel;
  finalLevel: TriumphChestLevel;
  earnedAt: Date;
  availableAt: Date;
};

export type QueuePlanningResult = {
  available: PlannedChestAvailability[];
  blockedByDirectionCooldown: string[];
  blockedByGlobalWindow: string[];
};

type DirectionState = { lastAvailableAt: Date | null; pending: EarnedChestRightInput[] };

function cmp(a: EarnedChestRightInput, b: EarnedChestRightInput) {
  const t = a.earnedAt.getTime() - b.earnedAt.getTime();
  if (t !== 0) return t;
  if (a.priority !== b.priority) return a.priority - b.priority;
  return a.key.localeCompare(b.key);
}

function canUseGlobalWindow(globalAvailableAt: Date[], candidate: Date): boolean {
  const { globalWindowMs, globalWindowMax } = TRIUMPH_CHEST_CONFIG.queue;
  const windowStart = candidate.getTime() - globalWindowMs;
  // (now-30d, now] => include boundary at start+ms? Spec states "(now-30 суток, now]" so boundary at windowStart is excluded.
  const inWindow = globalAvailableAt.filter((d) => d.getTime() > windowStart && d.getTime() <= candidate.getTime());
  return inWindow.length < globalWindowMax;
}

function nextGlobalSlot(globalAvailableAt: Date[]): Date | null {
  const { globalWindowMs, globalWindowMax } = TRIUMPH_CHEST_CONFIG.queue;
  if (globalAvailableAt.length < globalWindowMax) return null;
  const sorted = [...globalAvailableAt].sort((a, b) => a.getTime() - b.getTime());
  const oldestInWindow = sorted[sorted.length - globalWindowMax];
  if (!oldestInWindow) return null;
  // Boundary is (now-30d, now], so the slot at exactly oldest+30d is allowed.
  return new Date(oldestInWindow.getTime() + globalWindowMs);
}

export function planExtraChestAvailability(input: {
  rights: EarnedChestRightInput[];
  now: Date;
  existingDirectionAvailability?: Record<string, Date | null | undefined>;
  existingGlobalAvailability?: Date[]; // already issued extra chests (available_at) relevant to window
}): QueuePlanningResult {
  const { directionCooldownMs, globalMinGapMs } = TRIUMPH_CHEST_CONFIG.queue;
  const byDirection = new Map<string, DirectionState>();
  for (const right of input.rights) {
    const state = byDirection.get(right.direction) ?? {
      lastAvailableAt: input.existingDirectionAvailability?.[right.direction] ?? null,
      pending: [],
    };
    state.pending.push(right);
    byDirection.set(right.direction, state);
  }
  for (const state of byDirection.values()) state.pending.sort(cmp);

  const globalAvailableAt = [...(input.existingGlobalAvailability ?? [])].sort((a, b) => a.getTime() - b.getTime());
  const available: PlannedChestAvailability[] = [];
  const blockedByDirectionCooldown = new Set<string>();
  const blockedByGlobalWindow = new Set<string>();

  // Deterministic simulation: always schedule the earliest eligible right by (candidateAvailableAt, earnedAt, priority, key).
  // FIFO across directions is natural because candidateAvailableAt includes direction cooldown.
  const done = new Set<string>();
  let safety = 0;
  while (done.size < input.rights.length && safety < 10000) {
    safety += 1;
    let best: { right: EarnedChestRightInput; candidateAt: Date; waitDirection: boolean; waitWindow: boolean } | null = null;
    for (const state of byDirection.values()) {
      const right = state.pending.find((r) => !done.has(r.key));
      if (!right) continue;
      let candidateAt = right.earnedAt;
      let waitDirection = false;
      let waitWindow = false;

      if (state.lastAvailableAt) {
        const dirReady = new Date(state.lastAvailableAt.getTime() + directionCooldownMs);
        if (candidateAt < dirReady) { candidateAt = dirReady; waitDirection = true; }
      }
      const lastGlobal = globalAvailableAt[globalAvailableAt.length - 1];
      if (lastGlobal) {
        const globalReady = new Date(lastGlobal.getTime() + globalMinGapMs);
        if (candidateAt < globalReady) { candidateAt = globalReady; }
      }
      while (!canUseGlobalWindow(globalAvailableAt, candidateAt)) {
        const slot = nextGlobalSlot(globalAvailableAt);
        if (!slot) break;
        if (candidateAt < slot) candidateAt = slot;
        else candidateAt = new Date(candidateAt.getTime() + 60_000);
        waitWindow = true;
      }

      if (candidateAt > input.now) {
        // Still blocked "now" but remember why for reporting.
        if (waitDirection) blockedByDirectionCooldown.add(right.key);
        if (waitWindow) blockedByGlobalWindow.add(right.key);
        continue;
      }

      if (!best || candidateAt.getTime() !== best.candidateAt.getTime()
        ? (best == null || candidateAt.getTime() < best.candidateAt.getTime())
        : (right.earnedAt.getTime() !== best.right.earnedAt.getTime()
          ? right.earnedAt.getTime() < best.right.earnedAt.getTime()
          : (right.priority !== best.right.priority ? right.priority < best.right.priority : right.key < best.right.key))) {
        best = { right, candidateAt, waitDirection, waitWindow };
      }
    }

    if (!best) break;
    const { right, candidateAt } = best;
    // finalize
    available.push({
      key: right.key,
      direction: right.direction,
      baseLevel: right.baseLevel,
      finalLevel: right.baseLevel, // no amplification in v1
      earnedAt: right.earnedAt,
      availableAt: candidateAt,
    });
    globalAvailableAt.push(candidateAt);
    const state = byDirection.get(right.direction)!;
    state.lastAvailableAt = candidateAt;
    done.add(right.key);
  }

  // Any not done and not available by now are blocked.
  for (const right of input.rights) {
    if (done.has(right.key)) continue;
    // Determine reason roughly
    const state = byDirection.get(right.direction);
    if (state?.lastAvailableAt) {
      const dirReady = new Date(state.lastAvailableAt.getTime() + directionCooldownMs);
      if (right.earnedAt < dirReady && dirReady > input.now) blockedByDirectionCooldown.add(right.key);
    }
  }

  return {
    available: available.sort((a, b) => a.availableAt.getTime() - b.availableAt.getTime() || a.key.localeCompare(b.key)),
    blockedByDirectionCooldown: [...blockedByDirectionCooldown],
    blockedByGlobalWindow: [...blockedByGlobalWindow],
  };
}
