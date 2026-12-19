'use client';

import { isMuted, subscribeMuted } from '@/lib/audio';
import { readWinterMixer, winterMixerEvent, type WinterMixerLevels } from '@/components/winter-eggs/winter-mixer-levels';

const BASE = '/sounds/winter-immersion/';
const LEVELS = {
  // Journal Foley: -10% from previous coefficients (journal scene only).
  'journal-open': ['sfx', .558], 'page-turn-1': ['sfx', .612], 'page-turn-2': ['sfx', .576],
  'document': ['sfx', .558], 'envelope': ['sfx', .612], 'seal-break': ['sfx', .648],
  'seal-press': ['sfx', .513], 'stamp': ['sfx', .54], 'wood': ['sfx', .486],
  // Non-journal scenes unchanged.
  'atlas-leaf': ['sfx', .66], 'chapter-bell': ['cinematics', .72], 'arrival-bells': ['cinematics', .56],
  'scout-file': ['sfx', .55], 'scout-office': ['ambience', .78],
  // Journal atmosphere/music bed: -20% from previous coefficient.
  'winter-bed': ['ambience', .608], 'city-night': ['ambience', .66],
} satisfies Record<string, readonly [keyof WinterMixerLevels, number]>;

export type ImmersionCue = keyof typeof LEVELS;
export type ImmersionLoop = 'winter-bed' | 'city-night' | 'scout-office';
const MAX_EFFECTS_PER_SCENE = 3;
const LOOP_RAMP_MS = 220;
const LOOP_OUT_MS = 150;
const DEFAULT_SCOPE = { cue: (_id: ImmersionCue) => {}, loop: (_id: ImmersionLoop) => {},
  stopLoop: (_id: ImmersionLoop) => {}, dispose: () => {} };

export function immersionGain(id: ImmersionCue, mixer: WinterMixerLevels, muted: boolean) {
  const [channel, trim] = LEVELS[id];
  return muted ? 0 : Math.max(0, Math.min(1, mixer.master * mixer[channel] * trim));
}

type Voice = {
  audio: HTMLAudioElement;
  id: ImmersionCue;
  loop: boolean;
  on: boolean;
  pending: boolean;
  at: number;
  frame: number;
};

type WinterImmersionAudio = {
  cue(id: ImmersionCue): Promise<boolean>;
  loop(id: ImmersionLoop): Promise<boolean>;
  stopLoop(id: ImmersionLoop): void;
  dispose(): void;
  isPlaying(id: ImmersionCue): boolean;
  snapshot(): Array<{ id: ImmersionCue; loop: boolean; paused: boolean; muted: boolean; volume: number; currentTime: number; readyState: number; networkState: number; error: number | null; src: string }>;
};

