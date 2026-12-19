'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import type { WinterMapCosmeticLoadout } from '@/lib/game/winter-cosmetics-map';
import type { MapTransform } from '../map/usePanZoom';
import { MapCosmeticBoundary, MapCosmeticModel } from './MapCosmeticModels';
import { contactFragment, contactVertex } from './soft-contact';
import { Aura61 } from './master-vfx/visual-v61/Aura61';
import { TokenTrail62 } from './master-vfx/visual-v62/trails';
import type { RefObject } from 'react';

export type WinterMapCosmeticActor = {
  profileId: string;
  loadout: WinterMapCosmeticLoadout;
  exclusiveAura: boolean;
  walking: boolean;
};
const ignoreReady = () => {};

function Actor({ actor, transform, reduced }: {
  actor: WinterMapCosmeticActor;
  transform: RefObject<MapTransform>;
  reduced: boolean;
}) {
  const anchor = useRef<Group>(null);
  const model = useRef<Group>(null);
  const bodyFrame = useRef<Group>(null);
  const contactUniforms = useMemo(() => ({ strength: { value: .34 } }), []);
  const marker = useRef<HTMLElement | null>(null);
  const loaded = useRef(false);
  const ready = useCallback((value: boolean) => {
    loaded.current = value;
    if (!value) {
      marker.current?.removeAttribute('data-winter-token-model');
      if (bodyFrame.current) bodyFrame.current.visible = false;
    }
  }, []);
  const g = useMemo(() => ({ ray: new Raycaster(), ndc: new Vector2(), plane: new Plane(new Vector3(0, 1, 0), -.162) }), []);
  useEffect(() => () => { marker.current?.removeAttribute('data-winter-token-model'); }, []);
  useFrame(({ camera, size, gl }) => {
    const target = anchor.current;
    if (!target || !(camera instanceof OrthographicCamera)) return;
    if (!marker.current?.isConnected) {
      marker.current = document.querySelector<HTMLElement>(`[data-map-token="${CSS.escape(actor.profileId)}"]`);
    }
    const node = marker.current;
    const rect = node?.getBoundingClientRect();
    const frame = gl.domElement.getBoundingClientRect();
    target.visible = Boolean(rect && rect.width && size.width && size.height &&
      rect.right >= frame.left && rect.bottom >= frame.top && rect.left <= frame.right && rect.top <= frame.bottom);
    if (!rect || !target.visible) {
      // Off-screen wins over prior position; the authored trail detects the
      // resulting discontinuity rather than connecting across the map.
      target.position.set(1e4, .162, 1e4);
      node?.removeAttribute('data-winter-token-model');
      return;
    }
    const x = rect.left - frame.left + rect.width * .5;
    const y = rect.top - frame.top + rect.height * .69;
    g.ndc.set(x / size.width * 2 - 1, 1 - y / size.height * 2);
    camera.updateMatrixWorld();
    g.ray.setFromCamera(g.ndc, camera);
    if (!g.ray.ray.intersectPlane(g.plane, target.position)) return;
    const token = actor.loadout.token;
    if (model.current && token && loaded.current) {
      const worldWidth = rect.width * (camera.right - camera.left) / size.width;
      const zoomRatio = Math.max(0, Math.min(1, (transform.current.scale - 1) / 4.25));
      model.current.scale.setScalar(worldWidth * (1.20 - zoomRatio * .07));
      if (bodyFrame.current) bodyFrame.current.visible = true;
      if (node?.getAttribute('data-winter-token-model') !== token) node?.setAttribute('data-winter-token-model', token);
    }
  }, -3);

  const { token, aura, trail } = actor.loadout;
  const radius = .118;
  const zoom = transform.current.scale;
  return <>
    <group ref={anchor} visible={false}>
      {token && <group ref={model}>
        <group ref={bodyFrame} visible={false}>
          {/* Model-local contact, with no change to the shared aura/trail origin. */}
          <mesh position={[0, -.004, .032]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.08, .9]} />
            <shaderMaterial vertexShader={contactVertex} fragmentShader={contactFragment}
              uniforms={contactUniforms} transparent depthWrite={false} />
          </mesh>
          <group rotation={[-.64, -.32, 0]}>
            <MapCosmeticBoundary key={token}><Suspense fallback={null}><MapCosmeticModel family="tokens" id={token} onReady={ready} /></Suspense></MapCosmeticBoundary>
          </group>
        </group>
      </group>}
    </group>
    {aura && !actor.exclusiveAura && <Aura61 id={aura} target={anchor} radius={radius} quality="low" zoom={zoom}
      moving={actor.walking} paused={false} reduced={reduced} onReady={ignoreReady} />}
    {trail && <TokenTrail62 reborn elite id={trail} target={anchor} radius={radius} quality="low" intensity={.82}
      active={actor.walking && !reduced} reducedMotion={reduced} paused={false} zoom={zoom} resetKey={trail} />}
  </>;
}

export function WinterMapCosmetics({ actors, transform, reduced }: {
  actors: readonly WinterMapCosmeticActor[];
  transform: RefObject<MapTransform>;
  reduced: boolean;
}) {
  return <>
    {actors.some((actor) => actor.loadout.token) && <>
    <ambientLight color="#c6dce5" intensity={1.18} />
    <directionalLight color="#ffe7ca" position={[2.8, 7, 3.8]} intensity={2.25} />
    <directionalLight color="#95ceff" position={[-3, 5, -2.5]} intensity={1.2} />
    </>}
    {actors.map((actor) => <Actor key={actor.profileId} {...{ actor, transform, reduced }} />)}
  </>;
}
