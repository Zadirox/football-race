'use client';

import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { CityAudioMixer } from '../winter-master/map-audio/CityAudioMixer';
import { residentVoiceDuration } from '../winter-master/map-audio/ResidentAudio';
import { createResidents } from '../winter-master/map-residents/runtime';
import type { ResidentId } from '../winter-master/map-residents/catalog';
import type { CityRuntime } from '../winter-master/map-environment/runtime';
import type { EggEnvironment } from '../winter-master/easter-eggs/types';
import { normalizeWinterMixer, readWinterMixer, winterMixerEvent, type WinterMixerLevels } from './winter-mixer-levels';

export function useWinterResidents(city: CityRuntime, eggs: RefObject<EggEnvironment>, muted: boolean) {
  const audio = useMemo(() => new CityAudioMixer('/audio/city-v4/'), []);
  const lifetime = useRef(0);
  const residents = useMemo(() => createResidents({
    onCue: (cue) => audio.residentAudio(cue, false),
    speech: {
      now: () => performance.now() / 1000,
      prepare: (scene, automatic) => audio.prepareResidentSpeech(scene, automatic),
      expected: residentVoiceDuration,
      play: (cue) => audio.playResidentSpeech(cue),
    },
    locked: () => Boolean(eggs.current.active),
  }), [audio, eggs]);
  const voice = useCallback((id: ResidentId) => audio.getResidentVoiceMotion(id), [audio]);
  const viewport = useCallback(() => city.settings.viewport, [city]);
  useEffect(() => {
    residents.personality.enabled = true;
    residents.setFrequency(.5);
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { residents.reduced = media.matches; };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [residents]);
  useEffect(() => {
    const version = ++lifetime.current;
    city.onTrainDeparture = (cycle, u, v) => audio.trainDeparture(cycle, u, v);
    city.onFireworkSound = (cue) => audio.fireworkSound(cue);
    return () => {
      city.onTrainDeparture = undefined;
      city.onFireworkSound = undefined;
      // React's development effect replay must not dispose the retained mixer.
      queueMicrotask(() => { if (lifetime.current === version) audio.dispose(); });
    };
  }, [audio, city]);
  useEffect(() => {
    audio.setEnabled(!muted);
    if (muted) return;
    const unlock = () => {
      void audio.unlock().then((ok) => {
        if (!ok) return;
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      });
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [audio, muted]);
  useEffect(() => {
    const apply = (levels: WinterMixerLevels) => {
      for (const id of ['master', 'ambience', 'sfx', 'voice'] as const) audio.setLevel(id, levels[id]);
      audio.setSceneLevel('eggs', levels.eggs);
      audio.setSceneLevel('automaticDialogue', levels.automaticDialogue);
      audio.setSoundscapeLevel('cinematics', levels.cinematics);
    };
    const sync = (e: Event) => apply(normalizeWinterMixer((e as CustomEvent<unknown>).detail));
    apply(readWinterMixer());
    window.addEventListener(winterMixerEvent, sync);
    return () => window.removeEventListener(winterMixerEvent, sync);
  }, [audio]);
  return { audio, residents, voice, viewport };
}
