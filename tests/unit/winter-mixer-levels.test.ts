import { describe, expect, it } from 'vitest';
import { mixerDefaults, normalizeWinterMixer } from '@/components/winter-eggs/winter-mixer-levels';

describe('winter sound mixer', () => {
  it('keeps preferences from the previous profile and defaults the Master scene buses', () => {
    expect(normalizeWinterMixer({ master: .2, voice: 0 })).toEqual({ ...mixerDefaults, master: .2, voice: 0 });
  });
  it('keeps zero independent and clamps only valid numeric controls', () => {
    expect(normalizeWinterMixer({ eggs: 0, cinematics: 7, automaticDialogue: -2, master: NaN, sfx: '.1', surprise: 1 }))
      .toEqual({ ...mixerDefaults, eggs: 0, cinematics: 1, automaticDialogue: 0 });
  });
});
