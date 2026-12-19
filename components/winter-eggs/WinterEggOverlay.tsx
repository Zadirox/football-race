'use client';

import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { WinterRouteContact, type WinterMotionView } from "../winter-motion/WinterRouteContact";
import type { PlayerView } from '@/lib/types';
import { WinterMapCosmetics, type WinterMapCosmeticActor } from '../winter-cosmetics/WinterMapCosmetics';
import { WinterMapAuras } from '../christmas-thief/WinterMapAuras';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { NoToneMapping, OrthographicCamera, SRGBColorSpace, TextureLoader } from 'three';
import type { MapTransform } from '../map/usePanZoom';
import { EggWorld } from '../winter-master/easter-eggs/EggWorld';
import { eggMedia, normalizeEggs } from '../winter-master/easter-eggs/config';
import type { SharedEggAudio } from '../winter-master/easter-eggs/audio';
import type { EggActivation, EggAnimation, EggEnvironment } from '../winter-master/easter-eggs/types';
import { MapEnvironment, createCityRuntime, visibleBounds, type CityRuntime } from '../winter-master/map-environment';
import { useDetailMaps } from '../winter-master/detail-textures';
import config from '@/public/art/map/easter-eggs/config.json';
import { ResidentWorld } from '../winter-master/map-residents/ResidentWorld';
import type { CityAudioMixer } from '../winter-master/map-audio/CityAudioMixer';
import { useWinterResidents } from './use-winter-residents';
import { projectWinterCamera } from './world-projection';
import { ResidentsHUD, type ResidentFocus } from '../winter-friends/ResidentsHUD';
import type { ResidentMeetingSchedule } from '../winter-friends/meeting-schedule';
import type { ResidentHitboxSource, ResidentProjectedBounds } from '../winter-friends/hitboxes';
import type { ResidentId } from '../winter-master/map-residents/catalog';
import { useWinterCity } from '../winter-settings/WinterCityProvider';
import { cityMotionReduced } from '@/lib/game/winter-city-settings';

export type WinterEggId = EggAnimation;
export type WinterSceneControls = {
  mixer: CityAudioMixer;
  stadium: () => void;
  cue?: (event: 'stadium' | 'plaza' | 'fire') => void;
  audioOutput: () => SharedEggAudio | null;
};
const ROOT = '/art/map/easter-eggs/';
const chosenResidentArt = () => true;
const TERRAIN = '/art/map/environment/chapter-02/chapter-02-city-night.jpg';
const eggs = normalizeEggs(config).filter((egg) => egg.enabled);

class SceneBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function OverlayCamera({ transform, city, audio }: { transform: RefObject<MapTransform>; city: CityRuntime; audio: CityAudioMixer }) {
  const previous = useRef({ width: 0, height: 0, x: NaN, y: NaN, scale: NaN });
  useFrame(({ camera, size }) => {
    if (!(camera instanceof OrthographicCamera) || size.width <= 0 || size.height <= 0) return;
    const pos = transform.current;
    const p = previous.current;
    if (p.width === size.width && p.height === size.height && p.x === pos.x && p.y === pos.y && p.scale === pos.scale) return;
    Object.assign(p, pos, size);
    const box = projectWinterCamera(size.width, size.height, pos);
    camera.position.set(box.x, 16, box.z);
    camera.up.set(0, 0, -1);
    camera.lookAt(box.x, 0, box.z);
    camera.zoom = 1;
    camera.left = -box.halfWidth;
    camera.right = box.halfWidth;
    camera.top = box.halfHeight;
    camera.bottom = -box.halfHeight;
    camera.updateProjectionMatrix();
    city.settings.viewport = visibleBounds(camera);
    audio.setCamera(.5 + box.x / 20, .5 + box.z / 10, Math.max(1, 5 / box.halfHeight));
  }, -5);
  return null;
}

function SoftwareCadence({ foreground }: { foreground: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (!foreground) return;
    // Keep an affordable compositor idle window on software renderers while
    // drawing the same art, camera, shaders and pixel density.
    invalidate();
    const handle = window.setInterval(invalidate, 125);
    return () => window.clearInterval(handle);
  }, [foreground, invalidate]);
  return null;
}

function WinterCity({ city }: { city: CityRuntime }) {
  const map = useLoader(TextureLoader, TERRAIN);
  useEffect(() => {
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    map.needsUpdate = true;
  }, [map]);
  const details = useDetailMaps();
  return <MapEnvironment runtime={city} map={map} detailMaps={details} creativeEnvironment />;
}

