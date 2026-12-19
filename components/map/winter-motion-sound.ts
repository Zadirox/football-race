import { isRewardCinematicActive } from '@/lib/audio';
import type { CityAudioMixer } from '../winter-master/map-audio/CityAudioMixer';
import { WINTER_MODEL_CATALOG } from '../winter-cosmetics/catalog';
import { WINTER_COSMETIC_KEYS, type WinterCosmeticKey } from '@/lib/game/winter-cosmetics-map';
import type { MovePhase } from '../winter-motion/motion-phase';

const ROOT = '/';
const CUES = [
  { id: 'move.start', bus: 'gameplay', paths: ['soundscape/gameplay/move.start.ogg'], gain: .74, minIntervalMs: 180, priority: 3 },
  { id: 'move.stop', bus: 'gameplay', paths: ['soundscape/gameplay/move.stop.ogg'], gain: .74, minIntervalMs: 180, priority: 3 },
  { id: 'ui.open', bus: 'ui', paths: ['soundscape/gameplay/ui.open.ogg'], gain: .82, minIntervalMs: 115, priority: 3 },
  ...WINTER_MODEL_CATALOG.dice.map(({ sound }, index) => ({ id: 'dice.' + WINTER_COSMETIC_KEYS[index], bus: 'gameplay',
    paths: ['art/cosmetics/v6/audio/dice.' + sound + '.preview.ogg'], gain: .68, minIntervalMs: 180, priority: 4 })),
] as const;
type CueId = 'move.start' | 'move.stop' | 'ui.open' | `dice.${WinterCosmeticKey}`;
type Scope = {
  play: (id: CueId) => Promise<boolean>;
  warm: (ids: CueId[]) => Promise<void>;
  flush: () => void;
  dispose: () => void;
};
type Engine = { createCueBus: (options: {
  registry: typeof CUES;
  base: string;
  ports: () => ReturnType<CityAudioMixer['getSoundscapePorts']>;
  allowed: () => boolean;
  timeout: number;
}) => Scope };

const cityCues = new WeakMap<CityAudioMixer, Scope>();

/** Master's sparse cue pair: never play contact/ticks for every route sample. */
export function winterMotionCueForBeat(phase: MovePhase) {
  return phase === 'prepare' ? 'move.start' : phase === 'finish' ? 'move.stop' : null;
}

function allowed(mixer: CityAudioMixer) {
  return mixer.stats().enabled && !document.hidden && !isRewardCinematicActive() &&
    !document.querySelector('.winter-egg-dialog[data-stage="trial"],dialog.fr-trial-dialog[open],.cinematic-reveal[data-live="true"]');
}

export function connectWinterMotionSound(engine: Engine, mixer: CityAudioMixer) {
  const cueBus = engine.createCueBus({
    registry: CUES,
    base: new URL(ROOT, location.origin).href,
    ports: () => mixer.getSoundscapePorts(),
    allowed: () => allowed(mixer),
    timeout: 620,
  });
  cityCues.set(mixer, cueBus);
  const warm = () => {
    if (!mixer.stats().enabled) return;
    void mixer.unlock().then((ok) => {
      if (!ok || cityCues.get(mixer) !== cueBus || !allowed(mixer)) return;
      gestures.abort();
      void cueBus.warm(CUES.slice(0, 3).map(({ id }) => id as CueId));
    });
  };
  const gestures = new AbortController();
  if (mixer.getSoundscapePorts()) void cueBus.warm(CUES.slice(0, 3).map(({ id }) => id as CueId));
  else {
    const options = { capture: true, passive: true, signal: gestures.signal };
    window.addEventListener('keydown', warm, options);
    window.addEventListener('pointerdown', warm, options);
  }
  const visibility = () => { if (document.hidden) cueBus.flush(); };
  document.addEventListener('visibilitychange', visibility);
  return () => {
    gestures.abort();
    document.removeEventListener('visibilitychange', visibility);
    if (cityCues.get(mixer) === cueBus) cityCues.delete(mixer);
    cueBus.dispose();
  };
}

export function hasWinterMotionSound(mixer: CityAudioMixer | null) {
  return Boolean(mixer?.getSoundscapePorts() && cityCues.has(mixer));
}

export function playWinterMapCue(mixer: CityAudioMixer | null, id: CueId) {
  if (!mixer || !allowed(mixer)) return;
  void cityCues.get(mixer)?.play(id);
}

/** Cosmetic cue only; no timing, RNG, or receipt data enters the audio path. */
export function warmWinterDiceCue(mixer: CityAudioMixer | null, skin: WinterCosmeticKey) {
  if (!mixer || !allowed(mixer)) return;
  void cityCues.get(mixer)?.warm([`dice.${skin}`]);
}

export async function playWinterDiceCue(mixer: CityAudioMixer, skin: WinterCosmeticKey) {
  if (!allowed(mixer) || !(await mixer.unlock()) || !allowed(mixer)) return false;
  return (await cityCues.get(mixer)?.play(`dice.${skin}`)) ?? false;
}
