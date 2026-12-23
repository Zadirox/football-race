import { describe, expect, it } from 'vitest';
import { computeB6PerformanceProgress, normalizeB6Events } from '@/lib/achievements/b6-performance';
import { ACHIEVEMENTS_CATALOG } from '@/lib/achievements/catalog';

function slot(overrides: Partial<{
  profileId: string; seasonId: string | null; matchId: string; matchdayId: string | null;
  slotId: string; slot: 'GK' | 'OF1' | 'OF2'; multiplier: number; matchAt: string; finalizedAt: string; sourceEventKey: string;
}> = {}) {
  const base = {
    profileId: 'p1',
    seasonId: 's1' as string | null,
    matchId: 'm1',
    matchdayId: 'md1' as string | null,
    slotId: 'sl1',
    slot: 'GK' as 'GK' | 'OF1' | 'OF2',
    multiplier: 1,
    matchAt: '2026-10-01T12:00:00Z',
    finalizedAt: '2026-10-02T09:00:00Z',
    sourceEventKey: `${overrides.matchId ?? 'm1'}:${overrides.slot ?? 'GK'}:${overrides.slotId ?? 'sl1'}`,
  };
  return { ...base, ...overrides };
}

describe('B6 achievement catalog entries', () => {
  it('contains the 5 approved achievements with expected thresholds and no retroactivity', () => {
    const ids = ['form_spark', 'match_of_life', 'hot_hand_manager', 'precise_choice', 'team_balance'];
    for (const id of ids) {
      const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === id);
      expect(def, id).toBeTruthy();
      expect(def?.retroactive).toBe('no');
      expect(def?.scope).toBe('lifetime');
      expect(def?.secret).toBe(false);
    }
    expect(ACHIEVEMENTS_CATALOG.find((a) => a.id === 'form_spark')?.tiers.map((t) => t.threshold)).toEqual([1, 5, 15]);
    expect(ACHIEVEMENTS_CATALOG.find((a) => a.id === 'match_of_life')?.tiers.map((t) => t.threshold)).toEqual([1, 3, 10]);
    expect(ACHIEVEMENTS_CATALOG.find((a) => a.id === 'hot_hand_manager')?.tiers.map((t) => t.threshold)).toEqual([2, 4, 8]);
    expect(ACHIEVEMENTS_CATALOG.find((a) => a.id === 'precise_choice')?.tiers.map((t) => t.threshold)).toEqual([50, 65, 80]);
    expect(ACHIEVEMENTS_CATALOG.find((a) => a.id === 'team_balance')?.tiers.map((t) => t.threshold)).toEqual([1, 5, 15]);
  });
});

