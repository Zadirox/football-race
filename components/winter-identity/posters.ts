import { findLockerItem } from './catalog';

/** Lightweight stills captured from the exact approved GLB/Master EffectStage. */
export function lockerPoster(id: string): string | undefined {
  return findLockerItem(id) ? `/art/cosmetics/locker-posters/${id}.webp` : undefined;
}
