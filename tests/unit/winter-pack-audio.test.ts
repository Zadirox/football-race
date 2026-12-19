import { afterEach, describe, expect, it, vi } from 'vitest';
import { acquirePackAudio, isPackAudioHeld, subscribePackAudio } from '@/lib/ui/pack-audio-ownership';

const settle = () => new Promise<void>(resolve => setImmediate(resolve));

class FakeParam {
  value = 0;
  events: Array<[string, number]> = [];
  cancelAndHoldAtTime() {}
  cancelScheduledValues() {}
  setValueAtTime(value: number) { this.value = value; this.events.push(['set', value]); }
  linearRampToValueAtTime(value: number) { this.value = value; this.events.push(['ramp', value]); }
}
class FakeGain {
  gain = new FakeParam();
  connect() {}
  disconnect() {}
}
class FakeMedia {
  paused = true;
  ended = false;
  currentTime = 0;
  src = '';
  preload = '';
  attempts = 0;
  block?: Promise<void>;
  async play() {
    this.attempts++;
    if (this.block) {
      // Model a decoder or autoplay promise whose completion races pause().
      await this.block;
    }
    this.paused = false;
  }
  pause() { this.paused = true; }
  addEventListener() {}
  removeAttribute() { this.src = ''; }
  load() {}
}
interface Director {
  ready: () => Promise<boolean>;
  stats: () => { track: string | null; seconds: number; sources: number; paused: boolean; holds: string[]; error: string };
  enable: (on: boolean) => Promise<boolean>;
  next: () => Promise<boolean>;
  hold: (key: string, value: boolean, mode?: 'instant' | 'fade') => void;
  setLevel: (level: number) => void;
  dispose: () => void;
}

const enginePath = new URL('../../public/soundscape/engine.js', import.meta.url).href;
const { createMusicDirector } = await import(/* @vite-ignore */ enginePath) as {
  createMusicDirector: (options: Record<string, unknown>) => Director;
};
const finalizers: Array<() => void> = [];
afterEach(async () => {
  for (const defer of finalizers.splice(0).reverse()) defer();
  await settle();
  vi.unstubAllGlobals();
});

function attachOwnership(director: Director) {
  const update = (held: boolean) => director.hold('pack-audio', held, 'instant');
  update(isPackAudioHeld());
  finalizers.push(subscribePackAudio(update));
}
function openPack() {
  const release = acquirePackAudio();
  finalizers.push(release);
  return release;
}
async function fixture({ ready = true, resume }: { ready?: boolean; resume?: { id: string; time: number } } = {}) {
  const media: FakeMedia[] = [];
  const gains: FakeGain[] = [];
  vi.stubGlobal('Audio', class extends FakeMedia { constructor() { super(); media.push(this); } });
  const director = createMusicDirector({
    catalog: { base: 'https://footballrace.test/audio/', items: [
      { id: 'wish', zone: 'winterCapital', file: 'wish.ogg' },
      { id: 'tree', zone: 'winterCapital', file: 'tree.ogg' },
    ] },
    ports: () => ({
      context: {
        state: 'running', currentTime: 50,
        createGain() { const gain = new FakeGain(); gains.push(gain); return gain; },
        createMediaElementSource() { return { connect() {}, disconnect() {} }; },
      },
      music: {},
    }),
    firstTrack: 'wish',
    resume,
    random: () => 0.9,
  });
  finalizers.push(() => director.dispose());
  if (ready) await director.ready();
  return { director, media, gains };
}

