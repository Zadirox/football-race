'use client';

import { getUiAudioOutput, isMuted, subscribeMuted } from '@/lib/audio';
import { readWinterMixer, winterMixerEvent } from '@/components/winter-eggs/winter-mixer-levels';

const tabs = new Set([
  'effects', 'rules', 'collection', 'lineups', 'achievements', 'matches', 'predictions',
  'ratings', 'participants', 'admin', 'profile',
]);
const windowMs = 8_000;
const staleAfterCommitMs = 280;

type Cue = 'open' | 'close';
type Output = NonNullable<ReturnType<typeof getUiAudioOutput>>;
type Intent = { from: string; to: string; seq: number; expires: number; prepared?: { out: Output; pending: Promise<AudioBuffer | null> } };

let seq = 0;
let intent: Intent | null = null;
const samples = new WeakMap<AudioContext, Map<Cue, Promise<AudioBuffer | null>>>();
let playing: { source: AudioBufferSourceNode; gain: GainNode } | undefined;

function volume() {
  const { master, sfx, ui } = readWinterMixer();
  return Math.min(1, master * sfx * (ui / .25));
}

function muted() {
  try { return isMuted(); } catch { return true; }
}

function sample(out: Output, cue: Cue) {
  let buffers = samples.get(out.context);
  if (!buffers) samples.set(out.context, buffers = new Map());
  const cached = buffers.get(cue);
  if (cached) return cached;
  const pending = fetch(`/audio/navigation/winter-tab-${cue}.wav`).then(async (res) => (
    res.ok && res.headers.get('content-type')?.includes('audio/') ? out.context.decodeAudioData(await res.arrayBuffer()) : null
  )).catch(() => null);
  void pending.then((buf) => { if (!buf && buffers.get(cue) === pending) buffers.delete(cue); });
  buffers.set(cue, pending);
  return pending;
}

/** Must run in the actual user gesture, before navigation (Safari audio activation). */
export function armWinterTabAudio(from: string, to: string) {
  const fromTab = tabs.has(from.split('/')[1] ?? '');
  const toTab = tabs.has(to.split('/')[1] ?? '');
  const cue: Cue | null = toTab ? 'open' : fromTab && to === '/' ? 'close' : null;
  if (from === to || !cue) { cancelWinterTabAudio(); return; }
  const next: Intent = { from, to, seq: ++seq, expires: performance.now() + windowMs };
  intent = next;
  if (document.hidden || muted() || volume() <= 0) return;
  const out = getUiAudioOutput();
  if (out) next.prepared = { out, pending: sample(out, cue) };
}

export function cancelWinterTabAudio() {
  ++seq;
  intent = null;
}

function stop() {
  const prior = playing;
  if (!prior) return 0;
  playing = undefined;
  const endedAt = prior.source.context.currentTime + .010;
  try {
    prior.gain.gain.setTargetAtTime(0, prior.source.context.currentTime, .002);
    prior.source.stop(endedAt);
    return endedAt;
  } catch { return 0; /* Already ended. */ }
}

export function observeWinterTabAudioMix() {
  const sync = () => {
    if (muted() || volume() <= 0) { cancelWinterTabAudio(); stop(); }
    else if (playing) playing.gain.gain.setTargetAtTime(volume(), playing.source.context.currentTime, .008);
  };
  const dispose = subscribeMuted(sync);
  window.addEventListener(winterMixerEvent, sync);
  document.addEventListener('visibilitychange', onVisibility);
  function onVisibility() { if (document.hidden) { cancelWinterTabAudio(); stop(); } }
  return () => {
    dispose();
    window.removeEventListener(winterMixerEvent, sync);
    document.removeEventListener('visibilitychange', onVisibility);
    cancelWinterTabAudio();
    stop();
  };
}

/** Consume an armed intent only on a real pathname commit, independent of input method. */
export function commitWinterTabAudio(from: string, to: string) {
  if (from === to || !intent) return;
  const current = intent;
  intent = null;
  if (current.from !== from || current.to !== to || performance.now() > current.expires || !current.prepared) return;
  const { out, pending } = current.prepared;
  const committedAt = performance.now();
  void pending.then((buffer) => {
    if (!buffer || current.seq !== seq || window.location.pathname !== to || document.hidden ||
      performance.now() - committedAt > staleAfterCommitMs || muted() || volume() <= 0 || out.context.state !== 'running') return;
    // Fade and end an old source before the new transient, even on rapid switches.
    const afterPrior = stop();
    const source = out.context.createBufferSource();
    const gain = out.context.createGain();
    gain.gain.value = volume();
    source.buffer = buffer;
    source.connect(gain); gain.connect(out.destination);
    const entry = { source, gain };
    playing = entry;
    source.onended = () => {
      source.disconnect(); gain.disconnect();
      if (playing === entry) playing = undefined;
    };
    source.start(Math.max(afterPrior, out.context.currentTime));
  }).catch(() => undefined);
}

export function isPlainTabInput(event: {
  defaultPrevented: boolean; button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; nativeEvent: { isTrusted: boolean };
}) {
  return event.nativeEvent.isTrusted && !event.defaultPrevented && event.button === 0 &&
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
