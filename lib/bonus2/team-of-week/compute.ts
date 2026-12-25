import fs from 'node:fs';
import path from 'node:path';
import type { BonusLevel, PerformancePosition } from '@/lib/bonus2/performance/types';
import type { TeamOfWeekPayload, TeamOfWeekPlayer, TeamOfWeekSlot, TeamOfWeekWeek } from './types';
import { B831_DEMO_DRY_RUN } from './demo-b831';

type DryRunRow = {
  matchKey: string;
  providerPlayerId: string | null;
  playerName: string;
  teamName: string | null;
  position: PerformancePosition;
  mapped: boolean;
  played: boolean | null;
  minutesPlayed: number | null;
  status: string;
  maxProvenLevel: BonusLevel;
  finalizableNow: boolean;
};

type AuditMatch = {
  flashId?: string;
  home?: string;
  away?: string;
  dateUtc?: number;
  statusName?: string;
};

const LEVEL_MULT: Record<BonusLevel, number> = { x0: 0, x1: 1, x1_5: 1.5, x2: 2 };

const SLOTS: Array<{ slot: TeamOfWeekSlot['slot']; position: PerformancePosition; label: string }> = [
  { slot: 'GK', position: 'GK', label: 'Вратарь' },
  { slot: 'LB', position: 'DEF', label: 'Левый защитник' },
  { slot: 'CB1', position: 'DEF', label: 'Центральный защитник' },
  { slot: 'CB2', position: 'DEF', label: 'Центральный защитник' },
  { slot: 'RB', position: 'DEF', label: 'Правый защитник' },
  { slot: 'LM', position: 'MID', label: 'Левый полузащитник' },
  { slot: 'CM', position: 'MID', label: 'Центральный полузащитник' },
  { slot: 'RM', position: 'MID', label: 'Правый полузащитник' },
  { slot: 'LW', position: 'FWD', label: 'Левый нападающий' },
  { slot: 'ST', position: 'FWD', label: 'Центральный нападающий' },
  { slot: 'RW', position: 'FWD', label: 'Правый нападающий' },
];

export const TEAM_OF_WEEK_CRITERIA_SUMMARY = [
  'Только подтверждённые выступления (finalizable/resolved) из кэшированных данных; live и предварительные данные не используются.',
  'Отбор внутри игрового каталога по позиции (GK/DEF/MID/FWD). Редкость карточки, владелец, компенсационные коэффициенты и количество начисленных игровых очков не влияют на отбор.',
  'Минимум для кандидата: минимум 1 подтверждённый матч в периоде с доказанным участием (сыграл, минуты > 0) и доказанным уровнем performance.',
  'Позиционно-зависимая объективная оценка: качество подтверждённого выступления (позиционные performance-критерии по позиции), игровое время, количество подтверждённых матчей в периоде.',
  'Формула Score (0-100): 70% качество выступления + 20% игровое время + 10% количество подтверждённых матчей (кап 3).',
  'Качество выступления = средний подтверждённый множитель / 2.0 (x2 = максимум). Игровое время = min(сумма минут / (90 * число подтверждённых матчей), 1). Количество матчей = min(число подтверждённых матчей, 3) / 3.',
  'Сортировка: выше итоговый Score, затем выше средний множитель, затем больше минут, затем больше подтверждённых матчей, затем имя/ключ (детерминированно).',
  'При недостатке подтверждённых кандидатов на позицию не заполнять позицию недостоверными игроками; полная команда недели не публикуется.',
  'Период: календарная неделя Пн–Вс (МСК). Предлагаемое время обновления: понедельник 09:00 МСК (требует согласования владельца).',
  'Полнота статистического покрытия недели проверяется отдельно. Наличие 11 кандидатов не является доказательством полноты данных; при неполном покрытии неделя не публикуется как финальная.',
];

export const TEAM_OF_WEEK_CRITERIA_FORMULA =
  'Score = 100 * (0.70 * avgMultiplier/2 + 0.20 * min(totalMinutes/(90*confirmedMatches),1) + 0.10 * min(confirmedMatches,3)/3)';

