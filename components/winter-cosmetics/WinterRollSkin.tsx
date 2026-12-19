'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Group, Mesh } from 'three';
import { contactFragment, contactVertex } from './soft-contact';
import { DIE_REST, settleDie, tumbleDie } from './roll-motion';
import type { WinterCosmeticKey } from '@/lib/game/winter-cosmetics-map';
import { MapCosmeticBoundary, MapCosmeticModel } from './MapCosmeticModels';

function RollModel({ id, active, settled, reduced, onDrawn }: {
  id: WinterCosmeticKey; active: boolean; settled: boolean; reduced: boolean; onDrawn: (ready: boolean) => void;
}) {
  const pivot = useRef<Group>(null);
  const shadow = useRef<Mesh>(null);
  const shadowUniforms = useMemo(() => ({ strength: { value: .42 } }), []);
  const motion = useRef({ phase: 'idle', elapsed: 0, from: DIE_REST, current: DIE_REST });
  const loaded = useRef(false);
  const drawn = useRef(false);
  const [markLoaded] = useState(() => (ready: boolean) => { loaded.current = ready; });
  useFrame(({ gl, scene, camera }, dt) => {
    const model = pivot.current;
    if (!model || !loaded.current || gl.getContext().isContextLost()) return;
    const phase = !active ? 'idle' : reduced ? 'static' : settled ? 'settled' : 'tumble';
    const track = motion.current;
    if (track.phase !== phase) {
      track.from = track.current;
      track.elapsed = 0;
      track.phase = phase;
    }
    const pose = phase === 'tumble' ? tumbleDie(track.elapsed)
      : phase === 'settled' ? settleDie(track.from, track.elapsed) : DIE_REST;
    track.current = pose;
    track.elapsed += Math.min(dt, .05);
    model.rotation.set(pose.rx, pose.ry, pose.rz);
    model.position.set(pose.x, pose.y - .06, 0);
    if (shadow.current) {
      shadow.current.position.x = pose.x;
      shadow.current.scale.set(1 + pose.y, .52 + pose.y * .38, 1);
      shadowUniforms.strength.value = .42 * pose.shadow;
    }
    // Own the normal R3F draw for this tiny Canvas. Mark readiness only after
    // drawing the real model/textures in the very context that reveals it.
    gl.render(scene, camera);
    if (!drawn.current) { drawn.current = true; onDrawn(true); }
  }, 1);
  return <>
    <mesh ref={shadow} position={[0, -.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[1.3, 1.3]} />
      <shaderMaterial vertexShader={contactVertex} fragmentShader={contactFragment} uniforms={shadowUniforms} transparent depthWrite={false} />
    </mesh>
    <group ref={pivot}><MapCosmeticModel family="dice" id={id} onReady={markLoaded} /></group>
  </>;
}

/** Decoration only: the accepted result remains the text outside Canvas. */
export default function WinterRollSkin({ id, active, settled, result }: {
  id: WinterCosmeticKey; active: boolean; settled: boolean; result?: number;
}) {
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [contextEpoch, setContextEpoch] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(query.matches);
    const lost = () => setReady(false);
    const restore = () => setContextEpoch((value) => value + 1);
    const node = host.current;
    sync();
    query.addEventListener('change', sync);
    node?.addEventListener('webglcontextlost', lost, true);
    node?.addEventListener('webglcontextrestored', restore, true);
    return () => {
      query.removeEventListener('change', sync);
      node?.removeEventListener('webglcontextlost', lost, true);
      node?.removeEventListener('webglcontextrestored', restore, true);
    };
  }, []);
  return <div ref={host} className="winter-roll-skin" data-winter-dice-preloaded={ready ? id : undefined}
    data-winter-dice-model={ready && active ? id : undefined} aria-hidden="true">
    <MapCosmeticBoundary key={id}><Canvas camera={{ position: [0, .53, 2.65], fov: 36 }} dpr={[1, 1.5]}
      frameloop={active ? 'always' : 'demand'} fallback={null}>
      <hemisphereLight args={['#e2f1ff', '#413142', 1.38]} />
      <directionalLight color="#ffe3bd" position={[2, 4, 3]} intensity={2.45} />
      <directionalLight color="#9edfff" position={[-4, 1, 2]} intensity={1.08} />
      <Suspense fallback={null}><RollModel key={contextEpoch} id={id} active={active} settled={settled} reduced={reduced} onDrawn={setReady} /></Suspense>
    </Canvas></MapCosmeticBoundary>
    {ready && active && result !== undefined && <span className="winter-roll-skin__result" data-winter-dice-number={result}>{result}</span>}
  </div>;
}