describe('ordinary and nested pack audio ownership', () => {
  it('takes effect synchronously, releases idempotently and does not pulse between owners', async () => {
    const changes: boolean[] = [];
    finalizers.push(subscribePackAudio(held => changes.push(held)));
    const fromPreopen = openPack();
    expect(changes).toEqual([true]);
    const fromCard = openPack();
    fromPreopen();
    fromPreopen();
    await settle();
    expect(changes).toEqual([true]);
    fromCard();
    const nextPackSameCommit = openPack();
    await settle();
    expect(changes).toEqual([true]);
    nextPackSameCommit();
    await settle();
    expect(changes).toEqual([true, false]);
  });

  it('hard-pauses before the first sound at the same position; resumes the very same media once', async () => {
    const { director, media, gains } = await fixture();
    attachOwnership(director);
    expect(await director.enable(true)).toBe(true);
    media[0]!.currentTime = 36.456;
    const close = openPack();
    expect(director.stats()).toMatchObject({ seconds: 36.456, sources: 0, track: 'wish', holds: ['pack-audio'] });
    expect(gains[0]!.gain.events.at(-1)).toEqual(['set', 0]);
    director.setLevel(.33);
    expect(gains[0]!.gain.events.at(-1)).toEqual(['set', 0]);
    expect(await director.next()).toBe(false);
    expect(await director.enable(true)).toBe(false);
    expect(media.map(m => m.attempts)).toEqual([1, 0]);
    close();
    await settle();
    expect(director.stats()).toMatchObject({ seconds: 36.456, sources: 1, track: 'wish', holds: [] });
    expect(media.map(m => m.attempts)).toEqual([2, 0]);
    expect(gains[0]!.gain.events.at(-1)).toEqual(['ramp', .33]);
  });

  it('stops both tracks of a live crossfade synchronously', async () => {
    const { director, media, gains } = await fixture();
    attachOwnership(director);
    await director.enable(true);
    expect(await director.next()).toBe(true);
    expect(director.stats()).toMatchObject({ sources: 2, track: 'tree' });
    media[1]!.currentTime = 5.2;
    const close = openPack();
    expect(director.stats()).toMatchObject({ sources: 0, track: 'tree', seconds: 5.2 });
    expect(gains.map(g => g.gain.events.at(-1))).toEqual([['set', 0], ['set', 0]]);
    close();
    await settle();
    expect(director.stats()).toMatchObject({ sources: 1, track: 'tree', seconds: 5.2 });
  });

  it('will not resume outside the map, in a hidden tab or after a user pause', async () => {
    const { director, media } = await fixture();
    attachOwnership(director);
    await director.enable(true);
    const close = openPack();
    director.hold('map-unavailable', true, 'instant');
    director.hold('tab-hidden', true, 'instant');
    director.enable(false);
    close();
    await settle();
    expect(director.stats()).toMatchObject({ sources: 0, holds: ['map-unavailable', 'tab-hidden'] });
    director.hold('map-unavailable', false, 'instant');
    director.hold('tab-hidden', false, 'instant');
    expect(media[0]!.attempts).toBe(1);
    expect(await director.enable(true)).toBe(true);
    expect(media[0]!.attempts).toBe(2);
  });

  it('keeps a late play promise and track switch from resurrecting audio while held', async () => {
    const { director, media, gains } = await fixture();
    attachOwnership(director);
    await director.enable(true);
    let resolve!: () => void;
    media[1]!.block = new Promise<void>(r => { resolve = r; });
    const requested = director.next();
    const close = openPack();
    resolve();
    expect(await requested).toBe(false);
    expect(director.stats().sources).toBe(0);
    expect(gains.map(g => g.gain.events.at(-1))).toEqual([['set', 0], ['set', 0]]);
    close();
    await settle();
    expect(director.stats()).toMatchObject({ sources: 1, track: 'wish' });
  });

  it('defers a remounted director and restores the valid saved track and exact offset', async () => {
    const close = openPack();
    const { director, media } = await fixture({ ready: false, resume: { id: 'tree', time: 23.125 } });
    attachOwnership(director);
    await director.enable(true);
    await director.ready();
    expect(media).toHaveLength(0);
    close();
    await settle();
    expect(director.stats()).toMatchObject({ sources: 1, track: 'tree', seconds: 23.125 });
    expect(media.map(m => m.attempts)).toEqual([1, 0]);
  });
});
