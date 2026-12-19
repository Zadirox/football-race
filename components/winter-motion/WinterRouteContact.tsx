'use client';

import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Object3D } from 'three';
import { winterCellPoint } from '@/lib/game/winter-map-layout';
import { BOARD_WORLD_HEIGHT, BOARD_WORLD_WIDTH } from '../winter-eggs/world-projection';
import { RouteContact } from './RouteContact';
import { contactPhase, type MovePhase } from './motion-phase';
import type { WinterBeat } from './route-glide';

export type WinterMotionView = {
  position: number; walking: boolean; beat?: WinterBeat; profileId: string;
  contactCues: RefObject<Map<string, WinterBeat[]>>;
};
const locate = (object: Object3D, cell: number) => {
  const point = winterCellPoint(cell);
  if (!point) return false;
  object.position.set((point.x - .5) * BOARD_WORLD_WIDTH, .098, (point.y - .5) * BOARD_WORLD_HEIGHT);
  return true;
};
export function WinterRouteContact({ position, walking, beat, profileId, contactCues, reduced, paused }: WinterMotionView & { reduced: boolean; paused: boolean }) {
  const phase = useRef<MovePhase>('idle');
  const fallbackEdge = useRef<MovePhase>('idle');
  const previous = useRef(walking);
  const object = useMemo(() => new Object3D(), []);
  const target = useRef<Object3D | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    // Do not relocate an in-progress pulse when the next DOM marker commits.
    if (!target.current && locate(object, position)) target.current = object;
    if (!beat && !reduced && !paused && !document.hidden) {
      const next = contactPhase(previous.current, walking);
      if (next === 'prepare' || next === 'settle') {
        fallbackEdge.current = next;
        invalidate();
      }
    }
    previous.current = walking;
    if (beat?.phase === 'prepare' || beat?.phase === 'settle') invalidate();
  }, [object, position, walking, beat, reduced, paused, invalidate]);

  useFrame(() => {
    phase.current = 'idle';
    if (reduced || paused || document.hidden) {
      contactCues.current.delete(profileId);
      fallbackEdge.current = 'idle';
      return;
    }
    const queue = contactCues.current.get(profileId);
    const cue = queue?.shift();
    if (cue) {
      if (!queue?.length) contactCues.current.delete(profileId);
      if (performance.now() - (cue.startedAt ?? 0) <= 5000 && locate(object, cue.to)) {
        target.current = object;
        phase.current = cue.phase;
      }
      if (queue?.length) invalidate();
    } else if (fallbackEdge.current !== 'idle' && locate(object, position)) {
      target.current = object;
      phase.current = fallbackEdge.current;
    }
    fallbackEdge.current = 'idle';
  }, -10);

  return <RouteContact target={target} phase={phase} reduced={reduced} paused={paused} />;
}
