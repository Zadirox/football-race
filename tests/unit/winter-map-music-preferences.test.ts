import { describe, expect, it } from 'vitest';
import { readWinterMapPlayback } from '@/components/map/winter-map-music-preferences';

describe('winter map playback preferences', () => {
  it('starts fresh profiles quiet and enabled', () => {
    expect(readWinterMapPlayback(null, null)).toEqual({ enabled: true, volume: .12 });
  });
  it('preserves explicit pause and zero volume across reload', () => {
    expect(readWinterMapPlayback('0', '0')).toEqual({ enabled: false, volume: 0 });
    expect(readWinterMapPlayback('1', '0.72')).toEqual({ enabled: true, volume: .72 });
  });
  it('normalizes out-of-range values and falls back on malformed data independently', () => {
    expect(readWinterMapPlayback('0', 'NaN')).toEqual({ enabled: false, volume: .12 });
    expect(readWinterMapPlayback('?', '2')).toEqual({ enabled: true, volume: 1 });
  });
});
