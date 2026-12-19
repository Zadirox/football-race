import { describe, expect, it } from 'vitest';
import { planExtraChestAvailability } from '@/lib/game/triumph-chest-queue';

const day = 24 * 60 * 60 * 1000;
const t0 = new Date('2026-01-01T00:00:00Z');

function iso(d: Date) { return d.toISOString(); }

describe('triumph chest queue (F, no amplification)', () => {
  it('respects 38-day direction cooldown boundaries', () => {
    const rights = [
      { key: 'a1', direction: 'predictions', baseLevel: 1 as const, earnedAt: t0, priority: 1 },
      { key: 'a2', direction: 'predictions', baseLevel: 1 as const, earnedAt: new Date(t0.getTime() + 37 * day), priority: 1 },
      { key: 'a3', direction: 'predictions', baseLevel: 1 as const, earnedAt: new Date(t0.getTime() + 38 * day), priority: 1 },
    ];
    const before38 = planExtraChestAvailability({ rights, now: new Date(t0.getTime() + 38 * day - 1) });
    expect(before38.available.map((r) => r.key)).toEqual(['a1']);
    expect(before38.blockedByDirectionCooldown).toContain('a2');

    const at38 = planExtraChestAvailability({ rights, now: new Date(t0.getTime() + 38 * day) });
    expect(at38.available.map((r) => r.key)).toEqual(['a1', 'a2']);
    // a2 earned at day 37 becomes eligible at day 38 (direction cooldown from a1). a3 also earned at 38 but FIFO/earnedAt picks a2 first.
  });

  it('enforces 7-day global min gap and 4-per-30-day window (0,7,14,21 ok; 28 waits until 30)', () => {
    const rights = [0, 7, 14, 21, 28].map((d, i) => ({
      key: `r${i + 1}`,
      direction: `dir${i + 1}`,
      baseLevel: 1 as const,
      earnedAt: new Date(t0.getTime() + d * day),
      priority: 1,
    }));
    const at28 = planExtraChestAvailability({ rights, now: new Date(t0.getTime() + 28 * day) });
    expect(at28.available.map((r) => r.key)).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(at28.available.map((r) => iso(r.availableAt))).toEqual([
      iso(new Date(t0.getTime() + 0 * day)),
      iso(new Date(t0.getTime() + 7 * day)),
      iso(new Date(t0.getTime() + 14 * day)),
      iso(new Date(t0.getTime() + 21 * day)),
    ]);

    // Boundary (now-30d, now]: at day 30 the day-0 item leaves the window, so 5th is allowed on day 30.
    const at30 = planExtraChestAvailability({ rights, now: new Date(t0.getTime() + 30 * day) });
    expect(at30.available.map((r) => r.key)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    const fifth = at30.available[4];
    expect(fifth).toBeDefined();
    expect(iso(fifth!.availableAt)).toBe(iso(new Date(t0.getTime() + 30 * day)));
  });

  it('uses FIFO by availability when directions compete and keeps no amplification', () => {
    const rights = [
      { key: 'b', direction: 'accuracy', baseLevel: 2 as const, earnedAt: new Date(t0.getTime() + 1 * day), priority: 1 },
      { key: 'a', direction: 'predictions', baseLevel: 1 as const, earnedAt: new Date(t0.getTime() + 1 * day), priority: 1 },
      { key: 'c', direction: 'collection', baseLevel: 3 as const, earnedAt: new Date(t0.getTime() + 2 * day), priority: 1 },
    ];
    const res = planExtraChestAvailability({ rights, now: new Date(t0.getTime() + 40 * day) });
    expect(res.available.map((r) => r.key)).toEqual(['a', 'b', 'c']); // same day: priority tie then key
    expect(res.available.every((r) => r.finalLevel === r.baseLevel)).toBe(true);
  });

  it('blocks 5th in 30-day window but not a 7-day gap alone at boundary', () => {
    // four already available at 0,7,14,21; new right earned at 28 (gap 7 ok) but 5th in window blocked until day 30 boundary.
    const rights = [
      { key: 'x', direction: 'squads', baseLevel: 1 as const, earnedAt: new Date(t0.getTime() + 28 * day), priority: 1 },
    ];
    const res = planExtraChestAvailability({
      rights,
      now: new Date(t0.getTime() + 29 * day),
      existingGlobalAvailability: [0, 7, 14, 21].map((d) => new Date(t0.getTime() + d * day)),
    });
    expect(res.available).toEqual([]);
    const at30 = planExtraChestAvailability({
      rights,
      now: new Date(t0.getTime() + 30 * day),
      existingGlobalAvailability: [0, 7, 14, 21].map((d) => new Date(t0.getTime() + d * day)),
    });
    expect(at30.available.map((r) => r.key)).toEqual(['x']);
  });
});
