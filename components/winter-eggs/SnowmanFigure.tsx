'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Snowman } from './Snowman';
import { SNOWMAN_CUES } from './snowman-egg';
import type { EggPhase, EggVisualState } from './types';

const DURATION = 2.72;
type Cue = { file: string; at: number; gain?: number; pan?: number };

function cueWindow(cues: readonly Cue[], duration: number) {
  const last = cues.reduce((end, cue) => Math.max(end, cue.at + 1.6), duration);
  return Math.max(duration, last + 0.12);
}

function playCues(cues: readonly Cue[]) {
  if (typeof window === 'undefined') return () => undefined;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => undefined;
  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') { void ctx.resume().catch(() => undefined); }
  const timers: number[] = [];
  for (const cue of cues) {
    timers.push(window.setTimeout(async () => {
      try {
        const res = await fetch(cue.file);
        if (!res.ok) return;
        const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = cue.gain ?? 0.45;
        const stereo = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
        if (stereo) { stereo.pan.value = cue.pan ?? 0; source.connect(gain).connect(stereo).connect(ctx.destination); }
        else { source.connect(gain).connect(ctx.destination); }
        source.start();
      } catch { /* decorative */ }
    }, Math.max(0, cue.at * 1000)));
  }
  return () => { for (const t of timers) window.clearTimeout(t); void ctx.close().catch(() => undefined); };
}

function Driver({ phase, startedAt }: { phase: EggPhase; startedAt: number }) {
  const state = useRef<EggVisualState>({ phase: 'idle', elapsed: 0, time: 0, reduced: false, aimX: 0, aimZ: 1 });
  useFrame(({ clock }, dt) => {
    const s = state.current;
    if (s.phase !== phase) { s.phase = phase; s.elapsed = 0; } else { s.elapsed += Math.min(0.1, dt); }
    s.time = clock.elapsedTime;
    s.reduced = false;
    s.frozen = false;
    if (phase === 'active') s.elapsed = Math.max(0, (performance.now() - startedAt) / 1000);
  });
  return <Snowman state={state} />;
}

export function SnowmanFigure({ active, reduced }: { active: boolean; reduced?: boolean }) {
  const [phase, setPhase] = useState<EggPhase>('idle');
  const [startedAt, setStartedAt] = useState(0);

  useEffect(() => {
    if (!active || reduced) return;
    setPhase('active');
    setStartedAt(performance.now());
    const stop = playCues(SNOWMAN_CUES as unknown as Cue[]);
    const done = window.setTimeout(() => setPhase('idle'), cueWindow(SNOWMAN_CUES as unknown as Cue[], DURATION) * 1000);
    return () => { window.clearTimeout(done); stop(); };
  }, [active, reduced]);

  const viewPhase: EggPhase = reduced ? 'idle' : phase;
  return (
    <Canvas dpr={[1, 2]} camera={{ position: [0, 0.45, 1.7], fov: 38, near: 0.04, far: 20 }} gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }} style={{ background: 'transparent' }} aria-hidden="true">
      <hemisphereLight args={['#d8ecff', '#65718b', 2.4]} />
      <directionalLight color="#ffd6a9" intensity={2.6} position={[-4, 9, -3]} />
      <group position={[0, -0.45, 0]} scale={0.95}>
        <Suspense fallback={null}>
          <Driver phase={viewPhase} startedAt={startedAt} />
        </Suspense>
      </group>
    </Canvas>
  );
}
