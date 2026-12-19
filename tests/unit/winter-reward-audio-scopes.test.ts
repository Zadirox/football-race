import { describe, expect, it } from 'vitest';
import { acquireRewardCinematicAudio, isRewardCinematicActive, rewardCinematicMusicHold, subscribeRewardCinematic } from '@/lib/audio';
import { acquirePackAudio, createSceneAudioOwnership, isPackAudioHeld } from '@/lib/ui/pack-audio-ownership';

const settle = () => Promise.resolve();

describe('scene-scoped music ownership', () => {
  it('does not resume for the first owner to close, and release is idempotent', async () => {
    const changes: Array<string | null> = [];
    const scope = createSceneAudioOwnership();
    scope.subscribe(mode => changes.push(mode));
    const a=scope.acquire();
    const b=scope.acquire();
    a();
    a();
    await settle();
    expect(scope.get()).toBe('fade');
    expect(changes).toEqual(['fade']);
    b();
    await settle();
    expect(changes).toEqual(['fade', null]);
  });

  it('synchronously grants an instant accent, then returns to the preceding live fade hold', async () => {
    const changes: Array<string | null> = [];
    const scope = createSceneAudioOwnership();
    scope.subscribe(mode => changes.push(mode));
    const previous=scope.acquire();
    const accent=scope.acquire('instant');
    expect(changes).toEqual(['fade','instant']);
    accent();
    await settle();
    expect(scope.get()).toBe('fade');
    expect(changes).toEqual(['fade','instant','fade']);
    previous();
    await settle();
    expect(changes).toEqual(['fade','instant','fade', null]);
  });

  it('has no unheld state between two scenes that hand off in the same commit', async () => {
    const changes: Array<string | null> = [];
    const scope = createSceneAudioOwnership();
    scope.subscribe(mode => changes.push(mode));
    const a=scope.acquire('instant');
    a();
    const b=scope.acquire('instant');
    await settle();
    expect(changes).toEqual(['instant']);
    expect(scope.get()).toBe('instant');
    b();
    await settle();
    expect(changes).toEqual(['instant', null]);
  });

  it('does not lose an independent ordinary pack hold when a reward scene exits', async () => {
    const pack=acquirePackAudio(), reward=acquireRewardCinematicAudio('instant');
    const changes: Array<string | null> = [];
    const stop=subscribeRewardCinematic(mode => changes.push(mode));
    try {
      expect(isPackAudioHeld()).toBe(true);
      expect(isRewardCinematicActive()).toBe(true);
      expect(rewardCinematicMusicHold()).toBe('instant');
      reward();
      await settle();
      expect(changes).toEqual([null]);
      expect(isPackAudioHeld()).toBe(true);
      expect(isRewardCinematicActive()).toBe(false);
    } finally { stop(); reward();pack();await settle(); }
  });

  it('a stale release cannot clear a new owner after controller replacement', async () => {
    const scope=createSceneAudioOwnership();
    const first=scope.acquire();
    const before: Array<string | null> = [];
    const after: Array<string | null> = [];
    const old=scope.subscribe(m => before.push(m));
    old();
    scope.subscribe(m => after.push(m));
    const next=scope.acquire('instant');
    first();
    await settle();
    expect(before).toEqual([]);
    expect(after).toEqual(['instant']);
    expect(scope.get()).toBe('instant');
    next();
    await settle();
    expect(after).toEqual(['instant',null]);
  });
});
