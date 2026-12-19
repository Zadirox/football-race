'use client';

import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Grinch } from './Grinch';
import type { EggVisualState } from './types';
import { isMuted } from '@/lib/audio';
import { GRINCH_EGG, type GrinchEggCue } from './grinch-egg';

function Driver({
  state,
  active,
  startedAt,
}: {
  state: React.RefObject<EggVisualState>;
  active: boolean;
  startedAt: number;
}) {
  const reduced = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
    [],
  );
  useFrame(({ clock }) => {
    const elapsed = active ? Math.max(0, performance.now() / 1000 - startedAt) : 0;
    Object.assign(state.current, {
      phase: active ? 'active' : 'idle',
      elapsed,
      time: clock.elapsedTime,
      reduced,
      aimX: 0,
      aimZ: 1,
      frozen: false,
    });
  }, -4);
  return <Grinch state={state} />;
}

/** The accepted Master sculpture, framed for the map and for the activation scene. */
export function GrinchFigure({ active = false, startedAt = 0 }: { active?: boolean; startedAt?: number }) {
  const state = useRef<EggVisualState>({
    phase: 'idle',
    elapsed: 0,
    time: 0,
    reduced: false,
    aimX: 0,
    aimZ: 1,
  });
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0.45, 1.6], fov: 36, near: 0.04, far: 20 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      style={{ background: 'transparent' }}
      aria-hidden="true"
    >
      <hemisphereLight args={['#d8ecff', '#65718b', 2.45]} />
      <directionalLight color="#ffd6a9" intensity={2.7} position={[-4, 9, -3]} />
      <group position={[-0.5, -0.1, 0]} scale={0.62}>
        <Driver state={state} active={active} startedAt={startedAt} />
      </group>
    </Canvas>
  );
}

let bufferCache = new Map<string, AudioBuffer>();

export function playGrinchCues(cues: readonly GrinchEggCue[]): () => void {
  if (typeof window === 'undefined' || isMuted()) return () => {};
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return () => {};
  const ctx = new Ctor();
  void ctx.resume().catch(() => {});
  const startedAt = ctx.currentTime + 0.03;
  const sources: AudioBufferSourceNode[] = [];
  let cancelled = false;
  const load = async (file: string) => {
    const url = GRINCH_EGG.soundRoot + file;
    const cached = bufferCache.get(url);
    if (cached) return cached;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Egg audio ${response.status}`);
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    bufferCache.set(url, buffer);
    return buffer;
  };
  void Promise.all(cues.map((cue) => load(cue.file).then((buffer) => ({ cue, buffer }))))
    .then((loaded) => {
      if (cancelled) return;
      for (const { cue, buffer } of loaded) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = cue.gain * GRINCH_EGG.volume;
        const panner = ctx.createStereoPanner();
        panner.pan.value = cue.pan;
        source.connect(gain).connect(panner).connect(ctx.destination);
        source.start(startedAt + cue.at);
        sources.push(source);
      }
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    for (const source of sources) {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
    }
    void ctx.close().catch(() => {});
  };
}