type Props = {
  transform: RefObject<MapTransform>;
  muted: boolean;
  equippedAuras: readonly PlayerView[];
  cosmetics: readonly WinterMapCosmeticActor[];
  routeMotion?: WinterMotionView;
  decorativeScene: EggActivation | null;
  onSceneControls: (controls: WinterSceneControls | null) => void;
  activeEgg: WinterEggId | null;
  hoveredEgg: WinterEggId | null;
  activeStartedAt: number;
  residentMovementBlocked?: boolean;
  onFocusWinterResidentPoint?: ResidentFocus;
  residentMeetingSchedule?: ResidentMeetingSchedule;
};

export function WinterEggOverlay({ transform, muted, equippedAuras, cosmetics, routeMotion, decorativeScene, onSceneControls, activeEgg, hoveredEgg, activeStartedAt, residentMovementBlocked = false, onFocusWinterResidentPoint, residentMeetingSchedule }: Props) {
  const city = useMemo(() => createCityRuntime({ quality: 'high' }), []);
  const env = useRef<EggEnvironment>({ active: null, aim: null, hoveredId: null, enabled: true, reduced: false, scare: false });
  const { audio, residents, voice, viewport } = useWinterResidents(city, env, muted);
  const { settings, connect } = useWinterCity();
  const worldRef = useRef<HTMLDivElement>(null);
  const residentBounds = useRef<ResidentHitboxSource>({});
  const writeResidentBounds = useCallback((id: ResidentId, bounds: ResidentProjectedBounds | null) => {
    residentBounds.current[id] = bounds;
  }, []);
  // Do not mount Fiber while capability is unknown. A disabled WebGL context
  // otherwise throws during layout effects and forces a React boundary recovery.
  const [canvasUnavailable, setCanvasUnavailable] = useState<boolean | null>(null);
  useEffect(() => {
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = document.createElement('canvas').getContext('webgl2');
      setCanvasUnavailable(!gl);
    } catch {
      setCanvasUnavailable(true);
    } finally {
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }, []);
  const onCanvasUnavailable = useCallback(() => setCanvasUnavailable(true), []);
  useEffect(() => {
    const cue: NonNullable<WinterSceneControls['cue']> = (event) => {
      // Trigger from authored secrets; never write a user preference or start a second event loop.
      if (event === 'stadium') city.lightShow();
      else if (event === 'plaza') city.plazaShow();
      else city.fire();
    };
    onSceneControls({ mixer: audio, stadium: city.lightShow, cue, audioOutput: () => audio.getEggAudioOutput() });
    return () => onSceneControls(null);
  }, [audio, city, onSceneControls]);
  useEffect(() => {
    const map = worldRef.current?.closest('.map-canvas');
    if (!map) return;
    const point = (event: Event) => {
      if (!(event instanceof PointerEvent) || event.pointerType === 'touch') return;
      const rect = map.getBoundingClientRect();
      if (rect.width && rect.height) env.current.aim = { u: (event.clientX - rect.left) / rect.width, v: (event.clientY - rect.top) / rect.height };
    };
    const clear = () => { env.current.aim = null; };
    map.addEventListener('pointermove', point, { passive: true });
    map.addEventListener('pointerleave', clear);
    return () => { map.removeEventListener('pointermove', point); map.removeEventListener('pointerleave', clear); };
  }, []);
  const [reduced, setReduced] = useState(false);
  const [foreground, setForeground] = useState(true);
  const [softwareRendering, setSoftwareRendering] = useState(false);
  const [covered, setCovered] = useState(false);
  // Keep the displayed frame underneath a full dialog instead of competing
  // with the active game/preview. Live intro overlays still need the world.
  const sceneHasFocus = Boolean(activeEgg || decorativeScene);
  const worldRunning = foreground && (!covered || sceneHasFocus);
  const residentsBlocked = !foreground || covered || sceneHasFocus || residentMovementBlocked || settings.paused;
  useEffect(() => {
    if (residentsBlocked && residents.inScene()) residents.stop();
  }, [residents, residentsBlocked]);
  // The actual Three scene keeps ownership of its clock while Canvas is available.
  // If WebGL fails, the same authored audio/captions remain playable from the album.
  useEffect(() => {
    if (!canvasUnavailable || residentsBlocked) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      residents.tick(Math.min(.05, (now - last) / 1000));
      last = now;
      residents.syncPositions();
    }, 34);
    return () => window.clearInterval(timer);
  }, [canvasUnavailable, residentsBlocked, residents]);
  useEffect(() => {
    let last = false;
    const sync = () => {
      const coveredNow = Boolean(document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], [data-christmas-cinema="true"]'));
      if (coveredNow === last) return;
      last = coveredNow;
      setCovered(coveredNow);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'aria-modal', 'data-christmas-cinema'] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => connect({ runtime: city, audio, busy: () => Boolean(env.current.active) || residents.inScene() }), [audio, city, connect, residents]);
  useEffect(() => {
    Object.assign(city.settings, {
      quality: settings.quality,
      enabled: { ...settings.layers },
      snow: settings.snow,
      adaptive: settings.adaptive,
      automatic: settings.automatic,
      paused: settings.paused || !worldRunning,
    });
  }, [city, settings, worldRunning]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const cityReduced = cityMotionReduced(settings.motion, media.matches);
      city.settings.reduced = cityReduced;
      // City preference cannot override reduced-motion for gameplay, trials, or rewards.
      env.current.reduced = media.matches;
      setReduced(media.matches);
      setForeground(!document.hidden);
    };
    sync();
    media.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      media.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [city, settings.motion]);
  useEffect(() => {
    env.current.hoveredId = hoveredEgg;
    const definition = eggs.find((egg) => egg.id === activeEgg);
    env.current.active = decorativeScene ?? (definition ? {
      definition,
      started: activeStartedAt / 1000,
      stamp: activeStartedAt,
      endedAt: activeStartedAt / 1000 + definition.duration,
      media: eggMedia(definition),
    } : null);
  }, [activeEgg, hoveredEgg, activeStartedAt, decorativeScene]);
  const cosmeticActors = cosmetics.filter(({ loadout, exclusiveAura }) => loadout.token || loadout.trail || (loadout.aura && !exclusiveAura));
  return (<>
    <div ref={worldRef} data-software={softwareRendering || undefined} data-world-paused={!worldRunning || undefined} className="winter-egg-overlay-layer" aria-hidden="true">
      {canvasUnavailable === false && <SceneBoundary onFailure={onCanvasUnavailable}>
        <Canvas
          orthographic
          frameloop={!worldRunning ? 'never' : softwareRendering ? 'demand' : 'always'}
          dpr={[1, 1.5]}
          camera={{ position: [0, 16, 0], near: .05, far: 60, up: [0, 0, -1] }}
          gl={{ alpha: true, antialias: false, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => {
            gl.toneMapping = NoToneMapping;
            gl.outputColorSpace = SRGBColorSpace;
            try {
              const ctx = gl.getContext();
              const ext = ctx.getExtension('WEBGL_debug_renderer_info');
              const renderer = ctx.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? ctx.RENDERER);
              setSoftwareRendering(/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(String(renderer)));
            } catch { /* Leave normal cadence when the renderer is not disclosed. */ }
          }}
        >
          {softwareRendering && <SoftwareCadence foreground={worldRunning} />}
          <OverlayCamera transform={transform} city={city} audio={audio} />
          <Suspense fallback={null}><WinterCity city={city} /></Suspense>
          <EggWorld defs={eggs} env={env} board={city} base={ROOT} conceal />
          {cosmeticActors.length > 0 && <WinterMapCosmetics actors={cosmeticActors} transform={transform} reduced={reduced} />}
          {equippedAuras.length > 0 && <WinterMapAuras players={equippedAuras} transform={transform} reduced={reduced} />}
          {routeMotion && !softwareRendering && <WinterRouteContact {...routeMotion} reduced={reduced} paused={!worldRunning} />}
          <ResidentWorld runtime={residents} viewport={viewport} base="/art/map/residents/" creative={chosenResidentArt} anime={chosenResidentArt} modern={chosenResidentArt} animeVoice={voice} props62 personality onBounds={writeResidentBounds} />
        </Canvas>
      </SceneBoundary>}
    </div>
    <ResidentsHUD root={worldRef} runtime={residents} audio={audio} bounds={residentBounds} blocked={residentsBlocked}
      onFocus={onFocusWinterResidentPoint} schedule={residentMeetingSchedule} />
  </>
  );
}
