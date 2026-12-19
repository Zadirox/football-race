import { describe, expect, it } from 'vitest';
import { winterCellPoint } from '@/lib/game/winter-map-layout';
import { planWinterBeats, routeGlideFrames, routePrepareFrames, WINTER_CINEMA } from '@/components/winter-motion/route-glide';

describe('authored winter movement over confirmed cells', () => {
  it('uses the Master phase timing, visits only confirmed intermediate steps, then settles on the exact server destination', () => {
    const plan = planWinterBeats(81, 84, false)!;
    expect(plan.beats.map(({ at, beat }) => [at, beat.phase, beat.from, beat.to])).toEqual([
      [0, 'prepare', 81, 81],
      [500, 'ride', 81, 82],
      [1350, 'ride', 82, 83],
      [2200, 'ride', 83, 84],
      [3050, 'settle', 84, 84],
      [3450, 'finish', 84, 84],
    ]);
    expect(plan.endAt).toBe(3450 + WINTER_CINEMA.finish);
  });

  it('does not animate a reload, a chapter crossing, a long catch-up, or reduced motion', () => {
    expect(planWinterBeats(84, 84, false)).toBeUndefined();
    expect(planWinterBeats(80, 81, false)).toBeUndefined();
    expect(planWinterBeats(81, 90, false)).toBeUndefined();
    expect(planWinterBeats(81, 84, true)).toBeUndefined();
  });

  it('runs backward without overshooting or visiting an unconfirmed cell', () => {
    const plan = planWinterBeats(85, 82, false)!;
    expect(plan.beats.filter(({ beat }) => beat.phase === 'ride').map(({ beat }) => beat.to)).toEqual([84, 83, 82]);
    expect(plan.beats.at(-1)?.beat.to).toBe(82);
  });

  it('samples the curve in both directions while aligning start and end with the actual board markers', () => {
    for (const [from, to] of [[81, 82], [117, 118], [118, 117], [159, 160]]) {
      const start = winterCellPoint(from!)!, end = winterCellPoint(to!)!;
      const frames = routeGlideFrames({ from: from!, to: to!, phase: 'ride', first: true });
      const offset = (f: Keyframe) => String(f.transform).match(/translate\((-?[0-9.]+)px, (-?[0-9.]+)px\)/)!.slice(1).map(Number);
      expect(frames).toHaveLength(25);
      expect(offset(frames[0]!)[0]).toBeCloseTo((start.x - end.x) * 4096, 2);
      expect(offset(frames[0]!)[1]).toBeCloseTo((start.y - end.y) * 2048, 2);
      expect(offset(frames.at(-1)!).map(Math.abs)).toEqual([0, 0]);
    }
  });
});

it('applies the Master preparation swell without shifting either endpoint', () => {
  const frames = routePrepareFrames();
  expect(frames).toHaveLength(13);
  expect(frames[0]?.transform).toEqual(frames[12]?.transform);
  expect(frames[0]?.transform).toContain('scale(1.00000)');
  expect(frames[6]?.transform).toContain('scale(1.05500)');
});
