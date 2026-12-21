import type { PlayerFormSummary, ScoutingRecommendation, ScoutingReport } from './types';

function confidenceFor(form: PlayerFormSummary): 'low' | 'medium' | 'high' {
  const confirmed = form.lastMatches.filter((m) => m.status === 'confirmed').length;
  if (confirmed >= 4) return 'high';
  if (confirmed >= 2) return 'medium';
  return 'low';
}

function avgMultiplier(form: PlayerFormSummary): number | null {
  const vals = form.lastMatches.filter((m) => m.status === 'confirmed').map((m) => m.performanceMultiplier).filter((v): v is number => typeof v === 'number');
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function reasonFor(form: PlayerFormSummary, avg: number | null): string {
  const confirmed = form.lastMatches.filter((m) => m.status === 'confirmed').length;
  if (confirmed === 0) return 'Недостаточно подтверждённых данных. Рекомендация осторожная: проверьте состав и новости перед выбором.';
  const trendPart = form.trend === 'up' ? 'динамика положительная' : form.trend === 'down' ? 'динамика снижается' : form.trend === 'stable' ? 'динамика стабильная' : 'динамика не определена';
  const multPart = avg === null ? 'средний множитель не подтверждён' : `средний подтверждённый множитель ${avg.toFixed(2)}`;
  return `${multPart}, ${trendPart}, подтверждённых матчей: ${confirmed}.`;
}

function toRecommendation(form: PlayerFormSummary): ScoutingRecommendation {
  const avg = avgMultiplier(form);
  const hasConfirmedData = form.lastMatches.some((m) => m.status === 'confirmed');
  const suggestedSlot = form.position === 'GK' ? 'GK' : form.position === 'DEF' ? 'OF1' : 'OF2';
  return {
    playerKey: form.playerKey,
    playerName: form.playerName,
    teamName: form.teamName,
    position: form.position,
    reason: reasonFor(form, avg),
    confidence: confidenceFor(form),
    upcomingMatch: null, // no live schedule in cached fixture; UI shows "нет подтверждённого расписания"
    suggestedSlot,
    formTrend: form.trend,
    avgMultiplier: avg,
    hasConfirmedData,
  };
}

function rank(a: ScoutingRecommendation, b: ScoutingRecommendation): number {
  const conf = { high: 3, medium: 2, low: 1 };
  return conf[b.confidence] - conf[a.confidence]
    || (b.avgMultiplier ?? -1) - (a.avgMultiplier ?? -1)
    || (b.hasConfirmedData ? 1 : 0) - (a.hasConfirmedData ? 1 : 0)
    || a.playerName.localeCompare(b.playerName, 'ru');
}

export function buildScoutingReport(forms: PlayerFormSummary[]): ScoutingReport {
  const all = forms.map(toRecommendation).sort(rank);
  const gk = all.filter((r) => r.position === 'GK').slice(0, 5);
  const def = all.filter((r) => r.position === 'DEF').slice(0, 5);
  const midFwd = all.filter((r) => r.position === 'MID' || r.position === 'FWD').slice(0, 8);

  const hasAny = all.some((r) => r.hasConfirmedData);
  return {
    upcoming: all.filter((r) => r.hasConfirmedData).slice(0, 10),
    bySlot: { GK: gk, OF1: def, OF2: midFwd },
    disclaimer: 'Подсказки основаны только на кэшированных/подтверждённых данных и не являются гарантией результата. Состав автоматически не выставляется.',
    dataStatus: hasAny ? (all.some((r) => !r.hasConfirmedData) ? 'partial' : 'ok') : 'no_confirmed_data',
  };
}
