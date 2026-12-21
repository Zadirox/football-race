import { describe, expect, it } from 'vitest';
import { buildPersonalReports, buildScoutingReport } from '@/lib/bonus2/football-intelligence';
import type { CardAccrualHistoryItem, PlayerFormSummary } from '@/lib/bonus2/football-intelligence';

function form(partial: Partial<PlayerFormSummary>): PlayerFormSummary {
  return {
    playerKey: partial.playerKey ?? 'p1',
    playerName: partial.playerName ?? 'Игрок',
    teamName: partial.teamName ?? 'Команда',
    position: partial.position ?? 'MID',
    rarity: partial.rarity ?? 'rare',
    lastMatches: partial.lastMatches ?? [],
    averageRating: partial.averageRating ?? null,
    ratingMatchesCount: partial.ratingMatchesCount ?? 0,
    trend: partial.trend ?? 'unknown',
    trendLabel: partial.trendLabel ?? 'Нет динамики',
    multipliersHistory: partial.multipliersHistory ?? [],
    positionIndicators: partial.positionIndicators ?? [],
    dataStatus: partial.dataStatus ?? 'no_confirmed_data',
    dataNotice: partial.dataNotice ?? '',
  };
}

function hist(partial: Partial<CardAccrualHistoryItem>): CardAccrualHistoryItem {
  return {
    id: partial.id ?? 'h1',
    playerKey: partial.playerKey ?? 'p1',
    playerName: partial.playerName ?? 'Игрок',
    teamName: partial.teamName ?? 'Команда',
    position: partial.position ?? 'MID',
    rarity: partial.rarity ?? 'rare',
    matchKey: partial.matchKey ?? 'm1',
    matchLabel: partial.matchLabel ?? 'Матч 1',
    opponent: partial.opponent ?? 'A — B',
    playedAt: partial.playedAt ?? '2026-01-01T00:00:00.000Z',
    basePoints: partial.basePoints ?? 30,
    performanceMultiplier: partial.performanceMultiplier ?? 1,
    performanceReason: partial.performanceReason ?? 'Причина',
    compensationMultiplier: partial.compensationMultiplier ?? null,
    finalPoints: partial.finalPoints ?? 30,
    status: partial.status ?? 'final',
    correctionNote: partial.correctionNote ?? null,
    source: partial.source ?? 'cached_fixture',
  };
}

describe('football intelligence (B5)', () => {
  it('строит личные отчёты только по подтверждённым начислениям', () => {
    const reports = buildPersonalReports([
      form({ playerKey: 'p1', playerName: 'A', position: 'MID' }),
      form({ playerKey: 'p2', playerName: 'B', position: 'GK' }),
    ], [
      hist({ id: '1', playerKey: 'p1', playerName: 'A', position: 'MID', basePoints: 30, performanceMultiplier: 2, finalPoints: 60, status: 'final' }),
      hist({ id: '2', playerKey: 'p1', playerName: 'A', position: 'MID', basePoints: 30, performanceMultiplier: 1.5, finalPoints: 45, status: 'final' }),
      hist({ id: '3', playerKey: 'p2', playerName: 'B', position: 'GK', basePoints: 20, performanceMultiplier: 1, finalPoints: 20, status: 'preliminary' }),
    ]);

    expect(reports.bestPlayers[0]).toMatchObject({ playerKey: 'p1', totalFinalPoints: 105, confirmedMatches: 2 });
    expect(reports.lineupEfficiency.finalizedSlots).toBe(2);
    expect(reports.lineupEfficiency.totalFinalPoints).toBe(105);
    expect(reports.bonusPointsByPosition.find((p) => p.position === 'GK')?.points).toBe(0);
    expect(reports.bonusPointsByPosition.find((p) => p.position === 'MID')?.points).toBe(105);
  });

  it('формирует скаутинг-подсказки без автоподстановки и с объяснением', () => {
    const scouting = buildScoutingReport([
      form({
        playerKey: 'g1', playerName: 'Вратарь', position: 'GK', dataStatus: 'ok',
        trend: 'up', trendLabel: 'Форма улучшается',
        lastMatches: [
          { matchKey: 'm1', matchLabel: 'M1', opponent: null, playedAt: null, status: 'confirmed', minutesPlayed: 90, rating: null, position: 'GK', performanceLevel: 'x2', performanceMultiplier: 2, provisional: false, note: null },
          { matchKey: 'm2', matchLabel: 'M2', opponent: null, playedAt: null, status: 'confirmed', minutesPlayed: 90, rating: null, position: 'GK', performanceLevel: 'x1_5', performanceMultiplier: 1.5, provisional: false, note: null },
        ],
      }),
      form({ playerKey: 'd1', playerName: 'Защитник', position: 'DEF', dataStatus: 'partial', lastMatches: [] }),
    ]);

    expect(scouting.disclaimer).toContain('не являются гарантией');
    expect(scouting.bySlot.GK[0]?.playerName).toBe('Вратарь');
    expect(scouting.bySlot.GK[0]?.reason).toContain('средний подтверждённый множитель');
    expect(scouting.bySlot.OF1[0]?.hasConfirmedData).toBe(false);
  });

  it('не считает отсутствие статистики отрицательным сигналом в тексте причины', () => {
    const scouting = buildScoutingReport([
      form({ playerKey: 'x', playerName: 'Нет данных', position: 'FWD', dataStatus: 'no_confirmed_data', lastMatches: [] }),
    ]);
    expect(scouting.bySlot.OF2[0]?.reason.toLowerCase()).not.toContain('плох');
    expect(scouting.bySlot.OF2[0]?.reason).toContain('Недостаточно подтверждённых данных');
  });
});
