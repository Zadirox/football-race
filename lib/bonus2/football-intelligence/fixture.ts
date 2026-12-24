import fs from 'node:fs';
import path from 'node:path';
import type { BonusLevel, CardRarity, PerformancePosition } from '@/lib/bonus2/performance/types';
import type { CardAccrualHistoryItem, FootballIntelligencePayload, FormStatus, PlayerMatchFormEntry, PlayerFormSummary } from './types';
import { buildPersonalReports } from './reports';
import { buildScoutingReport } from './scouting';

export type DryRunRow = {
  total?: number;
  compensation?: number;
  matchKey: string;
  file: string;
  playerName: string;
  teamName: string | null;
  position: PerformancePosition;
  rarity: CardRarity;
  providerPlayerId: string | null;
  played: boolean | null;
  goals?: number | null; assists?: number | null; shots?: number | null;
  rating?: number | null;
  minutesPlayed: number | null;
  status: string;
  maxProvenLevel: BonusLevel;
  provisionalLevel: BonusLevel;
  finalizableNow: boolean;
  topupPossible: boolean;
  blockedLevels: string[];
  unknownReasons: string[];
  newBase: number;
  newProven: number;
  newProvisional: number;
  oldAward: number;
  mapped: boolean;
};

type AuditMatch = {
  leagueName?: string;
  flashId?: string;
  home?: string;
  away?: string;
  dateUtc?: number;
  statusName?: string;
};

const LEVEL_MULT: Record<BonusLevel, number> = { x0: 0, x1: 1, x1_5: 1.5, x2: 2 };

