export type EliteEnergyLevel = 'x1' | 'x1_5' | 'x2';

export type EliteEnergyEvent = {
  key: string;
  level: EliteEnergyLevel;
  label?: string;
  awardedAt?: string | null;
};

export const durations: Record<EliteEnergyLevel, number> = { x1: 600, x1_5: 1183, x2: 1950 };
export const labelFor = (level: EliteEnergyLevel) => level === 'x2' ? '×2' : level === 'x1_5' ? '×1,5' : '×1';
const rank: Record<EliteEnergyLevel, number> = { x1: 1, x1_5: 2, x2: 3 };

export function validEnergyEvent(event: EliteEnergyEvent): boolean {
  return typeof event.key === 'string' && event.key.length > 0 && Object.prototype.hasOwnProperty.call(rank, event.level);
}

/**
 * A route receives its first snapshot as history, never as a fresh presentation.
 * When no reliable delivery timestamp exists, fail closed (confirmed text remains
 * visible in the host); never manufacture a server event from a numeric award.
 */
export function freshAfterMount(event: EliteEnergyEvent, mountedAt: number, now: number): boolean {
  if (!validEnergyEvent(event) || !event.awardedAt) return false;
  const time = Date.parse(event.awardedAt);
  return Number.isFinite(time) && time >= mountedAt && time <= now + 60_000
    && time >= now - 60_000;
}

export function strongestEnergy(events: EliteEnergyEvent[]): EliteEnergyEvent | null {
  let best: EliteEnergyEvent | null = null;
  for (const event of events) if (validEnergyEvent(event) && (!best || rank[event.level] > rank[best.level])) best = event;
  return best;
}

export function energyAssets(level: EliteEnergyLevel, lightweight: boolean) {
  const prefix = '/assets/art4/elite-energy/ee' + rank[level];
  const quality = lightweight ? 'l' : 'h';
  return { webm: prefix + '-' + quality + '.webm', mp4: prefix + '-' + quality + '.mp4', still: prefix + '-still.webp' };
}

/** In-memory route observation. First mount seeds IDs but does not emit them. */
export function observeEnergyEvents(previous: Set<string> | null, events: EliteEnergyEvent[]) {
  const valid = events.filter(validEnergyEvent);
  const known = previous ?? new Set<string>();
  const fresh: EliteEnergyEvent[] = [];
  for (const event of valid) {
    if (known.has(event.key)) continue;
    known.add(event.key);
    if (previous !== null) fresh.push(event);
  }
  return { known, fresh, baseline: previous === null, valid };
}

/** Called inside a cross-tab Web Lock. Malformed storage fails closed. */
export function claimEnergyIds(raw: string | null, events: EliteEnergyEvent[]) {
  const parsed = JSON.parse(raw ?? '[]') as unknown;
  if (!Array.isArray(parsed) || parsed.some((v) => typeof v !== 'string')) throw new Error('Invalid visual deduplication storage');
  const seen = new Set<string>(parsed);
  const fresh: EliteEnergyEvent[] = [];
  for (const event of events) {
    if (!validEnergyEvent(event)) continue;
    // Compatibility with B8.2: old stable IDs included a level suffix.
    if (seen.has(event.key) || ['x1','x1_5','x2'].some((l) => seen.has(event.key + ':' + l))) continue;
    seen.add(event.key);
    fresh.push(event);
  }
  return { fresh, next: JSON.stringify([...seen].slice(-2048)) };
}
