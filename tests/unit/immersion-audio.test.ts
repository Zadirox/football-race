import { describe, expect, it } from 'vitest';
import { normalizeWinterMixer } from '@/components/winter-eggs/winter-mixer-levels';
import { createWinterImmersionAudio, immersionGain } from '@/lib/winter-capital/immersion-audio';

describe('winter immersion audio routing', () => {
  it('uses the existing mixer independently for recorded ambience, Foley and cinematics', () => {
    const mixer = normalizeWinterMixer({ master: .7, ambience: 0, sfx: .5, cinematics: .3 });
    expect(immersionGain('winter-bed', mixer, false)).toBe(0);
    // Journal Foley reduced by 10% (0.68 -> 0.612): 0.7 * 0.5 * 0.612 = 0.2142
    expect(immersionGain('page-turn-1', mixer, false)).toBeCloseTo(.2142);
    // Non-journal cinematic unchanged.
    expect(immersionGain('chapter-bell', mixer, false)).toBeCloseTo(.1512);
  });

  it('applies journal atmosphere reduction without touching other ambience scenes', () => {
    const mixer = normalizeWinterMixer({ master: 1, ambience: 1, sfx: 1, cinematics: 1 });
    // Journal bed -20% (0.76 -> 0.608)
    expect(immersionGain('winter-bed', mixer, false)).toBeCloseTo(.608);
    // Other ambience unchanged.
    expect(immersionGain('city-night', mixer, false)).toBeCloseTo(.66);
    expect(immersionGain('scout-office', mixer, false)).toBeCloseTo(.78);
  });
  it('global mute wins regardless of channel', () => {
    const mixer = normalizeWinterMixer({ master: 1, sfx: 1, ambience: 1, cinematics: 1 });
    expect(immersionGain('atlas-leaf', mixer, true)).toBe(0);
    expect(immersionGain('winter-bed', mixer, true)).toBe(0);
    expect(immersionGain('arrival-bells', mixer, true)).toBe(0);
  });
  it('does not access browser media on the server', () => {
    const silent = createWinterImmersionAudio();
    expect(() => {
      silent.cue('journal-open'); silent.loop('city-night'); silent.stopLoop('city-night'); silent.dispose();
    }).not.toThrow();
  });
});