function safeReadJson<T>(filePath: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

function matchLabel(matchKey: string, auditByFlash: Map<string, AuditMatch>, index: number): { label: string; opponent: string | null; playedAt: string | null; confirmed: boolean } {
  const flash = matchKey.startsWith('id=') ? matchKey.slice(3) : matchKey;
  const m = auditByFlash.get(flash);
  if (m) {
    const dt = typeof m.dateUtc === 'number' ? new Date(m.dateUtc * 1000).toISOString() : null;
    const opp = m.home && m.away ? `${m.home} — ${m.away}` : null;
    const label = opp ? `${opp}` : `Матч ${index + 1}`;
    const confirmed = (m.statusName ?? '').toLowerCase().includes('finished') || (m.statusName ?? '').toLowerCase().includes('after');
    return { label, opponent: opp, playedAt: dt, confirmed };
  }
  return { label: `Кэшированный матч ${index + 1}`, opponent: null, playedAt: null, confirmed: true };
}

function trendFromMultipliers(values: Array<number | null>): { trend: 'up' | 'down' | 'stable' | 'unknown'; label: string } {
  const nums = values.filter((v): v is number => typeof v === 'number');
  if (nums.length < 2) return { trend: 'unknown', label: 'Недостаточно подтверждённых матчей для динамики' };
  const recent = nums.slice(0, Math.min(3, nums.length));
  const older = nums.slice(Math.min(3, nums.length));
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const recentAvg = avg(recent);
  const olderAvg = older.length ? avg(older) : recentAvg;
  const diff = recentAvg - olderAvg;
  if (diff >= 0.25) return { trend: 'up', label: 'Форма улучшается' };
  if (diff <= -0.25) return { trend: 'down', label: 'Форма снижается' };
  return { trend: 'stable', label: 'Форма стабильная' };
}

function positionIndicators(position: PerformancePosition, entries: PlayerMatchFormEntry[]): PlayerFormSummary['positionIndicators'] {
  const confirmed = entries.filter((e) => e.status === 'confirmed');
  const played = confirmed.filter((e) => (e.minutesPlayed ?? 0) > 0);
  const avgMin = played.length ? played.reduce((a, e) => a + (e.minutesPlayed ?? 0), 0) / played.length : null;
  const highImpact = confirmed.filter((e) => (e.performanceMultiplier ?? 0) >= 1.5).length;
  const base = [
    { key: 'confirmed_matches', label: 'Подтверждённых матчей', value: confirmed.length, unit: '' },
    { key: 'avg_minutes', label: 'Средние минуты', value: avgMin === null ? null : Math.round(avgMin), unit: 'мин' },
    { key: 'impact_matches', label: 'Матчи с множителем x1.5+ / x2', value: confirmed.length ? highImpact : null, unit: '' },
  ];
  const byPos: Record<PerformancePosition, Array<{ key: string; label: string; hint: string }>> = {
    GK: [
      { key: 'gk_clean_sheet_signal', label: 'Сигнал надёжности (по доступным данным)', hint: 'Точный показатель доступен только при подтверждённой статистике.' },
    ],
    DEF: [
      { key: 'def_def_actions_signal', label: 'Сигнал оборонительных действий', hint: 'Точный показатель доступен только при подтверждённой статистике.' },
    ],
    MID: [
      { key: 'mid_creative_signal', label: 'Сигнал созидания', hint: 'Точный показатель доступен только при подтверждённой статистике.' },
    ],
    FWD: [
      { key: 'fwd_attack_signal', label: 'Сигнал атакующего вклада', hint: 'Точный показатель доступен только при подтверждённой статистике.' },
    ],
  };
  const extra = byPos[position].map((x) => ({ ...x, value: null as number | null, unit: '' }));
  return [...base, ...extra];
}

function statusFromRow(row: DryRunRow & {engineMode?: string}): FormStatus {
  if ((row as any).engineMode === 'shadow') return 'preliminary';
  if (row.status === 'not_participated') return 'not_participated';
  if (row.status === 'resolved' && row.finalizableNow) return 'confirmed';
  if (row.status === 'pending_unknown' || row.status === 'manual_review' || !row.finalizableNow) return 'preliminary';
  if (row.played === null) return 'missing';
  return 'preliminary';
}

function reasonLabel(row: DryRunRow): string {
  if (row.status === 'not_participated') return 'Участие в матче не подтверждено — бонус не начисляется.';
  if (statusFromRow(row)==='preliminary') return 'Предварительные данные. Начисление не подтверждено.';
  if (row.maxProvenLevel === 'x2') return 'Подтверждён максимальный уровень выступления (x2).';
  if (row.maxProvenLevel === 'x1_5') return 'Подтверждён уровень выступления x1.5.';
  if (row.maxProvenLevel === 'x1') return 'Подтверждён базовый уровень выступления (x1).';
  if (row.status === 'pending_unknown') return 'Недостаточно подтверждённых данных для финального решения.';
  return 'Данные требуют проверки.';
}

export function loadFootballIntelligenceFixture(): FootballIntelligencePayload {
  const root = process.cwd();
  const dryRunPath = path.join(root, 'data', 'bonus2', 'out', 'b3_dry_run_performance.json');
  const auditPath = path.join(root, 'data', 'bonus2', 'out', 'stats_audit_ls.json');

  const dryRun = safeReadJson<{ evaluations?: DryRunRow[] }>(dryRunPath);
  const audit = safeReadJson<{ matches?: AuditMatch[] }>(auditPath);
  const rows = (dryRun?.evaluations ?? []).filter((r) => r && r.playerName && r.position);

  return buildIntelligence(rows, audit?.matches ?? [], false);
}

export function buildIntelligence(rows: DryRunRow[], matches: AuditMatch[], real: boolean): FootballIntelligencePayload {
  const auditByFlash = new Map<string, AuditMatch>();
  for (const m of matches) {
    if (m.flashId) auditByFlash.set(m.flashId, m);
  }
  const matchKeys = Array.from(new Set(rows.map((r) => r.matchKey)));
  const matchMeta = new Map<string, { label: string; opponent: string | null; playedAt: string | null; confirmed: boolean; index: number }>();
  matchKeys.forEach((k, i) => { matchMeta.set(k, { ...matchLabel(k, auditByFlash, i), index: i }); });

  // Group by player (providerPlayerId preferred, fallback name+position)
  const byPlayer = new Map<string, DryRunRow[]>();
  for (const row of rows) {
    const key = row.providerPlayerId ? `p:${row.providerPlayerId}` : `n:${row.playerName}|${row.position}|${row.teamName ?? ''}`;
    const arr = byPlayer.get(key) ?? [];
    arr.push(row);
    byPlayer.set(key, arr);
  }

  const forms: PlayerFormSummary[] = [];
  const accrualHistory: CardAccrualHistoryItem[] = [];

  for (const [playerKey, playerRows] of byPlayer.entries()) {
    // newest first by match index desc (fixture order proxy)
    const sorted = [...playerRows].sort((a, b) => (matchMeta.get(b.matchKey)?.index ?? 0) - (matchMeta.get(a.matchKey)?.index ?? 0));
    const sample = sorted[0]!;
    const entries: PlayerMatchFormEntry[] = sorted.map((r) => {
      const meta = matchMeta.get(r.matchKey);
      const status = statusFromRow(r);
      const mult = LEVEL_MULT[r.maxProvenLevel];
      return {
        matchKey: r.matchKey,
        matchLabel: meta?.label ?? r.matchKey,
        opponent: meta?.opponent ?? null,
        playedAt: meta?.playedAt ?? null,
        status,
        minutesPlayed: typeof r.minutesPlayed === 'number' ? r.minutesPlayed : null,
        rating:r.rating??null, goals:r.goals??null, assists:r.assists??null, shots:r.shots??null,
        position: r.position,
        performanceLevel: r.maxProvenLevel,
        performanceMultiplier: mult,
        provisional: !r.finalizableNow,
        note: reasonLabel(r),
      };
    });

    const last5 = entries.slice(0, 5);
    const confirmedRatings = last5.map((e) => e.rating).filter((v): v is number => typeof v === 'number');
    const trend = trendFromMultipliers(last5.map((e) => e.performanceMultiplier));
    const confirmedCount = last5.filter((e) => e.status === 'confirmed').length;
    const dataStatus: PlayerFormSummary['dataStatus'] = confirmedCount >= 3 ? 'ok' : confirmedCount > 0 ? 'partial' : 'no_confirmed_data';
    const dataNotice = confirmedCount === 0
      ? 'Нет подтверждённых матчей в кэшированной выборке. Это не означает плохое выступление.'
      : dataStatus === 'partial'
        ? 'Часть матчей без подтверждённой статистики или с предварительным статусом.'
        : 'Показаны последние подтверждённые/кэшированные матчи из тестовой выборки.';

    forms.push({
      playerKey,
      playerName: sample.playerName,
      teamName: sample.teamName,
      position: sample.position,
      rarity: sample.rarity ?? null,
      lastMatches: last5,
      averageRating: confirmedRatings.length ? confirmedRatings.reduce((a, b) => a + b, 0) / confirmedRatings.length : null,
      ratingMatchesCount: confirmedRatings.length,
      trend: trend.trend,
      trendLabel: trend.label,
      multipliersHistory: last5.map((e) => ({ matchLabel: e.matchLabel, multiplier: e.performanceMultiplier, provisional: e.provisional, status: e.status })),
      positionIndicators: positionIndicators(sample.position, last5),
      dataStatus,
      dataNotice,
    });

    for (const r of sorted) {
      const meta = matchMeta.get(r.matchKey);
      const status = statusFromRow(r);
      const finalPoints = r.finalizableNow ? r.newProven : null;
      const provisionalPoints = r.newProvisional;
      const compensationMultiplier = r.compensation ?? null; // not in cached dry-run; shown as unavailable in UI
      accrualHistory.push({
        id: `fx:${playerKey}:${r.matchKey}`,
        playerKey,
        playerName: r.playerName,
        teamName: r.teamName,
        position: r.position,
        rarity: r.rarity,
        matchKey: r.matchKey,
        matchLabel: meta?.label ?? r.matchKey,
        opponent: meta?.opponent ?? null,
        playedAt: meta?.playedAt ?? null,
        basePoints: r.newBase,
        performanceMultiplier: LEVEL_MULT[r.maxProvenLevel],
        performanceReason: reasonLabel(r),
        compensationMultiplier,
        finalPoints: real && status!=='confirmed' ? null : r.total ?? finalPoints ?? provisionalPoints,
        status: status === 'confirmed' ? 'final' : status === 'not_participated' ? 'not_participated' : status === 'missing' ? 'pending_unknown' : 'preliminary',
        correctionNote: r.topupPossible ? 'Возможна корректировка только как доначисление после подтверждения данных.' : null,
        source: real ? 'real' : 'cached_fixture',
      });
    }
  }

  // stable sort: more confirmed data first, then name
  forms.sort((a, b) => {
    const ad = a.dataStatus === 'ok' ? 0 : a.dataStatus === 'partial' ? 1 : 2;
    const bd = b.dataStatus === 'ok' ? 0 : b.dataStatus === 'partial' ? 1 : 2;
    return ad - bd || a.playerName.localeCompare(b.playerName, 'ru');
  });
  accrualHistory.sort((a, b) => (b.playedAt ?? '').localeCompare(a.playedAt ?? '') || a.playerName.localeCompare(b.playerName, 'ru'));

  const reports = buildPersonalReports(forms, accrualHistory);
  const scouting = buildScoutingReport(forms);

  return {
    generatedAt: new Date().toISOString(),
    source: real ? 'real' : 'cached_fixture',
    sourceLabel: real ? 'Оценки состава за сезон' : 'Кэшированная тестовая выборка B3 dry-run (20 матчей, без запросов к внешнему API). Не является live-начислением.',
    forms,
    accrualHistory,
    reports,
    scouting,
  };
}

// Small helper for tests / deterministic usage
export function _test_matchLabel(matchKey: string, index: number) {
  return matchLabel(matchKey, new Map(), index);
}
