import { describe, expect, it } from 'vitest';
import { nextWinterTrack, WINTER_MAP_TRACKS } from '@/lib/game/winter-music';

describe('the approved Winter Capital map playlist', () => {
  it('starts with the featured track and excludes the retired track', () => {
    expect(WINTER_MAP_TRACKS).toHaveLength(4);
    expect(nextWinterTrack(null, new Set())?.id).toBe('winter-wish');
    expect(WINTER_MAP_TRACKS.some(({ id }) => id === 'winter-auld')).toBe(false);
  });

  it('wraps and skips the tracks the player excluded', () => {
    const ids = WINTER_MAP_TRACKS.map(({ id }) => id);
    expect(nextWinterTrack(ids[3]!, new Set([ids[0]!, ids[1]!]))?.id).toBe(ids[2]);
    expect(nextWinterTrack(ids[2]!, new Set([ids[0]!, ids[1]!, ids[3]!]))?.id).toBe(ids[2]);
    expect(nextWinterTrack(ids[2]!, new Set(ids))).toBeUndefined();
  });
});
