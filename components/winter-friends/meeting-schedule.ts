import { scheduledShared } from '../winter-master/map-residents/catalog';

export type ResidentMeetingSlot = Readonly<{
  id: string;
  startsAtMs: number;
  sceneId: string;
}>;

/** Read-only server projection; never synthesize this with the browser's Date.now().
 * OpenCode supplies it to the real chapter, using authenticated server time. */
export type ResidentMeetingSchedule = Readonly<{
  serverNowMs: number;
  validUntilMs: number;
  slots: readonly ResidentMeetingSlot[];
}>;

const knownScenes = new Set(scheduledShared.map(({ id }) => id));
export const isMeetingScene = (id: string) => knownScenes.has(id);

export function readResidentMeetingSchedule(input: unknown): ResidentMeetingSchedule | null {
  if (!input || typeof input !== 'object') return null;
  const { serverNowMs, validUntilMs, slots } = input as Record<string, unknown>;
  if (
    typeof serverNowMs !== 'number' || !Number.isSafeInteger(serverNowMs) || serverNowMs < 1 ||
    typeof validUntilMs !== 'number' || !Number.isSafeInteger(validUntilMs) ||
    validUntilMs <= serverNowMs || validUntilMs - serverNowMs > 24 * 60 * 60_000 || !Array.isArray(slots) || slots.length > 48
  ) return null;
  const accepted: ResidentMeetingSlot[] = [];
  const ids = new Set<string>();
  const times = new Set<number>();
  for (const slot of slots) {
    if (!slot || typeof slot !== 'object') return null;
    const { id, sceneId, startsAtMs } = slot as Record<string, unknown>;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9:_-]{1,80}$/.test(id) || ids.has(id) ||
        typeof startsAtMs !== 'number' || !Number.isSafeInteger(startsAtMs) || startsAtMs < serverNowMs || startsAtMs >= validUntilMs || times.has(startsAtMs) ||
        typeof sceneId !== 'string' || !isMeetingScene(sceneId)) return null;
    ids.add(id); times.add(startsAtMs); accepted.push({ id, sceneId, startsAtMs });
  }
  accepted.sort((a, b) => a.startsAtMs - b.startsAtMs);
  return { serverNowMs, validUntilMs, slots: accepted };
}

export function crossingResidentMeeting(
  schedule: ResidentMeetingSchedule, previousMs: number, nowMs: number,
  seen: ReadonlySet<string>,
): ResidentMeetingSlot | null {
  if (nowMs >= schedule.validUntilMs || nowMs <= previousMs) return null;
  // Browser sleeps/blocked tabs do not queue missed meetings; generous for 250ms tick jitter.
  return schedule.slots.find(s =>
    !seen.has(s.id) && previousMs < s.startsAtMs &&
    s.startsAtMs <= nowMs && nowMs - s.startsAtMs <= 1500,
  ) ?? null;
}
