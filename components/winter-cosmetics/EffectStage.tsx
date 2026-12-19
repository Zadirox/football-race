'use client';

import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Group, NoToneMapping, OrthographicCamera, SRGBColorSpace } from 'three';
import { ChristmasThiefAura } from '@/components/christmas-thief/Aura';
import { Aura61 } from './master-vfx/visual-v61/Aura61';
import { TokenTrail62 } from './master-vfx/visual-v62/trails';
import type { WinterEffectFamily, WinterEffectId } from './effects';
import { FittingArtifact } from './ModelStage';
import { FittingPitch } from './ClubRoom';
import { usePreviewWebGL } from './preview-webgl';

export type FittingEffectSet = { tokenUrl?: string; trail?: WinterEffectId; aura?: WinterEffectId; run: number };

class EffectBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function CameraFit({ family, auraCloseUp, fitting }: { family: WinterEffectFamily; auraCloseUp: boolean; fitting: boolean }) {
  const { camera, size } = useThree();
  useEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return;
    camera.position.set(0, 12, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    // Orthographic zoom keeps the authored radius in map units and avoids
    // visual stretching when the mobile stage changes aspect.
    const framing = !fitting && family === 'auras' && auraCloseUp ? 1.30 : 1.60;
    camera.zoom = Math.max(1, Math.min(size.width / (fitting || family === 'trails' ? 3.8 : framing + .05), size.height / framing));
    camera.updateProjectionMatrix();
  }, [camera, size.height, size.width, family, auraCloseUp, fitting]);
  return null;
}

