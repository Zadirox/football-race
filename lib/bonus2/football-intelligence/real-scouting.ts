import 'server-only';

import { canLineupCardPlayMatch, isClubContestMatch } from '@/lib/game/lineup-eligibility';
import { getMyLineup, listLineupMatches } from '@/lib/repo/lineups';
import { listCollection } from '@/lib/repo/cards';
import type { MatchLineupView, OwnedCardView } from '@/lib/types';
import type { PlayerFormSummary, ScoutingRecommendation, ScoutingReport } from './types';
import { buildScoutingReport } from './scouting';

export type RealScoutingContext = {
  profileId: string;
  seasonId: string;
};

export type RealScoutingRecommendation = ScoutingRecommendation & {
  cardInstanceId: string;
  availableMatchCount: number;
  nextMatchLabel: string | null;
  nextMatchKickoffUtc: string | null;
  lockedForNextMatch: boolean;
};

export type RealScoutingReport = {
  bySlot: { GK: RealScoutingRecommendation[]; OF1: RealScoutingRecommendation[]; OF2: RealScoutingRecommendation[] };
  upcomingMatchesConsidered: number;
  ownedCardsConsidered: number;
  disclaimer: string;
  dataStatus: 'ok' | 'partial' | 'no_confirmed_data';
  sourceLabel: string;
};

