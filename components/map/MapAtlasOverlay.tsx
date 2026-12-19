'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { createWinterImmersionAudio } from '@/lib/winter-capital/immersion-audio';
import {
  atlasDirection, atlasProgress, atlasSurfaceSize,
  type AtlasChapter,
} from './atlas-motion';
import { ATLAS_MAP_ART, drawAtlasCover, drawAtlasTurn, printAtlasCard } from './atlas-paper';
import styles from './map-atlas-overlay.module.css';

type AtlasOverlayOptions = {
  available: boolean;
  allowMotion: boolean;
  current: AtlasChapter;
  seasonId: string;
  ownChapter: AtlasChapter;
  showRoute: boolean;
  map: RefObject<HTMLDivElement | null>;
  viewport: RefObject<HTMLDivElement | null>;
};

type AtlasTextures = NonNullable<ReturnType<typeof printAtlasCard>>;

type ActiveTurn = {
  frame: number;
  to: AtlasChapter;
  commit: () => void;
  committed: boolean;
  dispose?: () => void;
  source: AtlasTextures;
  destination: AtlasTextures;
};

function releaseTextures(textures: AtlasTextures) {
  textures.front.width = textures.back.width = 1;
  textures.front.height = textures.back.height = 1;
}

export function useMapAtlas({ available, allowMotion, current, seasonId, ownChapter, showRoute, map, viewport }: AtlasOverlayOptions) {
  const panel = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const sources = useRef<Partial<Record<AtlasChapter, HTMLImageElement>>>({});
  const decoded = useRef(new Set<AtlasChapter>());
  const active = useRef<ActiveTurn | null>(null);

  const closeTurn = useCallback(() => {
    const turn = active.current;
    if (turn) {
      cancelAnimationFrame(turn.frame);
      turn.dispose?.();
      releaseTextures(turn.source);
      releaseTextures(turn.destination);
      active.current = null;
    }
    const overlay = panel.current;
    if (overlay) {
      overlay.hidden = true;
      delete overlay.dataset.atlasDirection;
    }
    if (surface.current) surface.current.width = surface.current.height = 1;
  }, []);

  useEffect(() => {
    if (!available) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const hide = () => { if (document.hidden) closeTurn(); };
    const keyboard = (event: KeyboardEvent) => { if (event.key === 'Escape') closeTurn(); };
    const onPreference = () => { if (reduce.matches) closeTurn(); };
    let foley: HTMLAudioElement | undefined;
    const preload = () => {
      if (reduce.matches) return;
      for (const id of [1, 2] as const) {
        const image = new Image();
        image.decoding = 'async';
        image.fetchPriority = 'low';
        image.src = ATLAS_MAP_ART[id];
        sources.current[id] = image;
        void image.decode().then(() => { if (sources.current[id] === image) decoded.current.add(id); }).catch(() => undefined);
      }
      foley = new Audio();
      foley.preload = 'auto';
      foley.src = '/sounds/winter-immersion/atlas-leaf.ogg';
    };
    // Do not make optional atlas art a prerequisite for the ordinary chapter switch.
    const queued = window.setTimeout(preload, 160);
    window.addEventListener('resize', closeTurn);
    window.addEventListener('keydown', keyboard);
    document.addEventListener('visibilitychange', hide);
    reduce.addEventListener('change', onPreference);
    return () => {
      window.clearTimeout(queued);
      window.removeEventListener('resize', closeTurn);
      window.removeEventListener('keydown', keyboard);
      document.removeEventListener('visibilitychange', hide);
      reduce.removeEventListener('change', onPreference);
      closeTurn();
      sources.current = {};
      decoded.current.clear();
      if (foley) {
        foley.removeAttribute('src');
        foley.load();
      }
    };
  }, [available, closeTurn]);

  // A move into another chapter, promotion, or a fresh season owns the map immediately.
  useEffect(() => { closeTurn(); }, [seasonId, ownChapter, closeTurn]);
  useEffect(() => {
    if (active.current && current !== active.current.to) closeTurn();
  }, [current, closeTurn]);

  useEffect(() => { if (!allowMotion) closeTurn(); }, [allowMotion, closeTurn]);

  const turnTo = (next: AtlasChapter, commit: () => void) => {
    if (next === current || !available || active.current?.to === next) return;
    closeTurn();
    if (!allowMotion) { commit(); return; }
    const art = sources.current[current];
    const canvas = surface.current;
    const overlay = panel.current;
    const mapRect = map.current?.getBoundingClientRect();
    const viewRect = viewport.current?.getBoundingClientRect();
    if (!canvas || !overlay || !mapRect || !viewRect || viewRect.width < 1 || viewRect.height < 1 ||
        document.hidden || !art?.complete || !art.naturalWidth || !decoded.current.has(current) ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      commit();
      return;
    }

    const destination = sources.current[next];
    if (destination && !decoded.current.has(next)) {
      void destination.decode().then(() => {
        if (sources.current[next] === destination) decoded.current.add(next);
      }).catch(() => undefined);
    }

    const startTurn = () => {
      if (active.current) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) { commit(); return; }
      const { width, height } = atlasSurfaceSize(viewRect.width, viewRect.height, window.devicePixelRatio || 1);
      const rx = width / viewRect.width;
      const ry = height / viewRect.height;
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingQuality = 'low';
      const direction = atlasDirection(current, next);
      const geometry = {
        left: (mapRect.left - viewRect.left) * rx,
        top: (mapRect.top - viewRect.top) * ry,
        width: mapRect.width * rx,
        height: mapRect.height * ry,
      };
      const source = printAtlasCard({ chapter: current, direction, width, height, paper: art, withRoute: showRoute, geometry });
      const destArt = sources.current[next];
      const destReady = !!(destArt?.complete && destArt.naturalWidth);
      if (destReady) decoded.current.add(next);
      const destinationCard = destReady
        ? printAtlasCard({ chapter: next, direction, width, height, paper: destArt!, withRoute: showRoute, geometry })
        : null;
      if (!source || !destinationCard) { commit(); return; }
      if (next === 2) void import('@/components/map/WinterTerrain').catch(() => undefined);
      const turn: ActiveTurn = { frame: 0, to: next, source, destination: destinationCard, commit, committed: false };
      const revealWhenReady = () => {
        let done = false;
        let safety = 0;
        let raf1 = 0;
        let raf2 = 0;
        let poll = 0;
        const finishReveal = () => {
          if (done || active.current !== turn) return;
          done = true;
          window.clearTimeout(safety);
          cancelAnimationFrame(raf1);
          cancelAnimationFrame(raf2);
          window.clearTimeout(poll);
          closeTurn();
        };
        // Safety recovery only: never block the map forever on a bad load.
        safety = window.setTimeout(finishReveal, 2600);
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => {
            if (done || active.current !== turn) return;
            if (next === 1) { finishReveal(); return; }
            const ready = () => {
              const root = map.current;
              if (!root) return false;
              const hasWinterCanvas = !!root.querySelector('canvas');
              const hasWinterTiles = root.querySelectorAll('img').length > 0;
              return hasWinterCanvas && hasWinterTiles;
            };
            if (ready()) { finishReveal(); return; }
            const started = performance.now();
            const check = () => {
              if (done || active.current !== turn) return;
              if (ready() || performance.now() - started > 1800) { finishReveal(); return; }
              poll = window.setTimeout(check, 60);
            };
            check();
          });
        });
      };
      const finish = () => {
        if (active.current !== turn || turn.committed) return;
        turn.committed = true;
        // Keep an opaque destination cover: never reveal the source map after the turn.
        drawAtlasCover(ctx, turn.destination.front);
        commit();
        revealWhenReady();
      };
      active.current = turn;
      drawAtlasTurn(ctx, turn.destination, turn.source, 0, direction);
      overlay.dataset.atlasDirection = direction > 0 ? 'forward' : 'backward';
      overlay.hidden = false;
      const start = performance.now();
      const render = (time: number) => {
        if (active.current !== turn) return;
        const progress = atlasProgress(time - start);
        if (progress >= 1) { finish(); return; }
        try {
          drawAtlasTurn(ctx, turn.destination, turn.source, progress, direction);
          turn.frame = requestAnimationFrame(render);
        } catch {
          // A broken frame should never leave the destination unselected.
          if (!turn.committed) { turn.committed = true; commit(); }
          closeTurn();
        }
      };
      turn.frame = requestAnimationFrame(render);
      // The gesture belongs to the existing chapter control; no autoplay or looping channel.
      try {
        const audio = createWinterImmersionAudio();
        turn.dispose = () => audio.dispose();
        audio.cue('atlas-leaf');
      } catch { /* Optional Foley never cancels the visible page. */ }
    };

    try {
      // Prepare destination image before the turn so opened area reveals only destination.
      const destArt = sources.current[next];
      if (destArt && !decoded.current.has(next) && destArt.decode) {
        let settled = false;
        const begin = () => { if (settled) return; settled = true; startTurn(); };
        const timer = window.setTimeout(begin, 700);
        void destArt.decode().then(() => {
          if (sources.current[next] === destArt) decoded.current.add(next);
        }).catch(() => undefined).finally(() => {
          window.clearTimeout(timer);
          begin();
        });
        return;
      }
      startTurn();
    } catch {
      commit();
      closeTurn();
    }
  };
  return { panel, surface, turnTo };
}

export function MapAtlasOverlay({ panel, surface }: Pick<ReturnType<typeof useMapAtlas>, 'panel' | 'surface'>) {
  return (
    <div className={styles.folio} ref={panel} data-map-atlas="" hidden aria-hidden="true">
      <canvas className={styles.leaf} width={1} height={1} ref={surface} />
    </div>
  );
}
