import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHRISTMAS_THIEF_TIMES, createChristmasThiefSession, reverseThiefPhase } from '@/components/christmas-thief/reveal/session';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  } as Storage;
}

describe('Secret Hunter first view and reward scene', () => {
  afterEach(() => {
    vi.useRealTimers();
    try { window.localStorage.removeItem('footballrace:secret-hunter:first-view:v1'); } catch { /* jsdom */ }
  });

  it('lets map and achievements share one automatic view at a time', async () => {
    vi.resetModules();
    const { beginThiefFirstView } = await import('@/components/christmas-thief/first-view');
    const map = beginThiefFirstView({ storage: memoryStorage(), now: () => 1000, ttlMs: 120000 });
    if (!map) throw new Error('Expected the map to start the first view');
    try {
      expect(beginThiefFirstView({ storage: memoryStorage(), now: () => 1001, ttlMs: 120000 })).toBeNull();
    } finally { map(); }
    const achievements = beginThiefFirstView({ storage: memoryStorage(), now: () => 1002, ttlMs: 120000 });
    if (!achievements) throw new Error('A released presentation should not block other views');
    try {
      map(); // An obsolete cleanup must not relinquish the successor's claim.
      expect(beginThiefFirstView({ storage: memoryStorage(), now: () => 1003, ttlMs: 120000 })).toBeNull();
    } finally { achievements(); }
  });

  it('blocks another tab while a fresh auto-view lease exists, but allows takeover after interrupted view TTL', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T00:00:00Z'));
    const shared = memoryStorage();
    vi.resetModules();
    const tabA = await import('@/components/christmas-thief/first-view');
    const first = tabA.beginThiefFirstView({ storage: shared, now: () => Date.now(), ttlMs: 120000 });
    expect(first).not.toBeNull();

    // simulate another tab/document with its own module state but same localStorage
    vi.resetModules();
    const tabB = await import('@/components/christmas-thief/first-view');
    expect(tabB.beginThiefFirstView({ storage: shared, now: () => Date.now(), ttlMs: 120000 })).toBeNull();

    // interrupted view: no release, lease expires
    vi.setSystemTime(new Date('2026-12-15T00:02:01Z'));
    vi.resetModules();
    const tabBAfterTtl = await import('@/components/christmas-thief/first-view');
    const recovered = tabBAfterTtl.beginThiefFirstView({ storage: shared, now: () => Date.now(), ttlMs: 120000 });
    expect(recovered).not.toBeNull();
    recovered?.();
  });

  it('holds the original eight seals and delayed reveal, with a working skip', () => {
    const intro = createChristmasThiefSession();
    for (let ms = 0; ms <= 6900; ms += 16) intro.start(ms);
    expect(CHRISTMAS_THIEF_TIMES.symbols).toHaveLength(8);
    expect(reverseThiefPhase(intro.read())).toBe('gift');
    expect(CHRISTMAS_THIEF_TIMES.title).toBeGreaterThan(12);
    intro.skip();
    expect(intro.read()).toBe(CHRISTMAS_THIEF_TIMES.final);
    const replay = createChristmasThiefSession();
    expect(replay.read()).toBe(0);
    expect(replay.skipped).toBe(false);
  });
});