function normalizeName(v: string | null | undefined): string {
  return (v ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ё/g, 'е')
    .replace(/[^a-z0-9а-я\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formKey(name: string, position: string, team: string | null | undefined): string {
  return `${normalizeName(name)}|${position}|${normalizeName(team)}`;
}

function findForm(forms: PlayerFormSummary[], card: OwnedCardView): PlayerFormSummary | null {
  const pos = card.roleGroup;
  const team = card.clubName ?? card.nationalTeam ?? null;
  const exact = forms.find((f) => formKey(f.playerName, f.position, f.teamName) === formKey(card.playerName, pos, team));
  if (exact) return exact;
  const byNamePos = forms.find((f) => normalizeName(f.playerName) === normalizeName(card.playerName) && f.position === pos);
  if (byNamePos) return byNamePos;
  // fallback: name only (same position group family not required here because card already has roleGroup)
  return forms.find((f) => normalizeName(f.playerName) === normalizeName(card.playerName)) ?? null;
}

function confidenceFrom(form: PlayerFormSummary | null): 'low' | 'medium' | 'high' {
  if (!form) return 'low';
  const confirmed = form.lastMatches.filter((m) => m.status === 'confirmed').length;
  if (confirmed >= 4) return 'high';
  if (confirmed >= 2) return 'medium';
  return 'low';
}

function avgMultiplier(form: PlayerFormSummary | null): number | null {
  if (!form) return null;
  const vals = form.lastMatches.filter((m) => m.status === 'confirmed').map((m) => m.performanceMultiplier).filter((v): v is number => typeof v === 'number');
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function reasonFor(form: PlayerFormSummary | null, card: OwnedCardView, availableMatchCount: number, nextLocked: boolean): string {
  const parts: string[] = [];
  if (form) {
    const confirmed = form.lastMatches.filter((m) => m.status === 'confirmed').length;
    const avg = avgMultiplier(form);
    if (confirmed === 0) {
      parts.push('Нет подтверждённой истории формы в кэшированной выборке.');
    } else {
      parts.push(`Подтверждённых матчей: ${confirmed}.`);
      if (avg !== null) parts.push(`Средний подтверждённый множитель ${avg.toFixed(2)}.`);
      parts.push(form.trend === 'up' ? 'Динамика положительная.' : form.trend === 'down' ? 'Динамика снижается.' : form.trend === 'stable' ? 'Динамика стабильная.' : 'Динамика не определена.');
    }
  } else {
    parts.push('Для этой карточки нет подтверждённой истории формы в кэшированной выборке.');
  }
  parts.push(`Доступна для ${availableMatchCount} предстоящего матча(ей) из вашей коллекции.`);
  if (nextLocked) parts.push('Ближайший подходящий матч уже заблокирован для изменения состава.');
  return parts.join(' ');
}

function nextMatchLabel(match: MatchLineupView): string {
  return `${match.homeName} — ${match.awayName}`;
}

function isUpcomingMatch(match: MatchLineupView, nowMs: number): boolean {
  const kickoff = Date.parse(match.kickoffUtc);
  if (Number.isNaN(kickoff)) return false;
  if (kickoff <= nowMs) return false;
  // exclude cancelled/finished
  if (match.status === 'FT' || match.status === 'CANC' || match.status === 'ABD' || match.status === 'PST') return false;
  return true;
}

function cardEligibleForMatch(card: OwnedCardView, match: MatchLineupView): boolean {
  return canLineupCardPlayMatch(card, {
    homeName: match.homeName,
    awayName: match.awayName,
    leagueCode: match.leagueCode ?? null,
  });
}

function slotForCard(roleGroup: OwnedCardView['roleGroup']): 'GK' | 'OF1' | 'OF2' {
  if (roleGroup === 'GK') return 'GK';
  if (roleGroup === 'DEF') return 'OF1';
  return 'OF2'; // MID/FWD
}

function sortRecs(a: RealScoutingRecommendation, b: RealScoutingRecommendation): number {
  const conf = { high: 3, medium: 2, low: 1 };
  return conf[b.confidence] - conf[a.confidence]
    || (b.availableMatchCount - a.availableMatchCount)
    || ((b.avgMultiplier ?? -1) - (a.avgMultiplier ?? -1))
    || ((b.lockedForNextMatch ? 0 : 1) - (a.lockedForNextMatch ? 0 : 1))
    || a.playerName.localeCompare(b.playerName, 'ru');
}

export async function buildRealScoutingReport(
  ctx: RealScoutingContext,
  forms: PlayerFormSummary[],
  now = new Date(),
): Promise<RealScoutingReport> {
  const [matches, ownedCards] = await Promise.all([
    listLineupMatches(ctx.seasonId),
    listCollection(ctx.profileId, ctx.seasonId),
  ]);

  const nowMs = now.getTime();
  const upcoming = matches.filter((m) => isUpcomingMatch(m, nowMs));

  // Resolve slots for upcoming matches to know lock/occupancy context (read-only)
  const upcomingWithSlots: MatchLineupView[] = await Promise.all(
    upcoming.slice(0, 30).map(async (match) => {
      const slots = await getMyLineup(match.matchId, ctx.profileId, ctx.seasonId).catch(() => match.slots ?? []);
      return { ...match, slots };
    }),
  );

  const recs: RealScoutingRecommendation[] = [];
  for (const card of ownedCards) {
    const eligibleMatches = upcomingWithSlots.filter((m) => cardEligibleForMatch(card, m));
    if (eligibleMatches.length === 0) continue; // do not recommend unavailable for upcoming lineups

    const next = eligibleMatches[0] ?? null;
    const form = findForm(forms, card);
    const slot = slotForCard(card.roleGroup);
    const lockedForNextMatch = next ? Boolean(next.locked) : false;
    const availableMatchCount = eligibleMatches.filter((m) => !m.locked).length;

    recs.push({
      playerKey: `card:${card.instanceId}`,
      playerName: card.playerName,
      teamName: card.clubName ?? card.nationalTeam ?? null,
      position: card.roleGroup,
      reason: reasonFor(form, card, eligibleMatches.length, lockedForNextMatch),
      confidence: confidenceFrom(form),
      upcomingMatch: next ? { matchKey: next.matchId, label: nextMatchLabel(next), kickoffAt: next.kickoffUtc } : null,
      suggestedSlot: slot,
      formTrend: form?.trend ?? 'unknown',
      avgMultiplier: avgMultiplier(form),
      hasConfirmedData: Boolean(form && form.lastMatches.some((m) => m.status === 'confirmed')),
      cardInstanceId: card.instanceId,
      availableMatchCount,
      nextMatchLabel: next ? nextMatchLabel(next) : null,
      nextMatchKickoffUtc: next?.kickoffUtc ?? null,
      lockedForNextMatch,
    });
  }

  const bySlot = {
    GK: recs.filter((r) => r.suggestedSlot === 'GK').sort(sortRecs).slice(0, 5),
    OF1: recs.filter((r) => r.suggestedSlot === 'OF1').sort(sortRecs).slice(0, 5),
    OF2: recs.filter((r) => r.suggestedSlot === 'OF2').sort(sortRecs).slice(0, 5),
  };

  // Ensure OF2 also gets MID/FWD (slotForCard maps MID/FWD to OF2; DEF to OF1). That's a reasonable split.
  // Also include DEF as OF2 candidates if OF1 empty? No - keep simple and predictable.
  const any = recs.some((r) => r.hasConfirmedData);
  return {
    bySlot,
    upcomingMatchesConsidered: upcomingWithSlots.length,
    ownedCardsConsidered: ownedCards.length,
    disclaimer: 'Подсказки основаны на вашей реальной коллекции и ближайших доступных матчах. Форма/множители берутся из кэшированной подтверждённой выборки (без новых запросов к внешнему API). Состав автоматически не выставляется, результат не гарантируется.',
    dataStatus: any ? (recs.some((r) => !r.hasConfirmedData) ? 'partial' : 'ok') : 'no_confirmed_data',
    sourceLabel: 'Реальная коллекция и календарь матчей из БД + кэшированная история формы (тестовая выборка).',
  };
}

// Convenience for lineups page: top 1 per slot.
export async function buildRealScoutingHints(ctx: RealScoutingContext, forms: PlayerFormSummary[]) {
  const report = await buildRealScoutingReport(ctx, forms);
  return (['GK', 'OF1', 'OF2'] as const).flatMap((slot) => {
    const top = report.bySlot[slot][0];
    return top ? [{ slot, name: top.playerName, reason: top.reason, confidence: top.confidence, nextMatchLabel: top.nextMatchLabel }] : [];
  });
}
