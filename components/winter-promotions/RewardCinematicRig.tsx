'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AnimationMixer, Box3, Sphere, Vector3, LoopOnce, type AnimationAction, type AnimationClip, type DirectionalLight, type Group, type Object3D } from 'three';
import { caseCinematicFrame, packCinematicFrame, prepareCaseTracks, rewardCameraFrame, rewardShotProgress, type RewardCinematicPhase, type RewardCinematicPlayback } from './cinematic-timeline';

export type RewardCinematicStatus = RewardCinematicPhase | 'unavailable';

/** Presentation only: it never receives cards, a grant ID, RNG state or a server action. */
export function RewardCinematicRig({ root, model, keyLight, clips, playback, onPhase }: {
  root: React.RefObject<Group | null>;
  keyLight: React.RefObject<DirectionalLight | null>;
  model: Object3D;
  clips: readonly AnimationClip[];
  playback: RewardCinematicPlayback;
  onPhase: (phase: RewardCinematicStatus) => void;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const camera = useThree(state => state.camera);
  const size = useThree(state => state.size);
  const framing = useRef(new Sphere());
  const target = useMemo(() => new Vector3(), []);
  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  const tracks = useMemo(() => prepareCaseTracks(clips), [clips]);
  const flap = useMemo(() => model.getObjectByName('flap'), [model]);
  const tearLine = useMemo(() => model.getObjectByName('tear-line'), [model]);
  const state = useRef<{ elapsed: number; action: AnimationAction | null; phase: RewardCinematicStatus | null }>({
    elapsed: 0, action: null, phase: null,
  });
  const receiver = useRef(onPhase);
  receiver.current = onPhase;

  useEffect(() => {
    const stage = root.current;
    const priorPosition = camera.position.clone();
    const priorRotation = camera.quaternion.clone();
    new Box3().setFromObject(model).getBoundingSphere(framing.current);
    const flapY = flap?.position.y ?? 0;
    const flapPitch = flap?.rotation.x ?? 0;
    const tearVisible = tearLine?.visible ?? true;
    const position = stage?.position.clone();
    const rotation = stage?.rotation.clone();
    const light = keyLight.current;
    const baseLight = light?.intensity ?? 3;
    state.current = { elapsed: 0, action: null, phase: null };
    invalidate();
    return () => {
      camera.position.copy(priorPosition);
      camera.quaternion.copy(priorRotation);
      camera.updateMatrixWorld();
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      if (flap) { flap.position.y = flapY; flap.rotation.x = flapPitch; }
      if (tearLine) tearLine.visible = tearVisible;
      if (stage && position && rotation) { stage.position.copy(position); stage.rotation.copy(rotation); }
      if (light) light.intensity = baseLight;
      invalidate();
    };
  }, [camera, flap, invalidate, keyLight, mixer, model, playback, root, tearLine]);

  useFrame((_, delta) => {
    const s = state.current;
    if (s.phase === 'complete' || s.phase === 'unavailable') return;
    const stage = root.current;
    if (!stage) return;
    let phase: RewardCinematicStatus;
    if (playback.kind === 'promotion' && flap) {
      const frame = packCinematicFrame(s.elapsed, playback.reduced);
      phase = frame.phase;
      stage.position.y = frame.lift;
      stage.rotation.y = frame.yaw;
      stage.rotation.x = frame.pitch;
      flap.position.y = .73 + frame.flapLift; // Exact registered target pivot, plus documented fallback motion.
      flap.rotation.x = frame.flapPitch;
      if (tearLine) tearLine.visible = frame.flapLift < .015;
      if (keyLight.current) keyLight.current.intensity = frame.keyLight;
    } else if (playback.kind === 'briefcase' && tracks) {
      const frame = caseCinematicFrame(s.elapsed, tracks, playback.reduced);
      phase = frame.phase;
      const active = s.action;
      if (!active || active.getClip() !== frame.clip) {
        active?.stop();
        s.action = mixer.clipAction(frame.clip).reset().setLoop(LoopOnce, 1);
        s.action.clampWhenFinished = true;
        s.action.play();
        s.action.paused = true;
      }
      if (s.action) s.action.time = frame.time;
      mixer.update(0); // Sample the original clips at independently reproducible frame times.
    } else {
      phase = 'unavailable';
    }
    if (phase !== 'unavailable' && 'fov' in camera && typeof camera.fov === 'number') {
      const progress = rewardShotProgress(playback.kind, s.elapsed, phase, tracks);
      const shot = rewardCameraFrame(playback.kind, phase, progress, playback.reduced);
      const vertical = camera.fov * Math.PI / 360;
      const horizontal = Math.atan(Math.tan(vertical) * Math.max(.45, size.width / Math.max(1, size.height)));
      const distance = Math.max(.08, framing.current.radius) * shot.distance / Math.sin(Math.min(vertical, horizontal));
      target.copy(framing.current.center);
      target.y += framing.current.radius * shot.targetLift;
      camera.position.set(target.x + Math.sin(shot.angle) * Math.cos(shot.elevation) * distance,
        target.y + Math.sin(shot.elevation) * distance,
        target.z + Math.cos(shot.angle) * Math.cos(shot.elevation) * distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
    }
    if (s.phase !== phase) {
      s.phase = phase;
      receiver.current(phase);
    }
    if (phase !== 'complete' && phase !== 'unavailable') {
      s.elapsed += Math.min(Math.max(0, delta), .07);
      invalidate();
    }
  });
  return null;
}
