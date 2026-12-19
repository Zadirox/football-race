'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { stepSequence, walkDelay, STEP_MS } from '@/lib/game/walk';
import type { PlayerView } from '@/lib/types';
import { planWinterBeats, type WinterBeat } from '../winter-motion/route-glide';

/**
 * Пошаговая ходьба поверх снимка (docs/03 §7).
 *
 * Сервер двигает позицию сразу, а здесь она догоняется шагами по одной
 * клетке. Наружу отдаётся `displayed` — те же игроки с промежуточными
 * позициями, и `walking` — по кому ещё идёт анимация.
 */

export type WalkStepEvent = { profileId: string; cell: number; last: boolean; cinematic?: boolean };

export type UsePlayerWalkOptions = {
  msPerCell?: number;
  lastCell?: number;
  winterCinema?: boolean;
  onStep?: (event: WalkStepEvent) => void;
  onWinterBeat?: (profileId: string, beat: WinterBeat) => void;
};

export type PlayerWalk = {
  displayed: PlayerView[];
  walking: Record<string, boolean>;
  beats: Record<string, WinterBeat | undefined>;
  contactCues: RefObject<Map<string, WinterBeat[]>>;
};

export function usePlayerWalk(players: PlayerView[], options: UsePlayerWalkOptions = {}): PlayerWalk {
  const { msPerCell = STEP_MS, lastCell, winterCinema, onStep, onWinterBeat } = options;
  const [positions, setPositions] = useState<Record<string, number>>(() =>
    Object.fromEntries(players.map((player) => [player.profileId, player.position])),
  );
  const [beats, setBeats] = useState<Record<string, WinterBeat | undefined>>({});
  const [walking, setWalking] = useState<Record<string, boolean>>({});

  const contactCues = useRef(new Map<string, WinterBeat[]>());
  const positionsRef = useRef(positions);
  const targetsRef = useRef(new Map(players.map((player) => [player.profileId, player.position])));
  const timersRef = useRef(new Map<string, number[]>());
  const onStepRef = useRef(onStep);
  const onWinterBeatRef = useRef(onWinterBeat);

  useEffect(() => {
    onStepRef.current = onStep;
    onWinterBeatRef.current = onWinterBeat;
  }, [onStep, onWinterBeat]);

  useEffect(() => {
    const timers = timersRef.current;

    for (const player of players) {
      const id = player.profileId;
      const target = player.position;
      const current = positionsRef.current[id] ?? target;

      if (targetsRef.current.get(id) === target) continue;
      contactCues.current.delete(id);
      if (current === target) {
        timers.get(id)?.forEach((timer) => window.clearTimeout(timer));
        timers.delete(id);
        setWalking((state) => ({ ...state, [id]: false }));
        setBeats((state) => ({ ...state, [id]: undefined }));
        targetsRef.current.set(id, target);
        continue;
      }

      // Уже идём к этой же цели — второй прогон эффекта (StrictMode) не нужен.
      targetsRef.current.set(id, target);

      const previous = timers.get(id);
      if (previous) {
        previous.forEach((timer) => window.clearTimeout(timer));
        timers.delete(id);
      }

      const steps = stepSequence(current, target, undefined, lastCell);
      if (steps.length === 0) continue;

      setWalking((state) => ({ ...state, [id]: true }));

      const cinematic = winterCinema && !document.hidden &&
        planWinterBeats(current, target, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (cinematic) {
        const queue: number[] = [];
        timers.set(id, queue);
        const showBeat = (index: number) => {
          const entry = cinematic.beats[index];
          if (!entry || timers.get(id) !== queue) return;
          const previous = cinematic.beats[index - 1]?.beat;
          const { beat, at } = entry;
          if (previous?.phase === 'ride') {
            onStepRef.current?.({ profileId: id, cell: previous.to, last: previous.to === target, cinematic: true });
          }
          if (document.hidden) {
            contactCues.current.delete(id);
            positionsRef.current = { ...positionsRef.current, [id]: target };
            setPositions(positionsRef.current);
            setBeats((state) => ({ ...state, [id]: undefined }));
            setWalking((state) => ({ ...state, [id]: false }));
            timers.delete(id);
            return;
          }
          const presented = { ...beat, startedAt: performance.now() };
          // Send contact edges directly to the shared Canvas clock. A slower
          // secondary React renderer can coalesce a 400 ms DOM settle phase.
          if (player.isMe && (beat.phase === 'prepare' || beat.phase === 'settle')) {
            const queued = beat.phase === 'prepare' ? [] : contactCues.current.get(id) ?? [];
            contactCues.current.set(id, [...queued, presented]);
          }
          onWinterBeatRef.current?.(id, presented);
          setBeats((state) => ({ ...state, [id]: presented }));
          if (beat.phase === 'ride') {
            positionsRef.current = { ...positionsRef.current, [id]: beat.to };
            setPositions(positionsRef.current);
          }
          if (beat.phase === 'finish') setWalking((state) => ({ ...state, [id]: false }));
          const next = cinematic.beats[index + 1];
          // Queue one transition at a time: after a slow render, don't batch
          // prepare, ride and settle into one frame or skip the landing pulse.
          queue[0] = window.setTimeout(() => {
            if (next) showBeat(index + 1);
            else if (timers.get(id) === queue) {
              timers.delete(id);
              setBeats((state) => ({ ...state, [id]: undefined }));
            }
          }, (next?.at ?? cinematic.endAt) - at);
        };
        showBeat(0);
        continue;
      }

      setBeats((state) => ({ ...state, [id]: undefined }));
      const created = steps.map((cell, index) => {
        const last = index === steps.length - 1;
        return window.setTimeout(() => {
          positionsRef.current = { ...positionsRef.current, [id]: cell };
          setPositions(positionsRef.current);
          onStepRef.current?.({ profileId: id, cell, last });
          if (last) {
            timers.delete(id);
            setWalking((state) => ({ ...state, [id]: false }));
          }
        }, walkDelay(index + 1, msPerCell));
      });

      timers.set(id, created);
    }
  }, [players, msPerCell, lastCell, winterCinema]);

  useEffect(
    () => () => {
      timersRef.current.forEach((list) => list.forEach((timer) => window.clearTimeout(timer)));
      timersRef.current.clear();
      targetsRef.current.clear();
      contactCues.current.clear();
    },
    [],
  );

  return {
    displayed: players.map((player) => ({
      ...player,
      position: positions[player.profileId] ?? player.position,
    })),
    walking,
    beats,
    contactCues,
  };
}
