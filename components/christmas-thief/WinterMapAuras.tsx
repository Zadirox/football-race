'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { isRewardCinematicActive, subscribeRewardCinematic } from '@/lib/audio';
import type { PlayerView } from '@/lib/types';
import { createChristmasThiefAura } from './AuraEngine';
import { getVfxReadability } from '../vfx-readability/profile';
import type { MapTransform } from '../map/usePanZoom';

function MapAura({ profileId, transform, reduced }: { profileId: string; transform: RefObject<MapTransform>; reduced: boolean }) {
  const model = useRef<ReturnType<typeof createChristmasThiefAura> | null>(null);
  const marker = useRef<HTMLElement | null>(null);
  const [geometry] = useState(() => ({
    plane: new Plane(new Vector3(0, 1, 0), -.14),
    ray: new Raycaster(),
    ndc: new Vector2(),
    location: new Vector3(),
    facing: new Vector3(),
    previous: new Vector3(),
    direction: new Vector3(),
    initialized: false,
  }));

  useEffect(() => {
    const effect = createChristmasThiefAura({ detail: 'map', quality: 'low' });
    effect.group.visible = false;
    model.current = effect;
    return () => {
      effect.group.removeFromParent();
      effect.dispose();
      model.current = null;
    };
  }, []);

  useFrame(({ size, camera, scene, gl }, delta) => {
    const effect = model.current;
    if (!effect || !(camera instanceof OrthographicCamera)) return;
    if (!effect.group.parent) scene.add(effect.group);
    if (!marker.current?.isConnected) {
      marker.current = document.querySelector<HTMLElement>(`[data-map-token="${CSS.escape(profileId)}"]`);
    }
    const box = marker.current?.getBoundingClientRect();
    const frame = gl.domElement.getBoundingClientRect();
    const visible = Boolean(box && box.width && box.right >= frame.left && box.bottom >= frame.top && box.left <= frame.right && box.top <= frame.bottom);
    effect.group.visible = visible;
    if (!box || !visible) {
      geometry.initialized = false;
      return;
    }
    // Anchor near token base (not center) so aura reads as ground effect around feet.
    const x = box.left - frame.left + box.width / 2;
    const y = box.top - frame.top + box.height * 0.82;
    geometry.ndc.set(x / size.width * 2 - 1, 1 - y / size.height * 2);
    geometry.ray.setFromCamera(geometry.ndc, camera);
    if (!geometry.ray.ray.intersectPlane(geometry.plane, geometry.location)) return;
    effect.group.position.copy(geometry.location);

    const mapCover = Math.max(size.width / 4096, size.height / 2048);
    const zoom = transform.current.scale / mapCover;
    const profile = getVfxReadability(zoom);
    // Proportional to token width in world units (existing adaptation system).
    // Protective cap is in profile.auraScale; far zoom gets a calmer/smaller ratio.
    const tokenWorldWidth = box.width * (camera.right - camera.left) / size.width;
    const scale = tokenWorldWidth * profile.auraScale;
    effect.group.scale.setScalar(scale);
    geometry.direction.subVectors(geometry.location, geometry.previous);
    if (!geometry.initialized || geometry.direction.length() > scale * 4) geometry.direction.set(0, 0, 0);
    geometry.previous.copy(geometry.location);
    geometry.initialized = true;
    geometry.facing.copy(camera.position).sub(geometry.location);
    effect.update({
      dt: delta, reducedMotion: reduced, moving: geometry.direction.lengthSq() > 0.00006,
      direction: geometry.direction, cameraDirection: geometry.facing,
      viewport: size.height * gl.getPixelRatio(), quota: effect.demand,
      readability: { enabled: true, zoom },
    });
  });
  return null;
}

export function WinterMapAuras({ players, transform, reduced }: {
  players: readonly PlayerView[];
  transform: RefObject<MapTransform>;
  reduced: boolean;
}) {
  const cinematic = useSyncExternalStore(subscribeRewardCinematic, isRewardCinematicActive, () => false);
  if (cinematic) return null;
  return players.map(({ profileId }) => <MapAura key={profileId} profileId={profileId} transform={transform} reduced={reduced} />);
}
