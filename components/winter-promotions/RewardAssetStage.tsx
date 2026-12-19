'use client';

import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bounds, OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AnimationMixer, LoopOnce, type AnimationAction, type DirectionalLight, type Group } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { usePreviewWebGL } from '@/components/winter-cosmetics/preview-webgl';
import type { CaseClip } from './reward-assets';
import { rewardPosterBeats, type RewardCinematicPlayback } from './cinematic-timeline';
import { RewardCinematicRig, type RewardCinematicStatus } from './RewardCinematicRig';

type Playback = Readonly<{ clip: CaseClip; serial: number; reduced: boolean }>;

type StageProps = {
  path: string;
  playback: Playback | null;
  poster?: string;
  cinematic?: RewardCinematicPlayback | null;
  onPhase?: (phase: RewardCinematicStatus) => void;
};

function Asset({ path, playback, cinematic, onPhase, keyLight }: StageProps & {
  keyLight: React.RefObject<DirectionalLight | null>;
}) {
  const root = useRef<Group>(null);
  const { scene, animations } = useGLTF(path, false, false);
  const object = useMemo(() => clone(scene), [scene]);
  const mixer = useMemo(() => new AnimationMixer(object), [object]);
  const current = useRef<AnimationAction | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (!playback) return;
    const source = animations.find((clip) => clip.name === playback.clip);
    if (!source) return;
    mixer.stopAllAction();
    const action = mixer.clipAction(source).reset().setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    current.current = action;
    if (playback.reduced) mixer.update(source.duration);
    invalidate();
    return () => { current.current = null; action.stop(); mixer.uncacheAction(source, object); };
  }, [animations, invalidate, mixer, object, playback]);

  useFrame((_, delta) => {
    if (!playback || playback.reduced) return;
    if (!current.current?.isRunning()) return;
    mixer.update(Math.min(delta, .07));
    if (current.current.isRunning()) invalidate();
  });

  // Geometry, textures and materials belong to the shared GLTF Loader cache.
  return <group ref={root}>
    <primitive object={object} dispose={null} />
    {cinematic && onPhase && <RewardCinematicRig
      key={cinematic.serial}
      root={root}
      keyLight={keyLight}
      model={object}
      clips={animations}
      playback={cinematic}
      onPhase={onPhase}
    />}
  </group>;
}

function Unavailable({ poster, cinematic, onPhase }: Pick<StageProps, 'poster' | 'cinematic' | 'onPhase'>) {
  useEffect(() => {
    if (!cinematic || !onPhase) return;
    const timers = rewardPosterBeats(cinematic.kind, cinematic.reduced)
      .map(beat => window.setTimeout(() => onPhase(beat.phase), beat.at * 1000));
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [cinematic, onPhase]);
  return <div role="status" style={{ display: 'grid', alignContent: 'center', justifyItems: 'center', gap: '.35rem', height: '100%', textAlign: 'center', padding: '1rem' }}>
    {poster && <img src={poster} alt="Утверждённая иконка" style={{ width: 'min(42%, 200px)', height: 'auto' }} />}
    <p>3D-предпросмотр недоступен на этом устройстве.</p>
  </div>;
}
class StageBoundary extends Component<Pick<StageProps, 'path' | 'poster' | 'cinematic' | 'onPhase'> & { children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(previous: Readonly<{ path: string; poster?: string }>) {
    if (previous.path !== this.props.path && this.state.failed) this.setState({ failed: false });
  }
  render() { return this.state.failed ? <Unavailable poster={this.props.poster} cinematic={this.props.cinematic} onPhase={this.props.onPhase} /> : this.props.children; }
}

export function RewardAssetStage({ path, playback, cinematic, onPhase, poster }: StageProps) {
  const keyLight = useRef<DirectionalLight>(null);
  const [unavailable, setUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setUnavailable(true), []);
  const canRender = usePreviewWebGL(markUnavailable);
  // An error boundary covers GLB/runtime failures, not devices with no WebGL2.
  // Never create a live renderer on those devices: use the approved poster.
  if (!canRender) return unavailable ? <Unavailable poster={poster} cinematic={cinematic} onPhase={onPhase} /> : null;
  return (
    <StageBoundary path={path} poster={poster} cinematic={cinematic} onPhase={onPhase}>
      <Canvas
        dpr={[1, 1.5]}
        frameloop="demand"
        fallback={null}
        camera={{ position: [3.3, 2.2, 4], fov: 40 }}
        gl={{ alpha: true, antialias: true }}
      >
        <hemisphereLight args={['#fff2dc', '#38536c', 1.65]} />
        <directionalLight ref={keyLight} position={[3, 4, 5]} intensity={3} />
        <directionalLight position={[-3, 1, -3]} intensity={2} color="#c6e4ff" />
        {!cinematic && <OrbitControls makeDefault enablePan={false} minDistance={.15} maxDistance={25} />}
        <Suspense fallback={null}>
          <Bounds key={path} fit={!cinematic} clip={!cinematic} observe={!cinematic} margin={1.35}>
            <Asset path={path} playback={playback} cinematic={cinematic} onPhase={onPhase} keyLight={keyLight} />
          </Bounds>
        </Suspense>
      </Canvas>
    </StageBoundary>
  );
}
