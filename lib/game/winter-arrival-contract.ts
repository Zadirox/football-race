import { WINTER_CHAPTER } from '@/lib/game/season-route';

export type WinterArrivalAckResult = 'completed' | 'skipped' | 'reduced-motion';

export function winterArrivalEntryId(seasonId: string, profileId: string, chapter = WINTER_CHAPTER.chapter): string {
  return `${seasonId}:${profileId}:${chapter}`;
}

export function parseWinterArrivalEntryId(entryId: string): { seasonId: string; profileId: string; chapter: number } | null {
  const m = /^([0-9a-f-]{36}):([0-9a-f-]{36}):(\d+)$/i.exec(entryId.trim());
  if (!m || !m[1] || !m[2] || !m[3]) return null;
  const chapter = Number(m[3]);
  if (!Number.isInteger(chapter) || chapter !== WINTER_CHAPTER.chapter) return null;
  return { seasonId: m[1].toLowerCase(), profileId: m[2].toLowerCase(), chapter };
}
