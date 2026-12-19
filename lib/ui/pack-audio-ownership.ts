'use client';

export type SceneMusicHold = 'fade' | 'instant';

/**
 * Acquisition publishes synchronously before a cue can start. Releases are
 * idempotent and coalesced through the cleanup turn. Closing one overlapping
 * scene never releases another scene's claim or creates a short resume pulse.
 */
export function createSceneAudioOwnership() {
  const owners = new Map<symbol, SceneMusicHold>();
  const listeners = new Set<(held: SceneMusicHold | null) => void>();
  let published: SceneMusicHold | null = null;

  function publish() {
    let next: SceneMusicHold | null = null;
    for (const mode of owners.values()) {
      if (mode === 'instant') { next = mode; break; }
      next = mode;
    }
    if (published === next) return;
    published = next;
    for (const listener of listeners) {
      try { listener(next); } catch { /* Optional audio cannot stop a scene. */ }
    }
  }

  return {
    get: () => published,
    subscribe(listener: (held: SceneMusicHold | null) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    acquire(mode: SceneMusicHold = 'fade') {
      const owner = Symbol('scene-audio');
      owners.set(owner, mode);
      publish();
      return () => {
        if (owners.delete(owner)) queueMicrotask(publish);
      };
    },
  };
}

const packs = createSceneAudioOwnership();
export const isPackAudioHeld = () => packs.get() !== null;
export const subscribePackAudio = (listener: (held: boolean) => void) =>
  packs.subscribe(mode => listener(mode !== null));
export const acquirePackAudio = () => packs.acquire('instant');
