import { describe, expect, it } from 'vitest';
import { buildTeamOfWeekSnapshot } from '@/lib/bonus2/team-of-week/snapshot';
import type { TeamOfWeekPayload, TeamOfWeekWeek } from '@/lib/bonus2/team-of-week/types';

function makeWeek(overrides: Partial<TeamOfWeekWeek> = {}): TeamOfWeekWeek {
  const slots = ['GK','LB','CB1','CB2','RB','LM','CM','RM','LW','ST','RW'].map((slot, i) => ({
    slot: slot as any,
    position: (slot === 'GK' ? 'GK' : slot.startsWith('CB') || slot.endsWith('B') ? 'DEF' : slot.endsWith('M') || slot === 'CM' ? 'MID' : 'FWD') as any,
    label: slot,
    player: {
      playerKey: `p${i}`,
      canonicalPlayerId: `pid:p${i}`,
      playerName: `P${i}`,
      teamName: 'T',
      position: (slot === 'GK' ? 'GK' : slot.startsWith('CB') || slot.endsWith('B') ? 'DEF' : slot.endsWith('M') || slot === 'CM' ? 'MID' : 'FWD') as any,
      confirmedMatches: 1,
      totalMinutes: 90,
      avgPerformanceMultiplier: 1.5,
      score: 80,
      scoreBreakdown: { performance: 40, minutes: 30, matches: 10 },
      matchLabels: ['A-B'],
    },
  }));
  return {
    weekKey: '2026-11-30',
    label: 'Неделя',
    periodStartMsk: '2026-11-30 00:00 МСК',
    periodEndMsk: '2026-12-06 23:59 МСК',
    proposedPublicationMsk: '2026-12-07 09:00 МСК',
    status: 'final',
    formation: '4-3-3',
    slots,
    totalConfirmedCandidates: 11,
    coverageStatus: 'confirmed_complete',
    coverageNote: 'ok',
    note: 'ok',
    ...overrides,
  };
}

function payload(overrides: Partial<TeamOfWeekPayload> = {}): TeamOfWeekPayload {
  return {
    generatedAt: '2026-12-21T00:00:00Z',
    source: 'cached_fixture',
    sourceLabel: 'fixture',
    criteriaVersion: 'totw-v1-proposed-A',
    criteriaStatus: 'proposed_pending_owner_approval',
    criteriaSummary: [],
    criteriaFormula: 'f',
    weeks: [],
    ...overrides,
  };
}

describe('ToW snapshot/publish architecture', () => {
  it('blocks publish when criteria not approved or coverage incomplete', () => {
    const snap = buildTeamOfWeekSnapshot(payload(), makeWeek({ coverageStatus: 'incomplete', status: 'insufficient_data' }));
    expect(snap.publishAllowed).toBe(false);
    expect(snap.publishBlockers).toContain('criteria_not_approved');
    expect(snap.publishBlockers).toContain('coverage_not_confirmed_complete');
  });

  it('allows publish only when approved + confirmed coverage + final + complete slots', () => {
    const snap = buildTeamOfWeekSnapshot(payload({ criteriaStatus: 'approved' as any }), makeWeek());
    expect(snap.publishAllowed).toBe(true);
    expect(snap.publishBlockers).toEqual([]);
    expect(snap.snapshotHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('блокирует повтор одного футболиста и укороченный состав', () => {
    const week = makeWeek();
    week.slots[2]!.player = week.slots[3]!.player;
    const approved = payload({ criteriaStatus: 'approved' });
    expect(buildTeamOfWeekSnapshot(approved, week).publishBlockers).toContain('invalid_identity');
    week.slots.pop();
    expect(buildTeamOfWeekSnapshot(approved, week).publishBlockers).toContain('invalid_formation');
  });

  it('blocks publish when any slot missing', () => {
    const week = makeWeek();
    week.slots[0] = { ...week.slots[0]!, player: null };
    const snap = buildTeamOfWeekSnapshot(payload({ criteriaStatus: 'approved' as any }), week);
    expect(snap.publishAllowed).toBe(false);
    expect(snap.publishBlockers).toContain('incomplete_slots');
  });
});