function EffectRig({ family, id, moving, reduced, onReady, onError, rareSignal, fitting }: {
  family: WinterEffectFamily; id: WinterEffectId; moving: boolean; reduced: boolean; onReady: () => void; onError: () => void; rareSignal: number; fitting?: FittingEffectSet;
}) {
  const rider = useRef<Group>(null);
  const elapsed = useRef(0);
  const auraLoaded = useRef(false);
  const fittingRun = useRef(0);
  const inMotion = useRef(false);
  const [fittingMoving, setFittingMoving] = useState(false);
  const [readyModelUrl, setReadyModelUrl] = useState<string>();
  const modelReady = !fitting?.tokenUrl || readyModelUrl === fitting.tokenUrl;
  const [effectReady, setEffectReady] = useState(false);
  const artifactReady = useCallback(() => setReadyModelUrl(fitting?.tokenUrl), [fitting?.tokenUrl]);
  const chosenTrail = family === 'trails' ? id : fitting?.trail;
  const chosenAura = family === 'auras' ? id : fitting?.aura;
  const inPlay = fitting ? fittingMoving : moving;
  const radius = fitting ? .167 : .118;
  useEffect(() => { if (modelReady && effectReady) onReady(); }, [modelReady,effectReady,onReady]);
  useEffect(() => {
    if (!fitting?.run) return;
    if (reduced) {
      rider.current?.position.set(.88,0,.24);
      return;
    }
    fittingRun.current = 0;
    inMotion.current = true;
    setFittingMoving(true);
  }, [fitting?.run,reduced]);
  const readyAura = useCallback((ready: WinterEffectId | null) => {
    if (ready === chosenAura) { auraLoaded.current = true; setEffectReady(true); }
  }, [chosenAura]);
  useEffect(() => {
    if (family === 'trails' || id === 'christmas-thief') { setEffectReady(true); return; }
    const timeout = window.setTimeout(() => { if (!auraLoaded.current) onError(); }, 9000);
    return () => window.clearTimeout(timeout);
  }, [family, id, onError]);
  useFrame((_, dt) => {
    const target = rider.current;
    if (!target || document.hidden) return;
    if (fitting) {
      if (!inMotion.current) return;
      const t = Math.min(1, (fittingRun.current += Math.min(dt,.065))/2.55);
      target.position.set(-1.28+2.56*t,0,-.28+.57*t+.21*Math.sin(Math.PI*2*t));
      if (t===1) {inMotion.current=false;setFittingMoving(false);}
      return;
    }
    if (moving) elapsed.current += Math.min(dt, .065) * (reduced ? .55 : 1);
    const t = elapsed.current * 1.95;
    const amount = family === 'auras' ? .19 : 1.10;
    target.position.set(Math.sin(t) * amount, .162, Math.sin(t * 2) * amount * .24);
  }, -10);

  return <>
    {/* Identical neutral test token from Master scene.tsx. The loop is a
      visual audition route only; never drives a real map position or grant. */}
    <group ref={rider} position={fitting ? [0,0,0] : [0,.162,0]}>
      {fitting?.tokenUrl ? <FittingArtifact key={fitting.tokenUrl} url={fitting.tokenUrl} onReady={artifactReady} onError={onError} /> : <>
      <mesh position={[0, .047, 0]}><cylinderGeometry args={[.105, .121, .09, 32]}/><meshBasicMaterial color="#294862" toneMapped={false}/></mesh>
      <mesh position={[0, .092, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[.085, .11, 32]}/><meshBasicMaterial color="#fada97" toneMapped={false}/></mesh>
      <mesh position={[0, .096, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[.081, 30]}/><meshBasicMaterial color="#101c2a" toneMapped={false}/></mesh>
      <mesh position={[0, .099, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}><circleGeometry args={[.043, 5]}/><meshBasicMaterial color="#eff2e3" toneMapped={false}/></mesh>
      </>}
    </group>
    {fitting && <><hemisphereLight args={['#dbeeff','#2b3c58',1.64]} /><directionalLight position={[2,4,2]} color="#ffdcac" intensity={2.2} /></>}
    {chosenAura === 'christmas-thief' ? <>
      <ambientLight intensity={.88} color="#c2dedc" />
      <hemisphereLight args={['#f5ecd0','#334562',1.25]} />
      <directionalLight position={[2,4,1]} color="#fff4e0" intensity={2.2} />
      <directionalLight position={[-3,2,-3]} color="#52b4ba" intensity={1.05} />
      <ChristmasThiefAura target={rider} radius={radius} moving={inPlay} quality="high" reducedMotion={reduced} detail={fitting ? "map" : "close"} readability={fitting ? {enabled:true,zoom:5.25} : undefined} rareSignal={rareSignal} />
    </> : chosenAura ? <Aura61 id={chosenAura} target={rider} radius={radius} moving={inPlay} paused={false} reduced={reduced} quality="high" zoom={1} onReady={readyAura} /> : null}
    {chosenTrail && chosenTrail !== 'christmas-thief' && <TokenTrail62 reborn elite id={chosenTrail} target={rider} radius={radius} active={inPlay} quality="high" intensity={.84}
          reducedMotion={reduced} paused={false} zoom={1} resetKey={`${chosenTrail}:${fitting?.run ?? 0}`} />}
  </>;
}

export default function EffectStage({ family, id, moving, onReady, onError, rareSignal = 0, auraCloseUp = false, fitting, niche = false }: {
  family: WinterEffectFamily; id: WinterEffectId; moving: boolean; onReady: () => void; onError: () => void; rareSignal?: number; auraCloseUp?: boolean; fitting?: FittingEffectSet; niche?: boolean;
}) {
  const [reduced, setReduced] = useState(false);
  const [hidden, setHidden] = useState(false);
  const capable = usePreviewWebGL(onError);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { setReduced(query.matches); setHidden(document.hidden); };
    sync();
    query.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => { query.removeEventListener('change', sync); document.removeEventListener('visibilitychange', sync); };
  }, []);
  if (!capable) return null;
  return <EffectBoundary onError={onError}>
    <Canvas orthographic camera={{ position: [0, 12, 0], near: .05, far: 30, up: [0, 0, -1] }} dpr={[1, 1.5]}
      frameloop={hidden ? 'never' : 'always'} gl={{ antialias: false }}
      onCreated={({ gl }) => { gl.toneMapping = NoToneMapping; gl.outputColorSpace = SRGBColorSpace; }}
      fallback={null}>
      {!niche && <color attach="background" args={[id === 'christmas-thief' ? '#101f24' : '#101c28']} />}
      <CameraFit family={family} auraCloseUp={auraCloseUp} fitting={!!fitting} />
      {fitting && !niche && <FittingPitch />}
      <EffectRig key={`${family}:${id}`} {...{ family, id, moving, onReady, onError, reduced, rareSignal, fitting }} />
    </Canvas>
  </EffectBoundary>;
}
