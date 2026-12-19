import { describe, expect, it } from 'vitest';
import { PACK_DURATION, rewardPosterBeats } from '@/components/winter-promotions/cinematic-timeline';

describe('reward stage without WebGL', () => {
  it('lets an unskipped promotion hand off at the normal presentation beat', () => {
    const beats = rewardPosterBeats('promotion', false);
    expect(beats.map(x => x.phase)).toEqual(['intro', 'unlock', 'opening', 'reveal', 'complete']);
    expect(beats.at(-1)?.at).toBe(PACK_DURATION);
  });
  it('completes case and reduced-motion presentations without a render loop', () => {
    expect(rewardPosterBeats('briefcase', false).at(-1)?.at).toBeCloseTo(4.88);
    expect(rewardPosterBeats('briefcase', true)).toEqual([{ at: 0, phase: 'complete' }]);
  });
});
