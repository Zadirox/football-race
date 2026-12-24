import type { CardAccrualHistoryItem, PersonalReports, PlayerFormSummary } from './types';

const POS_ORDER = ['GK', 'DEF', 'MID', 'FWD'] as const;

export function buildPersonalReports(forms: PlayerFormSummary[], history: (Pick<CardAccrualHistoryItem,'playerKey'|'playerName'|'position'|'status'|'performanceMultiplier'|'finalPoints'> & {basePoints:number|null})[], personal=false): PersonalReports {
  const finalHistory = history.filter((h) => h.status === 'final');

  const byPlayer = new Map<string, { playerKey: string; playerName: string; position: PlayerFormSummary['position']; totalFinalPoints: number; multSum: number; multCount: number; confirmedMatches: number }>();
  for (const h of finalHistory) {
    const row = byPlayer.get(h.playerKey) ?? { playerKey: h.playerKey, playerName: h.playerName, position: h.position, totalFinalPoints: 0, multSum: 0, multCount: 0, confirmedMatches: 0 };
    row.totalFinalPoints += h.finalPoints ?? 0;
    if (typeof h.performanceMultiplier === 'number') { row.multSum += h.performanceMultiplier; row.multCount += 1; }
    row.confirmedMatches += 1;
    byPlayer.set(h.playerKey, row);
  }

  const bestPlayers = Array.from(byPlayer.values())
    .map((r) => ({ playerKey: r.playerKey, playerName: r.playerName, position: r.position, totalFinalPoints: r.totalFinalPoints, avgMultiplier: r.multCount ? r.multSum / r.multCount : null, confirmedMatches: r.confirmedMatches }))
    .sort((a, b) => b.totalFinalPoints - a.totalFinalPoints || (b.avgMultiplier ?? 0) - (a.avgMultiplier ?? 0))
    .slice(0, 8);

  const finalizedSlots = finalHistory.length;
  const totalBasePoints = finalHistory.flatMap(h=>h.basePoints===null?[]:[h.basePoints]).reduce((s,n)=>s+n,0);
  const totalFinalPoints = finalHistory.reduce((s, h) => s + (h.finalPoints ?? 0), 0);
  const multVals = finalHistory.map((h) => h.performanceMultiplier).filter((v): v is number => typeof v === 'number');
  const avgMultiplier = multVals.length ? multVals.reduce((a, b) => a + b, 0) / multVals.length : null;

  const byPos = new Map<string, { position: (typeof POS_ORDER)[number]; points: number; finalizedSlots: number; multSum: number; multCount: number; matches: number }>();
  for (const pos of POS_ORDER) byPos.set(pos, { position: pos, points: 0, finalizedSlots: 0, multSum: 0, multCount: 0, matches: 0 });
  for (const h of finalHistory) {
    const row = byPos.get(h.position);
    if (!row) continue;
    row.points += h.finalPoints ?? 0;
    row.finalizedSlots += 1;
    row.matches += 1;
    if (typeof h.performanceMultiplier === 'number') { row.multSum += h.performanceMultiplier; row.multCount += 1; }
  }

  const bonusPointsByPosition = Array.from(byPos.values()).map((r) => ({ position: r.position, points: r.points, finalizedSlots: r.finalizedSlots }));
  const positionHistory = Array.from(byPos.values()).map((r) => ({ position: r.position, matches: r.matches, avgMultiplier: r.multCount ? r.multSum / r.multCount : null, totalPoints: r.points }));

  const distMap = new Map<string, number>();
  for (const h of personal?finalHistory:history) {
    if(personal && h.performanceMultiplier==null)continue;
    const label = h.status === 'not_participated' ? 'нет участия' : h.status === 'pending_unknown' ? 'неизвестно' : h.status === 'preliminary' ? `предв. x${h.performanceMultiplier ?? 0}` : `x${h.performanceMultiplier ?? 0}`;
    distMap.set(label, (distMap.get(label) ?? 0) + 1);
  }
  const multiplierDistribution = Array.from(distMap.entries()).map(([level, count]) => ({ level, count })).sort((a, b) => b.count - a.count);

  const stability = forms.slice(0, 12).map((f) => {
    const vals = f.lastMatches.map((m) => m.performanceMultiplier).filter((v): v is number => typeof v === 'number');
    if (vals.length < 2) return { playerKey: f.playerKey, playerName: f.playerName, volatility: null, label: 'Недостаточно данных' };
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
    const volatility = Math.sqrt(variance);
    const label = volatility <= 0.2 ? 'Стабильный' : volatility <= 0.5 ? 'Умеренно колеблется' : 'Нестабильный';
    return { playerKey: f.playerKey, playerName: f.playerName, volatility, label };
  });

  return {
    bestPlayers,
    lineupEfficiency: {
      finalizedSlots,
      totalBasePoints,
      totalFinalPoints,
      avgMultiplier,
      note: personal?'Очки включают прежние начисления. База и множители учитываются только для выступлений с известными коэффициентами.':'Расчёт по кэшированной тестовой выборке. Фактические начисления в продукте не изменялись и не пересчитывались.',
    },
    bonusPointsByPosition,
    multiplierDistribution,
    stability,
    positionHistory,
    factsLabel: personal?'Ваши подтверждённые результаты за сезон.':'Показаны фактические результаты кэшированной тестовой выборки (dry-run). Это не прогноз и не live-начисление.',
  };
}
