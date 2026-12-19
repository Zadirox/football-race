import playlist from '@/data/winter-map-music.json';

export const WINTER_MUSIC_ROOT = '/audio/soundscape/music/';
export const WINTER_MAP_TRACKS = playlist;
export type WinterTrack = (typeof playlist)[number];

export function nextWinterTrack(
  current: string | null,
  excluded: ReadonlySet<string>,
): WinterTrack | undefined {
  const count = WINTER_MAP_TRACKS.length;
  const index = WINTER_MAP_TRACKS.findIndex((track) => track.id === current);
  for (let offset = 1; offset <= count; offset++) {
    const track = WINTER_MAP_TRACKS[(index + offset) % count]!;
    if (!excluded.has(track.id)) return track;
  }
}
