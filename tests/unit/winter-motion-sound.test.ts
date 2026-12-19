import { describe, expect, it } from 'vitest';
import { winterMotionCueForBeat } from '@/components/map/winter-motion-sound';
import { planWinterBeats } from '@/components/winter-motion/route-glide';

describe('the original winter route sound pair', () => {
  it('uses prepare and finish exactly once on a multi-cell route, never each individual cell', () => {
    const route = planWinterBeats(81, 87, false);
    expect(route?.beats.map(({ beat }) => winterMotionCueForBeat(beat.phase)).filter(Boolean))
      .toEqual(['move.start', 'move.stop']);
  });
  it('does not assign a motion cue to settled, gliding or resting phases', () => {
    expect((['idle', 'ride', 'settle'] as const).map(winterMotionCueForBeat))
      .toEqual([null, null, null]);
  });
});
