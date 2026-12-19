import { AnimationClip, QuaternionKeyframeTrack } from 'three';
import type { CaseClip } from './reward-assets';

export type RewardCinematicKind = 'promotion' | 'briefcase';
export type RewardCinematicPhase = 'intro' | 'unlock' | 'opening' | 'reveal' | 'closing' | 'complete';
export type RewardCinematicPlayback = Readonly<{ kind: RewardCinematicKind; serial: number; reduced: boolean }>;
export const CASE_BEATS = { intro: .68, reveal: 1.55 } as const;
export const PACK_BEATS = { intro: .92, tension: .63, tear: .91, reveal: 1.26 } as const;
export const PACK_DURATION = PACK_BEATS.intro + PACK_BEATS.tension + PACK_BEATS.tear + PACK_BEATS.reveal;
export const PACK_REVEAL = PACK_BEATS.intro + PACK_BEATS.tension + PACK_BEATS.tear;

/** Keep the same presentation beats when a device can show only the poster.
 * Native case lengths are identical in the four verified models. */
export function rewardPosterBeats(kind: RewardCinematicKind, reduced: boolean) {
  if (reduced) return [{ at: 0, phase: 'complete' }] as const;
  const intro = kind === 'promotion' ? PACK_BEATS.intro : CASE_BEATS.intro;
  const opening = intro + (kind === 'promotion' ? PACK_BEATS.tension : .45);
  const reveal = kind === 'promotion' ? PACK_REVEAL : opening + 1.20;
  const closing = reveal + CASE_BEATS.reveal;
  const beats: { at: number; phase: RewardCinematicPhase }[] = [
    { at: 0, phase: 'intro' }, { at: intro, phase: 'unlock' },
    { at: opening, phase: 'opening' }, { at: reveal, phase: 'reveal' },
  ];
  if (kind === 'briefcase') beats.push({ at: closing, phase: 'closing' });
  beats.push({ at: kind === 'promotion' ? PACK_DURATION : closing + 1, phase: 'complete' });
  return beats;
}

export type CaseTracks = Readonly<Record<CaseClip, AnimationClip>>;
export const isRewardCinematic = (kind: string): kind is RewardCinematicKind => kind === 'promotion' || kind === 'briefcase';

/** Original open includes a second unlock. Carry forward the exact authored terminal lock pose instead. */
export function prepareCaseTracks(animations: readonly AnimationClip[]): CaseTracks | null {
  const unlock = animations.find((clip) => clip.name === 'unlock');
  const open = animations.find((clip) => clip.name === 'open');
  const close = animations.find((clip) => clip.name === 'close');
  if (!unlock || !open || !close) return null;
  const lock = unlock.tracks.find((track) => track.name === 'LockPivot.quaternion' && track.getValueSize() === 4);
  if (!lock || !open.tracks.some((track) => track.name === lock.name)) return null;
  const last = Array.from(lock.values.slice(-4));
  const held = new QuaternionKeyframeTrack(lock.name, [0, open.duration], [...last, ...last]);
  return {
    unlock,
    open: new AnimationClip('open-after-unlock', open.duration, [...open.tracks.filter((track) => track.name !== lock.name), held]),
    close,
  };
}

