import { describe, expect, it } from 'vitest';
import {
  WINTER_ARRIVAL_MS,
  WINTER_ARRIVAL_REDUCED_MS,
  paintWinterArrival,
  winterArrivalBeat,
  winterArrivalDisposition,
} from '@/components/winter-immersion/arrival-direction';

const own = { kind: 'own-first-entry', entryId: 'entry-92' } as const;
const ready = { busy: false, targetReady: true } as const;

describe('Chapter II arrival staging and read-only eligibility', () => {
  it('only plays for a valid new own entry', () => {
    expect(winterArrivalDisposition(own, ready)).toBe('play');
    expect(winterArrivalDisposition({ kind: 'own-first-entry', entryId: ' ' }, ready)).toBe('omit');
    for (const kind of ['already-visited', 'visitor', 'unavailable'] as const) {
      expect(winterArrivalDisposition({ kind }, ready)).toBe('omit');
    }
  });

  it('does not interrupt play or wait behind an unreadied map overlay', () => {
    expect(winterArrivalDisposition(own, { ...ready, busy: true })).toBe('defer');
    expect(winterArrivalDisposition(own, { ...ready, targetReady: false })).toBe('defer');
  });

  it('suppresses repeat presentations for the same handled entry', () => {
    expect(winterArrivalDisposition(own, { ...ready, handledEntryId: own.entryId })).toBe('omit');
    expect(winterArrivalDisposition(own, { ...ready, handledEntryId: 'entry-72' })).toBe('play');
  });

  it('stages five deterministic beats, fitting the target window', () => {
    expect(WINTER_ARRIVAL_MS).toBeGreaterThanOrEqual(8_000);
    expect(WINTER_ARRIVAL_MS).toBeLessThanOrEqual(12_000);
    expect([0, 900, 3_900, 6_000, 8_050, 9_600].map(winterArrivalBeat))
      .toEqual(['anticipation', 'arrival', 'district', 'title', 'handoff', 'handoff']);
  });

  it('settles to transparent and top-down for an uninterrupted handoff', () => {
    expect(paintWinterArrival(6_750, false).titleOpacity).toBeGreaterThan(0.5);
    expect(paintWinterArrival(7_500, false).chartOpacity).toBeGreaterThan(0.9);
    expect(paintWinterArrival(WINTER_ARRIVAL_MS, false)).toMatchObject({
      bridgeOpacity: 0, streetOpacity: 0, chartOpacity: 0, bars: 0, shade: 0, chartTilt: 0, chartScale: 1,
    });
  });

  it('retains the chapter title without camera or particulate motion in reduced mode', () => {
    const start = paintWinterArrival(0, true);
    expect(start).toMatchObject({ titleOpacity: 1, drift: 0, bridgeOpacity: 0, streetOpacity: 0, chartTilt: 0 });
    expect(paintWinterArrival(WINTER_ARRIVAL_REDUCED_MS, true)).toEqual({ ...start, shade: 0 });
  });
});