/** One local scene owns all of its media elements. Nothing persists in game state. */
export function createWinterImmersionAudio(): WinterImmersionAudio {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return {
      cue: async () => false,
      loop: async () => false,
      stopLoop: () => {},
      dispose: () => {},
      isPlaying: () => false,
      snapshot: () => [],
    };
  }
  let disposed = false;
  const voices = new Map<ImmersionCue, Voice>();

  function gain(id: ImmersionCue) {
    let muted = false;
    try { muted = isMuted(); } catch { /* Optional local preference. */ }
    return immersionGain(id, readWinterMixer(), muted || document.hidden);
  }
  function remove(voice: Voice) {
    if (voices.get(voice.id) === voice) voices.delete(voice.id);
    voice.on = false;
    cancelAnimationFrame(voice.frame);
    voice.audio.pause();
    voice.audio.removeAttribute('src');
    voice.audio.load();
  }
  function ramp(voice: Voice, target: number, duration: number, after?: () => void) {
    cancelAnimationFrame(voice.frame);
    const original = voice.audio.volume;
    const start = performance.now();
    const update = (now: number) => {
      if (disposed || voices.get(voice.id) !== voice) return;
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      const shaped = t * t * (3 - 2 * t);
      voice.audio.volume = Math.max(0, Math.min(1, original + (target - original) * shaped));
      if (t < 1) voice.frame = requestAnimationFrame(update);
      else after?.();
    };
    voice.frame = requestAnimationFrame(update);
  }
  function start(voice: Voice, level: number): Promise<boolean> {
    if (disposed || !voice.on) return Promise.resolve(false);
    if (!level) return Promise.resolve(false);
    if (voice.pending) return Promise.resolve(!voice.audio.paused);
    if (!voice.audio.paused) { if (voice.loop) ramp(voice, level, LOOP_RAMP_MS); return Promise.resolve(true); }
    voice.audio.volume = voice.loop ? 0 : level;
    voice.pending = true;
    return voice.audio.play().then(() => {
      if (disposed || !voice.on || voices.get(voice.id) !== voice || !gain(voice.id)) {
        voice.audio.pause();
        return false;
      }
      if (voice.loop) ramp(voice, gain(voice.id), LOOP_RAMP_MS);
      return true;
    }).catch(() => {
      if (!voice.loop) remove(voice);
      return false;
    }).finally(() => { voice.pending = false; });
  }
  function build(id: ImmersionCue, loop: boolean) {
    const audio = new Audio(BASE + id + '.ogg');
    audio.preload = 'auto';
    audio.loop = loop;
    const voice: Voice = { audio, id, loop, frame: 0, on: true, pending: false, at: performance.now() };
    voices.set(id, voice);
    audio.addEventListener('ended', () => remove(voice), { once: true });
    audio.addEventListener('error', () => remove(voice), { once: true });
    return voice;
  }
  function updateMix() {
    for (const voice of voices.values()) {
      if (!voice.on) continue;
      const level = gain(voice.id);
      if (level && voice.loop) void start(voice, level);
      else if (level) voice.audio.volume = level;
      else if (voice.loop) {
        cancelAnimationFrame(voice.frame);
        voice.audio.volume = 0;
        voice.audio.pause();
      } else remove(voice);
    }
  }

  const unsubscribe = subscribeMuted(updateMix);
  window.addEventListener(winterMixerEvent, updateMix);
  window.addEventListener('storage', updateMix);
  document.addEventListener('visibilitychange', updateMix);
  return {
    cue(id: ImmersionCue) {
      if (disposed) return Promise.resolve(false);
      const level = gain(id);
      if (!level) return Promise.resolve(false);
      const existing = voices.get(id);
      if (existing && performance.now() - existing.at < 125) return Promise.resolve(!existing.audio.paused);
      if (existing) remove(existing);
      const activeEffects = [...voices.values()].filter(voice => !voice.loop);
      if (activeEffects.length >= MAX_EFFECTS_PER_SCENE) {
        const oldest = activeEffects.sort((a, b) => a.at - b.at)[0];
        if (oldest) remove(oldest);
      }
      return start(build(id, false), level);
    },
    loop(id: ImmersionLoop) {
      if (disposed) return Promise.resolve(false);
      const voice = voices.get(id) ?? build(id, true);
      voice.on = true;
      return start(voice, gain(id));
    },
    stopLoop(id: ImmersionLoop) {
      const voice = voices.get(id);
      if (!voice) return;
      voice.on = false;
      if (voice.audio.paused || document.hidden) remove(voice);
      else ramp(voice, 0, LOOP_OUT_MS, () => { if (!voice.on) remove(voice); });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      window.removeEventListener(winterMixerEvent, updateMix);
      window.removeEventListener('storage', updateMix);
      document.removeEventListener('visibilitychange', updateMix);
      for (const voice of voices.values()) remove(voice);
    },
    isPlaying(id: ImmersionCue) {
      const voice = voices.get(id);
      return Boolean(voice && !voice.audio.paused && !voice.audio.ended);
    },
    snapshot() {
      return [...voices.values()].map((voice) => ({
        id: voice.id,
        loop: voice.loop,
        paused: voice.audio.paused,
        muted: voice.audio.muted,
        volume: voice.audio.volume,
        currentTime: voice.audio.currentTime,
        readyState: voice.audio.readyState,
        networkState: voice.audio.networkState,
        error: voice.audio.error?.code ?? null,
        src: voice.audio.currentSrc || voice.audio.src,
      }));
    },
  };
}
