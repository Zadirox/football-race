'use client';

import { Component, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Canvas } from '@react-three/fiber';
import { acquireRewardCinematicAudio, getRewardAudioOutput } from '@/lib/audio';
import { ChristmasThiefCinematicLayer } from './reveal/ChristmasThiefCinematicLayer';
import { ChristmasThiefReveal } from './reveal/ChristmasThiefReveal';
import { createChristmasThiefSession, type ChristmasThiefSession } from './reveal/session';

function SkipWhenUnavailable({ session }: { session: ChristmasThiefSession }) {
  useEffect(() => { session.skip(); }, [session]);
  return <p className="christmas-thief-canvas__unavailable" role="status">3D-сцена недоступна на этом устройстве.</p>;
}

class CinemaBoundary extends Component<{ session: ChristmasThiefSession; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    return this.state.failed ? <SkipWhenUnavailable session={this.props.session} /> : this.props.children;
  }
}

export function ChristmasThiefCinema({ onPersonalize, onContinue, muted = false }: {
  onPersonalize: () => void;
  onContinue: () => void;
  muted?: boolean;
}) {
  const [session] = useState(createChristmasThiefSession);
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [canvasSupported] = useState(() => {
    // The fallback DOM child of <canvas> can mount its React effects even when
    // drawing works. Probe capability separately; never skip from that child.
    if (typeof document === 'undefined') return false;
    let context: WebGL2RenderingContext | null = null;
    try {
      context = document.createElement('canvas').getContext('webgl2');
      return Boolean(context);
    } catch { return false; }
    finally { context?.getExtension('WEBGL_lose_context')?.loseContext(); }
  });

  useEffect(() => acquireRewardCinematicAudio(), []);

  return createPortal(
    <>
      <div className="christmas-thief-canvas">
        {canvasSupported ? <CinemaBoundary session={session}>
          <Canvas
            dpr={[1, 1.5]}
            gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
            fallback={<p>3D-сцена недоступна на этом устройстве.</p>}
          >
            <ChristmasThiefCinematicLayer session={session} reduced={reduced} quality="high" creative />
          </Canvas>
        </CinemaBoundary> : <SkipWhenUnavailable session={session} />}
      </div>
      <ChristmasThiefReveal
        session={session}
        reduced={reduced}
        sound={!muted}
        onPersonalize={onPersonalize}
        audioOutput={getRewardAudioOutput}
        onContinue={onContinue}
      />
    </>,
    document.body,
  );
}
