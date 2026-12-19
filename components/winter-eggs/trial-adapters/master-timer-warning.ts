export type WarningCue = ['time-low'] | ['time-count', number];
export type WarningHistory = { seen: Set<string>; key?: string; second?: number };

export function isLowTime(left: number | undefined): boolean {
  return left !== undefined && Number.isFinite(left) && left > 0 && left <= 15_000;
}

// Football briefing/review deadlines schedule transitions, not player input.
// The claw's pending grip still consumes its real 120-second play window.
export function isModulePlayClock(phase: string | undefined): boolean {
  return phase === 'question' || phase === 'play' || phase === 'pending';
}

/** Venue-neutral port of the accepted Master player's primary deadline rule.
 * Never catch up warnings missed while hidden or across a long frame. */
export function nextMasterWarning(history: WarningHistory, key: string, left: number, foreground: boolean): WarningCue | undefined {
  if (!foreground || !Number.isFinite(left) || left <= 0 || left > 5_000) return;
  const second = Math.ceil(left / 1000);
  if (!history.seen.has(key)) {
    history.seen.add(key);
    if (history.seen.size > 128) {
      const oldest = history.seen.values().next().value;
      if (oldest !== undefined) history.seen.delete(oldest);
    }
    history.key = key;
    history.second = second;
    return ['time-low'];
  }
  if (history.key === key && second < 5 && second < (history.second ?? 5)) {
    history.second = second;
    return ['time-count', second];
  }
}