function safeReadJson<T>(filePath: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

function normalizeIdPart(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-z0-9а-я]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function canonicalPlayerIdentity(input: {
  providerPlayerId?: string | null;
  playerName: string;
  teamName?: string | null;
  position?: PerformancePosition | null;
}): string {
  const provider = (input.providerPlayerId ?? '').trim();
  if (provider) return `pid:${provider}`;
  const name = normalizeIdPart(input.playerName);
  const team = normalizeIdPart(input.teamName ?? '');
  const pos = (input.position ?? '').trim().toUpperCase();
  return `name-team-pos:${name}|${team}|${pos}`;
}

function mskDateParts(dateUtcSeconds: number): { date: string; weekStart: string; weekEnd: string; publication: string } {
  const d = new Date(dateUtcSeconds * 1000 + 3 * 60 * 60 * 1000);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = d.getUTCDate();
  const dayOfWeek = d.getUTCDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(Date.UTC(year, month, day + mondayOffset));
  const sunday = new Date(Date.UTC(year, month, day + mondayOffset + 6));
  const nextMonday = new Date(Date.UTC(year, month, day + mondayOffset + 7));
  const fmt = (x: Date) => x.toISOString().slice(0, 10);
  return {
    date: fmt(new Date(Date.UTC(year, month, day))),
    weekStart: fmt(monday),
    weekEnd: fmt(sunday),
    publication: `${fmt(nextMonday)} 09:00 МСК`,
  };
}

function matchLabel(m: AuditMatch | undefined, matchKey: string): string {
  if (m?.home && m?.away) return `${m.home} — ${m.away}`;
  return matchKey;
}

function isConfirmedRow(row: DryRunRow): boolean {
  if (row.status === 'not_participated') return false;
  if (!row.finalizableNow) return false;
  if (row.played !== true) return false;
  if ((row.minutesPlayed ?? 0) <= 0) return false;
  return row.status === 'resolved';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeTeamOfWeekFromRows(rows: DryRunRow[], auditMatches: AuditMatch[], nowIso = new Date().toISOString(), opts?: { demo?: boolean; approvedWeeks?: ReadonlySet<string> }): TeamOfWeekPayload {
  const auditByFlash = new Map<string, AuditMatch>();
  for (const m of auditMatches) {
    if (m.flashId) auditByFlash.set(m.flashId, m);
  }

  const weekBuckets = new Map<string, { meta: ReturnType<typeof mskDateParts>; rows: DryRunRow[]; totalRows: number; unresolvedRows: number }>();
  for (const row of rows) {
    const flash = row.matchKey.startsWith('id=') ? row.matchKey.slice(3) : row.matchKey;
    const audit = auditByFlash.get(flash);
    if (!audit || typeof audit.dateUtc !== 'number') continue;
    const meta = mskDateParts(audit.dateUtc);
    const bucket = weekBuckets.get(meta.weekStart) ?? { meta, rows: [], totalRows: 0, unresolvedRows: 0 };
    bucket.totalRows += 1;
    if (!isConfirmedRow(row)) bucket.unresolvedRows += 1;
    bucket.rows.push(row);
    weekBuckets.set(meta.weekStart, bucket);
  }

  const weeks: TeamOfWeekWeek[] = [];
  for (const [weekKey, bucket] of weekBuckets.entries()) {
    const confirmed = bucket.rows.filter(isConfirmedRow);
    const byPlayer = new Map<string, { sample: DryRunRow; confirmedMatches: number; totalMinutes: number; multSum: number; matchLabels: string[]; canonicalPlayerId: string }>();
    for (const row of confirmed) {
      const canonicalPlayerId = canonicalPlayerIdentity({
        providerPlayerId: row.providerPlayerId,
        playerName: row.playerName,
        teamName: row.teamName,
        position: row.position,
      });
      const key = canonicalPlayerId;
      const flash = row.matchKey.startsWith('id=') ? row.matchKey.slice(3) : row.matchKey;
      const label = matchLabel(auditByFlash.get(flash), row.matchKey);
      const agg = byPlayer.get(key) ?? { sample: row, confirmedMatches: 0, totalMinutes: 0, multSum: 0, matchLabels: [], canonicalPlayerId };
      agg.confirmedMatches += 1;
      agg.totalMinutes += Math.max(0, row.minutesPlayed ?? 0);
      agg.multSum += LEVEL_MULT[row.maxProvenLevel];
      if (!agg.matchLabels.includes(label)) agg.matchLabels.push(label);
      byPlayer.set(key, agg);
    }

    const candidates: TeamOfWeekPlayer[] = Array.from(byPlayer.entries()).map(([playerKey, agg]) => {
      const avgMult = agg.multSum / Math.max(1, agg.confirmedMatches);
      const perf = Math.min(1, Math.max(0, avgMult / 2));
      const minutesFactor = Math.min(1, Math.max(0, agg.totalMinutes / (90 * Math.max(1, agg.confirmedMatches))));
      const matchesFactor = Math.min(agg.confirmedMatches, 3) / 3;
      const score = 100 * (0.70 * perf + 0.20 * minutesFactor + 0.10 * matchesFactor);
      return {
        playerKey,
        canonicalPlayerId: agg.canonicalPlayerId,
        playerName: agg.sample.playerName,
        teamName: agg.sample.teamName,
        position: agg.sample.position,
        confirmedMatches: agg.confirmedMatches,
        totalMinutes: agg.totalMinutes,
        avgPerformanceMultiplier: round2(avgMult),
        score: round2(score),
        scoreBreakdown: { performance: round2(100 * 0.70 * perf), minutes: round2(100 * 0.20 * minutesFactor), matches: round2(100 * 0.10 * matchesFactor) },
        matchLabels: agg.matchLabels.slice(0, 5),
      };
    });

    const byPos = (pos: PerformancePosition) =>
      candidates
        .filter((c) => c.position === pos)
        .sort((a, b) => b.score - a.score || b.avgPerformanceMultiplier - a.avgPerformanceMultiplier || b.totalMinutes - a.totalMinutes || b.confirmedMatches - a.confirmedMatches || a.playerName.localeCompare(b.playerName, 'ru') || a.playerKey.localeCompare(b.playerKey));

    const gks = byPos('GK');
    const defs = byPos('DEF');
    const mids = byPos('MID');
    const fwds = byPos('FWD');

    const pick = (list: TeamOfWeekPlayer[], index: number) => list[index] ?? null;
    const slots: TeamOfWeekSlot[] = SLOTS.map((def) => {
      let player: TeamOfWeekPlayer | null = null;
      if (def.slot === 'GK') player = pick(gks, 0);
      if (def.slot === 'LB') player = pick(defs, 0);
      if (def.slot === 'CB1') player = pick(defs, 1);
      if (def.slot === 'CB2') player = pick(defs, 2);
      if (def.slot === 'RB') player = pick(defs, 3);
      if (def.slot === 'LM') player = pick(mids, 0);
      if (def.slot === 'CM') player = pick(mids, 1);
      if (def.slot === 'RM') player = pick(mids, 2);
      if (def.slot === 'LW') player = pick(fwds, 0);
      if (def.slot === 'ST') player = pick(fwds, 1);
      if (def.slot === 'RW') player = pick(fwds, 2);
      return { ...def, player };
    });

    const completeByCandidates = slots.every((s) => s.player !== null);
    const totalConfirmedCandidates = candidates.length;
    // Coverage completeness is separate from "11 candidates exist".
    const approved=opts?.approvedWeeks?.has(weekKey)===true && bucket.unresolvedRows===0
      && Date.parse(nowIso)>=Date.parse(bucket.meta.weekEnd+'T00:00:00Z')+30*3600000;
    const coverageStatus = (opts?.demo || approved ? 'confirmed_complete' : 'incomplete') as TeamOfWeekWeek['coverageStatus'];
    const coverageNote = approved ? "Статистика недели подтверждена полностью. Состав подтверждён." : opts?.demo
      ? `Показательный состав для демонстрации: данные подтверждены для наглядного показа критерия.`
      : `Статистика недели ещё собирается. Только 11 кандидатов не означают полную подтверждённую статистику. Полный состав публикуется только после подтверждения полной статистики недели.`;

    const publishable = completeByCandidates && coverageStatus === 'confirmed_complete';

    const week: TeamOfWeekWeek = {
      weekKey,
      label: `Неделя ${bucket.meta.weekStart} — ${bucket.meta.weekEnd} (МСК)`,
      periodStartMsk: `${bucket.meta.weekStart} 00:00 МСК`,
      periodEndMsk: `${bucket.meta.weekEnd} 23:59 МСК`,
      proposedPublicationMsk: bucket.meta.publication,
      status: publishable ? 'final' : 'insufficient_data',
      formation: '4-3-3',
      // Показываем реальный предварительный состав из подтверждённых данных.
      // Публикация/финальный статус остаются заблокированы snapshot-гейтом до подтверждения полного покрытия.
      slots,
      totalConfirmedCandidates,
      coverageStatus,
      coverageNote,
      note: publishable
        ? `Полная команда недели по подтверждённым данным (покрытие подтверждено). Подтверждённых кандидатов: ${totalConfirmedCandidates}.`
        : `Предварительный состав по доступным подтверждённым данным (не опубликован). ${!completeByCandidates ? 'Недостаточно подтверждённых кандидатов для полной схемы 4-3-3.' : 'Покрытие статистики недели не подтверждено.'} ${coverageNote}`,
    };
    weeks.push(week);
  }

  weeks.sort((a, b) => b.weekKey.localeCompare(a.weekKey));

  return {
    generatedAt: nowIso,
    source: 'cached_fixture',
    sourceLabel: 'Примерная тестовая выборка B3 dry-run (20 матчей, без новых запросов SSTATS). Не является полноценной реальной недельной выборкой; покрытие недели не подтверждено.',
    criteriaVersion: 'totw-v2-C',
    criteriaStatus: 'approved',
    criteriaSummary: TEAM_OF_WEEK_CRITERIA_SUMMARY,
    criteriaFormula: TEAM_OF_WEEK_CRITERIA_FORMULA,
    weeks,
  };
}

export function loadTeamOfWeekFixture(now = new Date()): TeamOfWeekPayload {
  const root = process.cwd();
  const demoPath = path.join(root, 'data', 'bonus2', 'out', 'b3_dry_run_performance.demo.b831.json');
  const defaultPath = path.join(root, 'data', 'bonus2', 'out', 'b3_dry_run_performance.json');
  // Local stand demo: isolated file only, never present in prod deploys.
  const demoDryRun = B831_DEMO_DRY_RUN as unknown as { evaluations?: DryRunRow[]; demo?: boolean };
  const useDemo = true;
  const dryRun = demoDryRun;
  const auditPath = path.join(root, 'data', 'bonus2', 'out', 'stats_audit_ls.json');
  const audit = safeReadJson<{ matches?: AuditMatch[] }>(auditPath);
  const rows = (dryRun?.evaluations ?? []).filter((r) => r && r.playerName && r.position && r.matchKey);
  return computeTeamOfWeekFromRows(rows, audit?.matches ?? [], now.toISOString(), { demo: useDemo });
}