export function caseCinematicFrame(elapsed: number, tracks: CaseTracks, reduced: boolean) {
  const { unlock, open, close } = tracks;
  if (reduced) return { phase: 'complete', clip: open, time: open.duration } as const;
  if (elapsed < CASE_BEATS.intro) return { phase: 'intro', clip: unlock, time: 0 } as const;
  const t = elapsed - CASE_BEATS.intro;
  if (t < unlock.duration) return { phase: 'unlock', clip: unlock, time: t } as const;
  const opening = t - unlock.duration;
  if (opening < open.duration) return { phase: 'opening', clip: open, time: opening } as const;
  const exposed = opening - open.duration;
  if (exposed < CASE_BEATS.reveal) return { phase: 'reveal', clip: open, time: open.duration } as const;
  const closing = exposed - CASE_BEATS.reveal;
  return { phase: closing < close.duration ? 'closing' : 'complete', clip: close, time: Math.min(close.duration, closing) } as const;
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export function packCinematicFrame(elapsed: number, reduced: boolean) {
  const t = reduced ? PACK_DURATION : Math.max(0, elapsed);
  const openAt = PACK_BEATS.intro + PACK_BEATS.tension;
  const lift = smooth(t / PACK_BEATS.intro);
  const pull = smooth((t - PACK_BEATS.intro) / PACK_BEATS.tension);
  const tear = smooth((t - openAt) / PACK_BEATS.tear);
  const unveil = smooth((t - PACK_REVEAL) / PACK_BEATS.reveal);
  const phase: RewardCinematicPhase = t < PACK_BEATS.intro ? 'intro' :
    t < openAt ? 'unlock' : t < PACK_REVEAL ? 'opening' : t < PACK_DURATION ? 'reveal' : 'complete';
  return {
    phase, yaw: .35 * lift - .53 * tear + .20 * unveil,
    pitch: -.11 * lift + .15 * tear - .08 * unveil,
    lift: .075 * lift - .027 * pull + .035 * tear - .018 * unveil,
    flapPitch: -1.32 * tear - .22 * unveil,
    flapLift: .16 * tear,
    keyLight: 2.3 + .8 * lift + 1.4 * tear - .9 * unveil,
  };
}

const SHOTS = {
  promotion: {
    intro: [-.74, -.33, .24, .12, 1.15, .95],
    unlock: [-.33, -.08, .12, .02, .95, .82],
    opening: [-.08, .17, .02, .23, .82, 1.03],
    reveal: [.17, .32, .23, .19, 1.03, 1.09],
    closing: [.32, .32, .19, .19, 1.09, 1.09],
    complete: [.32, .32, .19, .19, 1.09, 1.09],
  },
  briefcase: {
    intro: [.67, .42, .37, .19, 1.15, .98],
    unlock: [.42, .22, .19, .08, .98, .83],
    opening: [.22, .05, .08, .54, .83, 1.06],
    reveal: [.05, -.27, .54, .66, 1.06, 1.12],
    closing: [-.27, -.46, .66, .39, 1.12, 1.14],
    complete: [-.46, -.46, .39, .39, 1.14, 1.14],
  },
} as const;

export function rewardCameraFrame(kind: RewardCinematicKind, phase: RewardCinematicPhase, progress: number, reduced: boolean) {
  const shot = SHOTS[kind][reduced ? 'reveal' : phase];
  const t = smooth(reduced ? 1 : progress);
  const move = (a: number, b: number) => t === 0 ? a : t === 1 ? b : a + (b - a) * t;
  // Lift the case's point of interest with the lid, then settle back on its base.
  // Endpoints are shared across beats, just like camera angle and distance.
  const targetLift = kind === 'briefcase' ?
    .16 * (reduced || phase === 'reveal' ? 1 : phase === 'opening' ? t : phase === 'closing' ? 1 - t : 0) : 0;
  return { angle: move(shot[0], shot[1]), elevation: move(shot[2], shot[3]), distance: move(shot[4], shot[5]), targetLift };
}

export function rewardShotProgress(kind: RewardCinematicKind, elapsed: number, phase: RewardCinematicPhase, tracks: CaseTracks | null) {
  const durations = kind === 'promotion'
    ? [PACK_BEATS.intro, PACK_BEATS.tension, PACK_BEATS.tear, PACK_BEATS.reveal, 0]
    : tracks ? [CASE_BEATS.intro, tracks.unlock.duration, tracks.open.duration, CASE_BEATS.reveal, tracks.close.duration] : [];
  const index = (['intro', 'unlock', 'opening', 'reveal', 'closing'] as const).findIndex(value => value === phase);
  const duration = durations[index];
  if (!duration) return 1;
  return clamp((elapsed - durations.slice(0, index).reduce((sum, item) => sum + item, 0)) / duration);
}
