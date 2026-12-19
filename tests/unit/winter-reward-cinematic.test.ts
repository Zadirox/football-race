import { AnimationClip, QuaternionKeyframeTrack } from 'three';
import { expect, test } from 'vitest';
import { CASE_BEATS, PACK_DURATION, PACK_REVEAL, caseCinematicFrame, packCinematicFrame, prepareCaseTracks } from '@/components/winter-promotions/cinematic-timeline';

const hinge = (name: string, duration: number, x: number, w: number) =>
  new QuaternionKeyframeTrack(name + '.quaternion', [0, duration], [0, 0, 0, 1, x, 0, 0, w]);
const unlock = new AnimationClip('unlock', .45, [hinge('LockPivot', .45, -.43497, .90045)]);
const lid = hinge('LidPivot', 1.2, -.76110, .64864);
const repeated = hinge('LockPivot', 1.2, -.43497, .90045);
const open = new AnimationClip('open', 1.2, [repeated, lid]);
const close = new AnimationClip('close', 1, [hinge('LidPivot', 1, 0, 1)]);

test('case playback preserves the authored lock endpoint and original lid keys without mutating assets', () => {
  const tracks = prepareCaseTracks([unlock, open, close])!;
  expect(tracks.unlock).toBe(unlock);
  expect(tracks.close).toBe(close);
  expect(tracks.open.tracks[0]).toBe(lid);
  expect(tracks.open.tracks[1]?.name).toBe('LockPivot.quaternion');
  const end = Array.from(unlock.tracks[0]!.values.slice(-4));
  expect(Array.from(tracks.open.tracks[1]!.values)).toEqual([...end, ...end]);
  expect(open.tracks[0]).toBe(repeated);
  expect(prepareCaseTracks([unlock, open])).toBeNull();
});

test('case timeline runs unlock, open, hold and close; reduced motion shows the open pose', () => {
  const tracks = prepareCaseTracks([unlock, open, close])!;
  expect([0, CASE_BEATS.intro + .1, 1.3, 2.8, 4.1, 5].map(t => caseCinematicFrame(t, tracks, false).phase)).toEqual([
    'intro', 'unlock', 'opening', 'reveal', 'closing', 'complete',
  ]);
  expect(caseCinematicFrame(0, tracks, true)).toEqual({ phase: 'complete', clip: tracks.open, time: open.duration });
});

test('fallback pack closes to rest on intro and visibly retains its authored-model lid in the final pose', () => {
  expect(packCinematicFrame(0, false).flapPitch).toBeCloseTo(0);
  expect(packCinematicFrame(PACK_REVEAL, false)).toMatchObject({ phase: 'reveal', flapLift: .16 });
  const final = packCinematicFrame(PACK_DURATION, false);
  expect(final.phase).toBe('complete');
  expect(final.flapPitch).toBeLessThan(-1);
  expect(packCinematicFrame(0, true)).toEqual(final);
});

test('divisions share contiguous camera beats, packs and cases get different framing, reduced motion parks camera', async () => {
  const { rewardCameraFrame, rewardShotProgress } = await import('@/components/winter-promotions/cinematic-timeline');
  for (const kind of ['promotion', 'briefcase'] as const) {
    const phases = kind === 'briefcase'
      ? ['intro', 'unlock', 'opening', 'reveal', 'closing', 'complete'] as const
      : ['intro', 'unlock', 'opening', 'reveal', 'complete'] as const;
    for (let i = 0; i < phases.length - 1; i++) {
      expect(rewardCameraFrame(kind, phases[i]!, 1, false)).toEqual(rewardCameraFrame(kind, phases[i + 1]!, 0, false));
    }
    expect(rewardCameraFrame(kind, 'opening', .6, true)).toEqual(rewardCameraFrame(kind, 'intro', .1, true));
    expect(rewardShotProgress(kind, -1, 'intro', prepareCaseTracks([unlock, open, close]))).toBe(0);
  }
  expect(rewardCameraFrame('briefcase', 'opening', .5, false).targetLift).toBeCloseTo(.08);
  expect(rewardCameraFrame('briefcase', 'closing', .5, false).targetLift).toBeCloseTo(.08);
  expect(rewardCameraFrame('briefcase', 'complete', 1, true).targetLift).toBeCloseTo(.16);
  expect(rewardCameraFrame('promotion', 'reveal', 1, false).targetLift).toBe(0);
  expect(rewardCameraFrame('briefcase', 'reveal', 1, false).elevation)
    .toBeGreaterThan(rewardCameraFrame('promotion', 'reveal', 1, false).elevation);
});