describe('B6 progress computation', () => {
  it('counts x1.5+ and x2 confirmed slot events', () => {
    const p = computeB6PerformanceProgress([
      slot({ slotId: 'a', slot: 'GK', multiplier: 1.5 }),
      slot({ slotId: 'b', slot: 'OF1', multiplier: 2.0, sourceEventKey: 'm1:OF1:b' }),
      slot({ slotId: 'c', slot: 'OF2', multiplier: 1.0, sourceEventKey: 'm1:OF2:c' }),
      slot({ slotId: 'd', slot: 'GK', matchId: 'm2', matchAt: '2026-10-08T12:00:00Z', multiplier: 0, sourceEventKey: 'm2:GK:d' }),
    ]);
    expect(p.x15PlusSlots).toBe(2);
    expect(p.x2Slots).toBe(1);
  });

  it('counts team balance only when all 3 slots are confirmed and each >= x1', () => {
    const good = computeB6PerformanceProgress([
      slot({ matchId: 'm1', slot: 'GK', slotId: '1', multiplier: 1.0, sourceEventKey: 'm1:GK:1' }),
      slot({ matchId: 'm1', slot: 'OF1', slotId: '2', multiplier: 1.5, sourceEventKey: 'm1:OF1:2' }),
      slot({ matchId: 'm1', slot: 'OF2', slotId: '3', multiplier: 2.0, sourceEventKey: 'm1:OF2:3' }),
    ]);
    expect(good.teamBalanceMatches).toBe(1);

    const bad = computeB6PerformanceProgress([
      slot({ matchId: 'm1', slot: 'GK', slotId: '1', multiplier: 1.0, sourceEventKey: 'm1:GK:1' }),
      slot({ matchId: 'm1', slot: 'OF1', slotId: '2', multiplier: 0, sourceEventKey: 'm1:OF1:2' }),
      slot({ matchId: 'm1', slot: 'OF2', slotId: '3', multiplier: 2.0, sourceEventKey: 'm1:OF2:3' }),
    ]);
    expect(bad.teamBalanceMatches).toBe(0);

    const incomplete = computeB6PerformanceProgress([
      slot({ matchId: 'm1', slot: 'GK', slotId: '1', multiplier: 2.0, sourceEventKey: 'm1:GK:1' }),
      slot({ matchId: 'm1', slot: 'OF1', slotId: '2', multiplier: 2.0, sourceEventKey: 'm1:OF1:2' }),
    ]);
    expect(incomplete.teamBalanceMatches).toBe(0);
  });

  it('uses sliding window of last 20 finalized slots for precise choice and requires full window', () => {
    const events = [] as ReturnType<typeof slot>[];
    for (let i = 0; i < 10; i++) events.push(slot({ matchId: `m${i}`, slotId: `s${i}`, slot: 'GK', multiplier: 0, matchAt: `2026-10-${String(i + 1).padStart(2, '0')}T12:00:00Z`, sourceEventKey: `e${i}` }));
    for (let i = 10; i < 25; i++) events.push(slot({ matchId: `m${i}`, slotId: `s${i}`, slot: 'GK', multiplier: 1.0, matchAt: `2026-10-${String(i + 1).padStart(2, '0')}T12:00:00Z`, sourceEventKey: `e${i}` }));
    const p = computeB6PerformanceProgress(events);
    expect(p.preciseChoicePct20).toBe(75);

    const only19 = events.slice(0, 19);
    const p19 = computeB6PerformanceProgress(only19);
    expect(p19.preciseChoicePct20).toBe(0);
  });

  it('hot hand (option B): missed match does not break, confirmed unsuccessful breaks, unknown not in input', () => {
    const events = [
      slot({ matchId: 'm1', matchAt: '2026-10-01T12:00:00Z', slot: 'GK', slotId: '1', multiplier: 1.5, sourceEventKey: 'm1:1' }),
      // m2 missing
      slot({ matchId: 'm3', matchAt: '2026-10-03T12:00:00Z', slot: 'GK', slotId: '3', multiplier: 2.0, sourceEventKey: 'm3:3' }),
      slot({ matchId: 'm4', matchAt: '2026-10-04T12:00:00Z', slot: 'GK', slotId: '4', multiplier: 1.0, sourceEventKey: 'm4:4' }),
      slot({ matchId: 'm5', matchAt: '2026-10-05T12:00:00Z', slot: 'GK', slotId: '5', multiplier: 1.5, sourceEventKey: 'm5:5' }),
    ];
    const p = computeB6PerformanceProgress(events);
    expect(p.hotHandBestStreak).toBe(2);
  });

  it('is idempotent for repeated source events and handles corrections by source key', () => {
    const base = [
      slot({ matchId: 'm1', slot: 'GK', slotId: '1', multiplier: 1.0, sourceEventKey: 'same' }),
      slot({ matchId: 'm1', slot: 'GK', slotId: '1', multiplier: 1.0, sourceEventKey: 'same' }),
    ];
    const p1 = computeB6PerformanceProgress(base);
    const p2 = computeB6PerformanceProgress(base);
    expect(p1).toEqual(p2);
    expect(p1.consideredSlotEvents).toBe(1);

    const corrected = [slot({ matchId: 'm1', slot: 'GK', slotId: '1', multiplier: 2.0, sourceEventKey: 'same' })];
    const p3 = computeB6PerformanceProgress(corrected);
    expect(p3.x2Slots).toBe(1);
    expect(p3.x15PlusSlots).toBe(1);
  });

  it('hot hand blocked when earlier unfinalized match guard is set (B7.1 safety)', () => {
    const events = [
      slot({ matchId: 'm1', matchAt: '2026-10-01T12:00:00Z', slot: 'GK', slotId: '1', multiplier: 2.0, sourceEventKey: 'm1:1' }),
      slot({ matchId: 'm2', matchAt: '2026-10-02T12:00:00Z', slot: 'GK', slotId: '2', multiplier: 2.0, sourceEventKey: 'm2:2' }),
    ];
    expect(computeB6PerformanceProgress(events).hotHandBestStreak).toBe(2);
    expect(computeB6PerformanceProgress(events, { pendingEarlierMatchBlocksHotHand: true }).hotHandBestStreak).toBe(0);
  });

  it('season boundary breaks hot-hand streak (safety default)', () => {
    const events = [
      slot({ seasonId: 's1', matchId: 'm1', matchAt: '2026-10-01T12:00:00Z', slot: 'GK', slotId: '1', multiplier: 2.0, sourceEventKey: 'm1:1' }),
      slot({ seasonId: 's2', matchId: 'm2', matchAt: '2026-11-01T12:00:00Z', slot: 'GK', slotId: '2', multiplier: 2.0, sourceEventKey: 'm2:2' }),
    ];
    const p = computeB6PerformanceProgress(events);
    expect(p.hotHandBestStreak).toBe(1);
  });
});

describe('normalizeB6Events', () => {
  it('drops invalid events and dedupes by sourceEventKey', () => {
    const out = normalizeB6Events([
      slot({ sourceEventKey: 'a', multiplier: 1 }),
      slot({ sourceEventKey: 'a', multiplier: 2 }),
      slot({ sourceEventKey: '', multiplier: 2 }),
      slot({ sourceEventKey: 'b', multiplier: Number.NaN }),
      slot({ sourceEventKey: 'compensation', multiplier: 1.75 }),
      slot({ sourceEventKey: 'bad-date', matchAt: 'invalid' }),
    ] as any);
    expect(out).toHaveLength(1);
    expect(out[0]!.sourceEventKey).toBe('a');
  });
});
