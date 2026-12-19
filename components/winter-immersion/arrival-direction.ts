/** Visual-only projection for a future authoritative Chapter II entry event.
 * Visiting the publicly visible board is never equivalent to making one's own entry.
 */
export type WinterArrivalAccess =
  | { kind: 'own-first-entry'; entryId: string }
  | { kind: 'already-visited' | 'visitor' | 'unavailable' };

export type WinterArrivalEnd = 'completed' | 'skipped' | 'reduced-motion' | 'art-unavailable';

export function winterArrivalDisposition(
  access: WinterArrivalAccess,
  state: { busy: boolean; handledEntryId?: string; targetReady: boolean },
): 'play' | 'defer' | 'omit' {
  if (
    access.kind !== 'own-first-entry' ||
    !access.entryId.trim() ||
    access.entryId === state.handledEntryId
  ) return 'omit';
  return state.busy || !state.targetReady ? 'defer' : 'play';
}

export const WINTER_ARRIVAL_MS = 9_600;
export const WINTER_ARRIVAL_REDUCED_MS = 1_500;
export const WINTER_ARRIVAL_ART_WAIT_MS = 1_400;

export const WINTER_ARRIVAL_SHOTS = {
  bridge: '/art/winter-journal/cover.webp',
  street: '/art/winter-journal/street.webp',
  map: '/art/map/environment/chapter-02/chapter-02-city-night.jpg',
} as const;

export const ARRIVAL_BEATS = [
  { id: 'anticipation', start: 0 },
  { id: 'arrival', start: 900 },
  { id: 'district', start: 3_900 },
  { id: 'title', start: 6_000 },
  { id: 'handoff', start: 8_050 },
] as const;

export type WinterArrivalBeat = typeof ARRIVAL_BEATS[number]['id'];

export function winterArrivalBeat(elapsed: number): WinterArrivalBeat {
  return ARRIVAL_BEATS.findLast(({ start }) => elapsed >= start)?.id ?? 'anticipation';
}

function ramp(elapsed: number, from: number, to: number) {
  return Math.max(0, Math.min(1, (elapsed - from) / (to - from)));
}

function ease(elapsed: number, from: number, to: number) {
  const x = ramp(elapsed, from, to);
  return x * x * (3 - 2 * x);
}

export function paintWinterArrival(elapsed: number, reduced: boolean) {
  if (reduced) {
    return {
      bridgeOpacity: 0, streetOpacity: 0, chartOpacity: 0, mist: 0, titleOpacity: 1,
      bridgeScale: 1, bridgeX: 0, bridgeY: 0, streetScale: 1, streetX: 0,
      chartScale: 1, chartTilt: 0, drift: 0, bars: 0,
      shade: 1 - ease(elapsed, WINTER_ARRIVAL_REDUCED_MS - 300, WINTER_ARRIVAL_REDUCED_MS),
    };
  }
  const glide = ease(elapsed, 250, 4_150);
  const approach = ease(elapsed, 3_650, 6_800);
  const settle = ease(elapsed, 6_820, 9_150);
  return {
    bridgeOpacity: ease(elapsed, 20, 1_340) * (1 - ease(elapsed, 3_880, 4_825)),
    streetOpacity: ease(elapsed, 3_980, 4_750) * (1 - ease(elapsed, 6_450, 7_500)),
    chartOpacity: ease(elapsed, 6_570, 7_540) * (1 - ease(elapsed, 8_130, 9_450)),
    mist: 0.66 * Math.sin(Math.PI * ramp(elapsed, 3_380, 5_100)) +
      0.70 * Math.sin(Math.PI * ramp(elapsed, 6_150, 7_730)),
    titleOpacity: ease(elapsed, 6_120, 6_990) * (1 - ease(elapsed, 7_980, 8_940)),
    bridgeScale: 1.10 + 0.19 * glide,
    bridgeX: 2.4 - 6.1 * glide,
    bridgeY: 1.6 - 1.9 * glide,
    streetScale: 1.10 + 0.12 * approach,
    streetX: -2 + 3.8 * approach,
    chartScale: 1 + 0.16 * (1 - settle),
    chartTilt: 11 * (1 - settle),
    drift: 1.6 * (elapsed / 1_000),
    bars: ease(elapsed, 100, 1_050) * (1 - ease(elapsed, 8_150, 9_360)),
    shade: 1 - ease(elapsed, 8_345, WINTER_ARRIVAL_MS),
  };
}
