import { describe, expect, it } from 'vitest';
import { computeTeamOfWeekFromRows } from '@/lib/bonus2/team-of-week';

describe('team of week (вариант C)', () => {
  it('selects candidates only from confirmed played rows, but does not publish final week when coverage is incomplete', () => {
    const audit = [
      { flashId: 'm1', home: 'A', away: 'B', dateUtc: Date.UTC(2026, 11, 1, 12, 0, 0) / 1000 }, // Tue 2026-12-01 UTC => 2026-12-01 MSK, week 2026-11-30
      { flashId: 'm2', home: 'C', away: 'D', dateUtc: Date.UTC(2026, 11, 2, 12, 0, 0) / 1000 },
    ];
    const rows: any[] = [];
    const push = (name: string, pos: any, mult: any, minutes: number, matchKey: string, status = 'resolved', finalizableNow = true, played = true) => {
      rows.push({ matchKey, providerPlayerId: name, playerName: name, teamName: 'T', position: pos, mapped: true, played, minutesPlayed: minutes, status, maxProvenLevel: mult, finalizableNow });
    };
    // GK
    push('GK1', 'GK', 'x2', 90, 'id=m1');
    push('GK2', 'GK', 'x1', 90, 'id=m1');
    // DEF 4
    push('D1', 'DEF', 'x2', 90, 'id=m1'); push('D2', 'DEF', 'x1_5', 90, 'id=m1'); push('D3', 'DEF', 'x1_5', 85, 'id=m1'); push('D4', 'DEF', 'x1', 90, 'id=m1'); push('D5', 'DEF', 'x1', 20, 'id=m1');
    // MID 3
    push('M1', 'MID', 'x2', 90, 'id=m2'); push('M2', 'MID', 'x1_5', 90, 'id=m2'); push('M3', 'MID', 'x1', 90, 'id=m2');
    // FWD 3
    push('F1', 'FWD', 'x2', 90, 'id=m2'); push('F2', 'FWD', 'x1_5', 88, 'id=m2'); push('F3', 'FWD', 'x1', 90, 'id=m2');
    // excluded: not played / not finalizable / pending
    push('BAD1', 'FWD', 'x2', 90, 'id=m2', 'resolved', true, false);
    push('BAD2', 'MID', 'x2', 90, 'id=m2', 'pending_unknown', false, true);

    const payload = computeTeamOfWeekFromRows(rows, audit as any, '2026-12-21T00:00:00Z');
    expect(payload.criteriaStatus).toBe('approved');
    expect(payload.criteriaVersion).toBe('totw-v2-C');
    // Раскрываем состав только в тестовом режиме с полным покрытием.
    const scoreFor = (minutes: number, levels: string[]) => {
      const extra = levels.map((level, n) => ({ ...rows[0], matchKey: 'm'+(n+1), minutesPlayed: minutes, maxProvenLevel: level }));
      const games = Array.from({length:4}, (_, n) => ({flashId:'m'+(n+1), dateUtc:audit[0]!.dateUtc + n*86400}));
      const demo = computeTeamOfWeekFromRows([...rows.slice(2), ...extra], games, payload.generatedAt, {demo:true});
      return demo.weeks[0]!.slots.find(s=>s.slot==='GK')!.player!;
    };
    expect(scoreFor(45,['x2'])).toMatchObject({ score:83.33, scoreBreakdown:{performance:70,minutes:10,matches:3.33} });
    expect(scoreFor(90,['x1','x2']).score).toBe(79.17);
    expect(scoreFor(120,['x2','x2','x2','x2']).score).toBe(100);
    const ok={approvedWeeks:new Set(['2026-11-30'])};
    const complete=rows.slice(0,13);
    expect(computeTeamOfWeekFromRows(complete,audit,'2026-12-07T05:59:59Z',ok).weeks[0]?.status).toBe('insufficient_data');
    expect(computeTeamOfWeekFromRows(complete,audit,'2026-12-07T06:00:00Z',ok).weeks[0]?.status).toBe('final');
    expect(computeTeamOfWeekFromRows(rows,audit,payload.generatedAt,ok).weeks[0]?.status).toBe('insufficient_data');
    expect(payload.weeks).toHaveLength(1);
    const week = payload.weeks[0]!;
    // 11 candidates exist, but coverage is incomplete => must NOT be published as final.
    // Preview slots are shown for transparency, but status/coverage remain non-final.
    expect(week.totalConfirmedCandidates).toBe(13);
    expect(week.coverageStatus).toBe('incomplete');
    expect(week.status).toBe('insufficient_data');
    expect(week.slots).toHaveLength(11);
    expect(week.slots.every((s) => s.player !== null)).toBe(true);
    expect(week.slots.find((s) => s.slot === 'GK')!.player!.playerName).toBe('GK1');
    expect(week.coverageNote).toContain('Только 11 кандидатов не означают полную подтверждённую статистику');
  });

  it('does not publish incomplete week when candidates are insufficient', () => {
    const audit = [{ flashId: 'm1', home: 'A', away: 'B', dateUtc: Date.UTC(2026, 11, 1, 12, 0, 0) / 1000 }];
    const rows: any[] = [
      { matchKey: 'id=m1', providerPlayerId: 'GK1', playerName: 'GK1', teamName: 'T', position: 'GK', mapped: true, played: true, minutesPlayed: 90, status: 'resolved', maxProvenLevel: 'x1', finalizableNow: true },
    ];
    const payload = computeTeamOfWeekFromRows(rows, audit as any, '2026-12-21T00:00:00Z');
    const week = payload.weeks[0]!;
    expect(week.status).toBe('insufficient_data');
    expect(week.coverageStatus).toBe('incomplete');
    // Preview shows real candidate, but week is not publishable/final.
    expect(week.slots.find((s) => s.slot === 'GK')!.player!.playerName).toBe('GK1');
    expect(week.slots.filter((s) => s.player === null)).toHaveLength(10);
  });
});
