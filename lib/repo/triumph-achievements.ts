import type { Sql, TransactionSql } from 'postgres';
import { serverEnv } from '@/lib/env';
import {
  THRESHOLDS,
  THRESHOLDS_BY_DIRECTION,
  gameDateIso,
  isAtOrAfterBoundary,
  pickDailyWinner,
  type DailyCandidate,
  type ThresholdDef,
  type TriumphAchievementDirection,
  type TriumphAchievementLevel,
  type TriumphAchievementThresholdKey,
} from '@/lib/game/triumph-achievements';
import { advanceEarnedTriumphQueueForProfile } from '@/lib/repo/triumph-chests';
import { getSpecificTeamFullnessStatus } from '@/lib/repo/full-team';
import { gameDateOf } from '@/lib/time';

type Db = Sql | TransactionSql;

type LaunchRow = { key: string; started_at: Date | string };

type ProgressRow = {
  profile_id: string;
  season_id: string | null;
  direction: TriumphAchievementDirection;
  counter_key: string;
  progress: number | string;
  meta: unknown;
};

type DayAwardRow = {
  profile_id: string;
  season_id: string | null;
  direction: TriumphAchievementDirection;
  game_date: string | Date;
  threshold_key: string;
  level_earned: number;
  source_event_key: string;
  earned_at: Date | string;
  chest_id: string | null;
};

const SEASON_ZERO = '00000000-0000-0000-0000-000000000000';

function asDate(v: Date | string): Date { return v instanceof Date ? v : new Date(v); }
function asIsoDate(v: Date | string): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  return new Date(v).toISOString().slice(0, 10);
}
function seasonKey(seasonId: string | null | undefined): string { return seasonId ?? SEASON_ZERO; }
function toObj(v: unknown): Record<string, unknown> { return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}; }
function toNum(v: unknown, fallback = 0): number { const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN; return Number.isFinite(n) ? n : fallback; }

export type AchievementIngestResult = {
  enabled: boolean;
  boundaryStartedAt: string | null;
  insertedEvents: number;
  awardedRights: number;
  advancedChests: number;
  skippedReason?: string;
};

const EMPTY: AchievementIngestResult = { enabled: false, boundaryStartedAt: null, insertedEvents: 0, awardedRights: 0, advancedChests: 0 };

async function getLaunch(tx: Db): Promise<Date | null> {
  const rows = await tx<LaunchRow[]>`select key, started_at from public.triumph_achievement_launch order by started_at asc, key asc limit 1`;
  return rows[0]?.started_at ? asDate(rows[0].started_at) : null;
}

export async function getTriumphAchievementLaunchBoundary(sql: Db): Promise<Date | null> {
  return getLaunch(sql);
}

/** Test-only/internal helper. Never call from production paths. */
export async function setTriumphAchievementLaunchBoundaryForTests(sql: Db, args: { key: string; startedAt: Date; note?: string | null }): Promise<Date> {
  const rows = await sql<LaunchRow[]>`
    insert into public.triumph_achievement_launch (key, started_at, note)
    values (${args.key}, ${args.startedAt.toISOString()}, ${args.note ?? null})
    on conflict (key) do update set note = coalesce(public.triumph_achievement_launch.note, excluded.note)
    returning key, started_at`;
  return asDate(rows[0]!.started_at);
}

async function gate(tx: Db, now: Date): Promise<{ ok: true; boundary: Date } | { ok: false; res: AchievementIngestResult }> {
  if (!serverEnv().winterTriumphChestsEnabled) return { ok: false, res: { ...EMPTY, skippedReason: 'feature_disabled' } };
  const boundary = await getLaunch(tx);
  if (!boundary) return { ok: false, res: { ...EMPTY, skippedReason: 'launch_boundary_missing' } };
  void now;
  return { ok: true, boundary };
}

async function ensureProgressRow(tx: TransactionSql, args: { profileId: string; seasonId: string | null; direction: TriumphAchievementDirection; counterKey: string }) {
  await tx`
    insert into public.triumph_achievement_progress (profile_id, season_id, direction, counter_key, progress, meta)
    values (${args.profileId}, ${args.seasonId}, ${args.direction}, ${args.counterKey}, 0, '{}'::jsonb)
    on conflict (profile_id, coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid), direction, counter_key) do nothing`;
}

async function lockProgressRow(tx: TransactionSql, args: { profileId: string; seasonId: string | null; direction: TriumphAchievementDirection; counterKey: string }): Promise<ProgressRow> {
  await ensureProgressRow(tx, args);
  const rows = await tx<ProgressRow[]>`
    select profile_id, season_id, direction, counter_key, progress, meta
      from public.triumph_achievement_progress
     where profile_id = ${args.profileId}
       and coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid) = ${seasonKey(args.seasonId)}::uuid
       and direction = ${args.direction}
       and counter_key = ${args.counterKey}
     for update`;
  if (!rows[0]) throw new Error('progress_row_missing');
  return rows[0];
}

async function saveProgress(tx: TransactionSql, args: { profileId: string; seasonId: string | null; direction: TriumphAchievementDirection; counterKey: string; progress: number; meta: Record<string, unknown>; occurredAt: Date }) {
  await tx`
    update public.triumph_achievement_progress
       set progress = ${Math.max(0, Math.floor(args.progress))}, meta = ${tx.json(args.meta as never)}::jsonb, updated_at = now(), window_end_at = ${args.occurredAt.toISOString()}
     where profile_id = ${args.profileId}
       and coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid) = ${seasonKey(args.seasonId)}::uuid
       and direction = ${args.direction}
       and counter_key = ${args.counterKey}`;
}

async function recordEvent(tx: TransactionSql, args: { profileId: string; seasonId: string | null; direction: TriumphAchievementDirection; eventKey: string; thresholdKey?: string | null; occurredAt: Date; gameDate?: string | null; value?: number; payload?: Record<string, unknown> }): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    insert into public.triumph_achievement_events (profile_id, season_id, direction, event_key, threshold_key, occurred_at, game_date, value, payload)
    values (${args.profileId}, ${args.seasonId}, ${args.direction}, ${args.eventKey}, ${args.thresholdKey ?? null}, ${args.occurredAt.toISOString()}, ${args.gameDate ?? null}, ${Math.max(0, Math.floor(args.value ?? 1))}, ${tx.json((args.payload ?? {}) as never)}::jsonb)
    on conflict (profile_id, coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid), direction, event_key) do nothing
    returning id`;
  return rows.length > 0;
}

async function hasAnyAwardForDirectionSeason(tx: TransactionSql, profileId: string, seasonId: string | null, direction: TriumphAchievementDirection): Promise<boolean> {
  const rows = await tx<{ one: number }[]>`
    select 1 as one from public.triumph_achievement_day_awards
     where profile_id = ${profileId}
       and coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid) = ${seasonKey(seasonId)}::uuid
       and direction = ${direction}
     limit 1`;
  return rows.length > 0;
}

async function getLastEarnedAtForDirection(tx: TransactionSql, profileId: string, seasonId: string | null, direction: TriumphAchievementDirection): Promise<Date | null> {
  // Only actual materialized rights (finalized, or legacy rows with chest_id) block the direction.
  // Pending same-day candidates must not block themselves.
  const rows = await tx<{ earned_at: Date | string }[]>`
    select earned_at from public.triumph_achievement_day_awards
     where profile_id = ${profileId}
       and coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid) = ${seasonKey(seasonId)}::uuid
       and direction = ${direction}
       and (finalized_at is not null or chest_id is not null)
     order by earned_at desc, created_at desc
     limit 1`;
  return rows[0] ? asDate(rows[0].earned_at) : null;
}

function isDirectionBlockedBy38Days(lastEarnedAt: Date | null, candidateEarnedAt: Date): boolean {
  if (!lastEarnedAt) return false;
  const diff = candidateEarnedAt.getTime() - lastEarnedAt.getTime();
  return diff < 38 * 24 * 60 * 60 * 1000;
}

type DayAwardRowExt = DayAwardRow & { id: string; finalized_at?: Date | string | null; winner_meta?: unknown };

async function upsertDayCandidate(tx: TransactionSql, args: {
  profileId: string; seasonId: string | null; direction: TriumphAchievementDirection; gameDate: string;
  threshold: ThresholdDef; sourceEventKey: string; earnedAt: Date; now: Date;
}): Promise<{ stored: boolean; upgraded: boolean; blocked38: boolean; alreadyFinalized: boolean }> {
  await tx`select id from public.profiles where id = ${args.profileId} for update`;
  const existingDay = await tx<DayAwardRowExt[]>`
    select * from public.triumph_achievement_day_awards
     where profile_id = ${args.profileId}
       and coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid) = ${seasonKey(args.seasonId)}::uuid
       and direction = ${args.direction}
       and game_date = ${args.gameDate}
     limit 1 for update`;
  const existing = existingDay[0];
  if (existing?.finalized_at) {
    return { stored: false, upgraded: false, blocked38: false, alreadyFinalized: true };
  }

  const lastEarnedAt = await getLastEarnedAtForDirection(tx, args.profileId, args.seasonId, args.direction);
  if (isDirectionBlockedBy38Days(lastEarnedAt, args.earnedAt)) {
    return { stored: false, upgraded: false, blocked38: true, alreadyFinalized: false };
  }

  if (!existing) {
    await tx`
      insert into public.triumph_achievement_day_awards (
        profile_id, season_id, direction, game_date, threshold_key, level_earned, source_event_key, earned_at, chest_id, winner_meta
      ) values (
        ${args.profileId}, ${args.seasonId}, ${args.direction}, ${args.gameDate}, ${args.threshold.key}, ${args.threshold.level}, ${args.sourceEventKey}, ${args.earnedAt.toISOString()}, null,
        ${JSON.stringify({ counterKey: args.threshold.counterKey ?? null })}::jsonb
      )
      on conflict do nothing`;
    return { stored: true, upgraded: false, blocked38: false, alreadyFinalized: false };
  }

  // Same-day upgrade: keep highest priority (lower priority number). No chest created yet, no counter reset yet.
  const existingDef = THRESHOLDS.find((t) => t.key === existing.threshold_key) ?? null;
  const existingPriority = existingDef?.priority ?? 999;
  if (args.threshold.priority < existingPriority) {
    await tx`
      update public.triumph_achievement_day_awards
         set threshold_key = ${args.threshold.key},
             level_earned = ${args.threshold.level},
             source_event_key = ${args.sourceEventKey},
             earned_at = ${args.earnedAt.toISOString()},
             winner_meta = ${JSON.stringify({ counterKey: args.threshold.counterKey ?? null })}::jsonb
       where id = ${existing.id} and finalized_at is null`;
    return { stored: true, upgraded: true, blocked38: false, alreadyFinalized: false };
  }

  return { stored: false, upgraded: false, blocked38: false, alreadyFinalized: false };
}

async function finalizeDayAward(tx: TransactionSql, args: {
  profileId: string; seasonId: string | null; direction: TriumphAchievementDirection; gameDate: string; now: Date;
}): Promise<{ finalized: boolean; chestId: string | null; thresholdKey: string | null }> {
  await tx`select id from public.profiles where id = ${args.profileId} for update`;
  const rows = await tx<DayAwardRowExt[]>`
    select * from public.triumph_achievement_day_awards
     where profile_id = ${args.profileId}
       and coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid) = ${seasonKey(args.seasonId)}::uuid
       and direction = ${args.direction}
       and game_date = ${args.gameDate}
     limit 1 for update`;
  const row = rows[0];
  if (!row) return { finalized: false, chestId: null, thresholdKey: null };
  if (row.finalized_at) return { finalized: false, chestId: row.chest_id ?? null, thresholdKey: row.threshold_key };

  const threshold = THRESHOLDS.find((t) => t.key === row.threshold_key) ?? null;
  if (!threshold) {
    await tx`update public.triumph_achievement_day_awards set finalized_at = ${args.now.toISOString()} where id = ${row.id}`;
    return { finalized: false, chestId: null, thresholdKey: row.threshold_key };
  }

  // 38-day guard at finalization time too (safety)
  const lastEarnedAt = await getLastEarnedAtForDirection(tx, args.profileId, args.seasonId, args.direction);
  const earnedAt = asDate(row.earned_at);
  if (isDirectionBlockedBy38Days(lastEarnedAt, earnedAt)) {
    // keep pending? no - mark finalized without chest to avoid deadlock; doc as blocked
    await tx`update public.triumph_achievement_day_awards set finalized_at = ${args.now.toISOString()}, winner_meta = coalesce(winner_meta,'{}'::jsonb) || ${JSON.stringify({ blocked38AtFinalize: true })}::jsonb where id = ${row.id}`;
    return { finalized: false, chestId: null, thresholdKey: threshold.key };
  }

  const sourceEventId = `${args.direction}:${threshold.key}:${args.gameDate}:${seasonKey(args.seasonId)}`;
  const chestRows = await tx<{ id: string }[]>`
    insert into public.triumph_chests (
      profile_id, season_id, source_kind, source_event_id, direction, level_earned,
      status, rules_version, earned_at, updated_at
    ) values (
      ${args.profileId}, ${args.seasonId}, 'achievement_threshold', ${sourceEventId}, ${args.direction}, ${row.level_earned},
      'earned', 'triumph-chests-v1', ${earnedAt.toISOString()}, ${args.now.toISOString()}
    )
    on conflict (profile_id, source_kind, coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid), source_event_id)
    do update set source_event_id = excluded.source_event_id
    returning id`;
  const chestId = chestRows[0]?.id ?? null;

  // Reset/mark only the used scale/marker (A 04.3.1 / 04.3). No reset for unrelated counters.
  if (threshold.key === 'activity_streak_block_14') {
    const pRow = await lockProgressRow(tx, { profileId: args.profileId, seasonId: args.seasonId, direction: args.direction, counterKey: 'streak_block_14' });
    const meta = toObj(pRow.meta);
    const awardedBlocks = toNum(meta.awardedBlocks) + 1;
    const lastAwardedStreakLen = toNum(meta.lastAwardedStreakLen) + 14;
    await saveProgress(tx, {
      profileId: args.profileId, seasonId: args.seasonId, direction: args.direction,
      counterKey: 'streak_block_14', progress: 0,
      meta: { ...meta, awardedBlocks, lastAwardedStreakLen, resetAfterAwardAt: earnedAt.toISOString(), resetAfterGameDate: args.gameDate, thresholdKey: threshold.key },
      occurredAt: earnedAt,
    });
  } else if (threshold.key === 'activity_full_squad_bonus_or_streak_30') {
    await saveProgress(tx, {
      profileId: args.profileId, seasonId: args.seasonId, direction: args.direction,
      counterKey: 'full_squad_or_streak30_awarded', progress: 1,
      meta: { awardedAt: earnedAt.toISOString(), by: 'streak_or_squad', gameDate: args.gameDate, thresholdKey: threshold.key },
      occurredAt: earnedAt,
    });
  } else if (threshold.kind === 'accumulative' && threshold.counterKey) {
    await saveProgress(tx, {
      profileId: args.profileId, seasonId: args.seasonId, direction: args.direction,
      counterKey: threshold.counterKey, progress: 0,
      meta: { resetAfterAwardAt: earnedAt.toISOString(), resetAfterGameDate: args.gameDate, thresholdKey: threshold.key },
      occurredAt: earnedAt,
    });
  }

  await tx`
    update public.triumph_achievement_day_awards
       set chest_id = ${chestId}, finalized_at = ${args.now.toISOString()}
     where id = ${row.id} and finalized_at is null`;

  return { finalized: true, chestId, thresholdKey: threshold.key };
}

const MATCHDAY_DRIVEN_DIRECTIONS: readonly TriumphAchievementDirection[] = ['predictions', 'accuracy', 'lineup_activity'] as const;

async function hasPendingTriumphMatchdayIngestForDay(tx: TransactionSql, args: { seasonId: string | null; gameDate: string; excludeMatchdayId?: string | null }): Promise<boolean> {
  // Stage 04.3.3 guard: do not finalize matchday-driven day awards while source matchday ingest is not confirmed.
  // Collection is independent and must not be blocked by prediction/accuracy ingest failures.
  if (!args.seasonId) return false;
  const reg = await tx<{ oid: string | null }[]>`select to_regclass('public.triumph_matchday_ingest_jobs')::text as oid`;
  if (!reg[0]?.oid) return false;
  const exclude = args.excludeMatchdayId ?? null;
  const rows = await tx<{ pending: boolean }[]>`
    select exists(
      select 1
        from public.matchdays md
        join public.triumph_matchday_ingest_jobs j on j.matchday_id = md.id
       where md.season_id = ${args.seasonId}::uuid
         and md.game_date = ${args.gameDate}::date
         and md.resolved_at is not null
         and j.status in ('pending', 'failed')
         and (${exclude}::uuid is null or md.id <> ${exclude}::uuid)
    ) as pending`;
  return Boolean(rows[0]?.pending);
}

export async function finalizePendingTriumphAchievementDayAwards(tx: TransactionSql, args: {
  profileId: string; seasonId?: string | null; direction?: TriumphAchievementDirection; beforeGameDate?: string; now?: Date;
}): Promise<{ finalized: number; chestIds: string[]; blockedByPendingIngest: number }> {
  const now = args.now ?? new Date();
  const rows = await tx<Array<{ season_id: string | null; direction: TriumphAchievementDirection; game_date: string | Date }>>`
    select season_id, direction, game_date
      from public.triumph_achievement_day_awards
     where profile_id = ${args.profileId}
       and finalized_at is null
       and (${args.seasonId ?? null}::uuid is null or season_id = ${args.seasonId ?? null}::uuid)
       and (${args.direction ?? null}::text is null or direction = ${args.direction ?? null}::text)
       and (${args.beforeGameDate ?? null}::date is null or game_date < ${args.beforeGameDate ?? null}::date)
     order by game_date asc, direction asc
     for update`;
  let finalized = 0;
  let blockedByPendingIngest = 0;
  const chestIds: string[] = [];
  const currentProjectGameDate = gameDateOf(now);
  for (const r of rows) {
    const gameDate = asIsoDate(r.game_date);
    // Stage 04.3.3: never close an active/pending project game day before 09:00 MSK boundary.
    if (!(gameDate < currentProjectGameDate)) continue;
    if ((MATCHDAY_DRIVEN_DIRECTIONS as readonly string[]).includes(r.direction)) {
      const blocked = await hasPendingTriumphMatchdayIngestForDay(tx, { seasonId: r.season_id ?? null, gameDate });
      if (blocked) { blockedByPendingIngest += 1; continue; }
    }
    const res = await finalizeDayAward(tx, { profileId: args.profileId, seasonId: r.season_id ?? null, direction: r.direction, gameDate, now });
    if (res.finalized) {
      finalized += 1;
      if (res.chestId) chestIds.push(res.chestId);
      await advanceEarnedTriumphQueueForProfile(tx, { profileId: args.profileId, now, requestKey: `ach-finalize:${r.direction}:${gameDate}` });
    }
  }
  return { finalized, chestIds, blockedByPendingIngest };
}

async function maybeAwardCandidates(tx: TransactionSql, args: {
  profileId: string; seasonId: string | null; direction: TriumphAchievementDirection; gameDate: string;
  candidates: DailyCandidate[]; now: Date;
}): Promise<{ stored: number; upgraded: boolean; blocked38: boolean; alreadyFinalized: boolean; winner: DailyCandidate | null }> {
  if (args.candidates.length === 0) return { stored: 0, upgraded: false, blocked38: false, alreadyFinalized: false, winner: null };
  const winner = pickDailyWinner(args.candidates);
  if (!winner) return { stored: 0, upgraded: false, blocked38: false, alreadyFinalized: false, winner: null };
  const th = THRESHOLDS.find((t) => t.key === winner.thresholdKey);
  if (!th) return { stored: 0, upgraded: false, blocked38: false, alreadyFinalized: false, winner: null };
  const res = await upsertDayCandidate(tx, {
    profileId: args.profileId, seasonId: args.seasonId, direction: args.direction, gameDate: args.gameDate,
    threshold: th, sourceEventKey: winner.sourceEventKey, earnedAt: winner.earnedAt, now: args.now,
  });
  return { stored: res.stored ? 1 : 0, upgraded: res.upgraded, blocked38: res.blocked38, alreadyFinalized: res.alreadyFinalized, winner };
}

function canCountOccurredAt(occurredAt: Date, boundary: Date): boolean {
  return isAtOrAfterBoundary(occurredAt, boundary);
}

type MatchdayRow = {
  id: string;
  season_id: string;
  game_date: string | Date;
  resolved_at: Date | string | null;
  status: string;
};

export async function ingestMatchdayPredictionsAndAccuracy(tx: TransactionSql, args: {
  matchdayId: string;
  now?: Date;
}): Promise<AchievementIngestResult> {
  const now = args.now ?? new Date();
  const gated = await gate(tx, now);
  if (!gated.ok) return gated.res;
  const boundary = gated.boundary;

  const [md] = await tx<MatchdayRow[]>`
    select id, season_id, game_date, resolved_at, status
      from public.matchdays
     where id = ${args.matchdayId}
     limit 1`;
  if (!md) return { ...EMPTY, enabled: true, boundaryStartedAt: boundary.toISOString(), skippedReason: 'matchday_not_found' };
  if (!md.resolved_at) return { ...EMPTY, enabled: true, boundaryStartedAt: boundary.toISOString(), skippedReason: 'matchday_not_resolved' };

  const occurredAt = asDate(md.resolved_at);
  const gameDate = asIsoDate(md.game_date);
  // original confirmed result must not be pre-boundary history
  if (!canCountOccurredAt(occurredAt, boundary)) {
    return { ...EMPTY, enabled: true, boundaryStartedAt: boundary.toISOString(), skippedReason: 'before_boundary' };
  }
  // also guard by game_date: old matchday confirmed late must not count as new progress
  const gameDateAtUtc = new Date(`${gameDate}T00:00:00.000Z`);
  if (gameDateAtUtc.getTime() < new Date(boundary.toISOString().slice(0, 10) + 'T00:00:00.000Z').getTime()) {
    return { ...EMPTY, enabled: true, boundaryStartedAt: boundary.toISOString(), skippedReason: 'game_date_before_boundary' };
  }

  const seasonId = md.season_id;
  const res: AchievementIngestResult = { enabled: true, boundaryStartedAt: boundary.toISOString(), insertedEvents: 0, awardedRights: 0, advancedChests: 0 };

  // Per-player facts for this matchday (resolved ordinary questions only)
  const rows = await tx<Array<{
    profile_id: string;
    correct_ordinary: number | string;
    answered_ordinary: number | string;
    exact_correct: number | string;
    ordinary_total: number | string;
  }>>`
    with mdq as (
      select q.id, q.is_bonus
        from public.questions q
       where q.matchday_id = ${args.matchdayId}
         and q.status = 'resolved'
    ),
    totals as (
      select count(*) filter (where not is_bonus)::int as ordinary_total
        from mdq
    ),
    per_player as (
      select a.profile_id,
             count(*) filter (where not q.is_bonus and a.is_correct is true)::int as correct_ordinary,
             count(*) filter (where not q.is_bonus and a.question_id is not null)::int as answered_ordinary,
             count(*) filter (where q.is_bonus and a.is_correct is true)::int as exact_correct
        from public.answers a
        join mdq q on q.id = a.question_id
       group by a.profile_id
    )
    select p.profile_id,
           p.correct_ordinary,
           p.answered_ordinary,
           p.exact_correct,
           t.ordinary_total
      from per_player p
      cross join totals t`;

  for (const row of rows) {
    const profileId = row.profile_id;
    const correctOrdinary = toNum(row.correct_ordinary);
    const answeredOrdinary = toNum(row.answered_ordinary);
    const exactCorrect = toNum(row.exact_correct);
    const ordinaryTotal = toNum(row.ordinary_total);

    // ---- PREDICTIONS direction ----
    {
      const direction: TriumphAchievementDirection = 'predictions';
      let newCorrect = 0;
      // event per correct ordinary answer (idempotent by question-level event key)
      if (correctOrdinary > 0) {
        const correctRows = await tx<Array<{ question_id: string }>>`
          select q.id as question_id
            from public.answers a
            join public.questions q on q.id = a.question_id
           where q.matchday_id = ${args.matchdayId}
             and q.status = 'resolved'
             and q.is_bonus = false
             and a.profile_id = ${profileId}
             and a.is_correct is true`;
        for (const cr of correctRows) {
          const inserted = await recordEvent(tx, {
            profileId, seasonId, direction,
            eventKey: `correct_answer:${cr.question_id}`,
            occurredAt, gameDate,
            payload: { matchdayId: args.matchdayId, questionId: cr.question_id },
          });
          if (inserted) { res.insertedEvents++; newCorrect++; }
        }
      }

      let activeDayInserted = false;
      if (correctOrdinary > 0) {
        activeDayInserted = await recordEvent(tx, {
          profileId, seasonId, direction,
          eventKey: `active_correct_day:${args.matchdayId}`,
          occurredAt, gameDate,
          payload: { matchdayId: args.matchdayId, correctOrdinary },
        });
        if (activeDayInserted) res.insertedEvents++;
      }

      // Update accumulative counters (only on newly inserted events)
      const candidates: DailyCandidate[] = [];

      // 50 correct ordinary answers counter (always accumulates on new events)
      if (newCorrect > 0) {
        const p = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'correct_ordinary_answers' });
        const meta = toObj(p.meta);
        const prev = toNum(p.progress);
        // cap at target once reached; do not strengthen beyond threshold
        const next = Math.min(50, prev + newCorrect);
        await saveProgress(tx, { profileId, seasonId, direction, counterKey: 'correct_ordinary_answers', progress: next, meta: { ...meta, lastMatchdayId: args.matchdayId }, occurredAt });
        // Crossing now, or activation after 38-day restriction ended: first NEW valid event for this scale when already full.
        if ((prev < 50 && next >= 50)) {
          candidates.push({ thresholdKey: 'predictions_correct_50', level: 1, priority: 10, sourceEventKey: `active_correct_day:${args.matchdayId}`, earnedAt: occurredAt });
        } else if (prev >= 50) {
          const lastEarned = await getLastEarnedAtForDirection(tx, profileId, seasonId, direction);
          if (!isDirectionBlockedBy38Days(lastEarned, occurredAt)) {
            candidates.push({ thresholdKey: 'predictions_correct_50', level: 1, priority: 10, sourceEventKey: `active_correct_day:${args.matchdayId}`, earnedAt: occurredAt });
          }
        }
      }

      // 15 active correct days alternative (only until first earned right of direction for season)
      if (activeDayInserted) {
        const hasEarned = await hasAnyAwardForDirectionSeason(tx, profileId, seasonId, direction);
        const p = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'active_correct_days' });
        const meta = toObj(p.meta);
        const prev = toNum(p.progress);
        const next = Math.min(15, prev + 1);
        await saveProgress(tx, { profileId, seasonId, direction, counterKey: 'active_correct_days', progress: next, meta: { ...meta, lastMatchdayId: args.matchdayId }, occurredAt });
        if (!hasEarned && prev < 15 && next >= 15) {
          // eligible only until first earned right of direction for season
          candidates.push({ thresholdKey: 'predictions_active_days_15', level: 1, priority: 20, sourceEventKey: `active_correct_day:${args.matchdayId}`, earnedAt: occurredAt });
        } else if (!hasEarned && prev >= 15) {
          // A (04.3.1): activation after restriction end; seasonal alternative must not be revived if already earned
          const lastEarned = await getLastEarnedAtForDirection(tx, profileId, seasonId, direction);
          if (!isDirectionBlockedBy38Days(lastEarned, occurredAt)) {
            candidates.push({ thresholdKey: 'predictions_active_days_15', level: 1, priority: 20, sourceEventKey: `active_correct_day:${args.matchdayId}`, earnedAt: occurredAt });
          }
        }
      }

      // If there was no new event but counter is already at cap, do not award by guess.
      // (fork reported in docs)

      const cand = await maybeAwardCandidates(tx, { profileId, seasonId, direction, gameDate, candidates, now });
      // Finalize only previous game dates; keep current day pending so late same-day facts can upgrade candidate (04.3.1).
      const fin = await finalizePendingTriumphAchievementDayAwards(tx, { profileId, seasonId, direction, beforeGameDate: gameDate, now });
      res.awardedRights += fin.finalized;
      res.advancedChests += fin.chestIds.length;
      void cand;
    }

    // ---- ACCURACY direction ----
    {
      const direction: TriumphAchievementDirection = 'accuracy';
      const candidates: DailyCandidate[] = [];

      // record matchday fact event for idempotency/debug (not a counter by itself)
      await recordEvent(tx, {
        profileId, seasonId, direction,
        eventKey: `matchday_fact:${args.matchdayId}`,
        occurredAt, gameDate,
        payload: { matchdayId: args.matchdayId, correctOrdinary, answeredOrdinary, exactCorrect, ordinaryTotal },
      });

      // accumulative exact scores total (count each newly inserted exact-correct answer)
      let newExact = 0;
      if (exactCorrect > 0) {
        const exactRows = await tx<Array<{ question_id: string }>>`
          select q.id as question_id
            from public.answers a
            join public.questions q on q.id = a.question_id
           where q.matchday_id = ${args.matchdayId}
             and q.status = 'resolved'
             and q.is_bonus = true
             and a.profile_id = ${profileId}
             and a.is_correct is true`;
        for (const er of exactRows) {
          const inserted = await recordEvent(tx, {
            profileId, seasonId, direction,
            eventKey: `exact_answer:${er.question_id}`,
            occurredAt, gameDate,
            payload: { matchdayId: args.matchdayId, questionId: er.question_id },
          });
          if (inserted) { res.insertedEvents++; newExact++; }
        }
      }

      // Daily thresholds (evaluated on full final facts of the day)
      const perfectDay = ordinaryTotal >= 7 && answeredOrdinary === ordinaryTotal && correctOrdinary === ordinaryTotal;
      const threeExact = exactCorrect >= 3;
      const twoExact = exactCorrect >= 2;

      // one-off daily candidates: priority III > II(accum) > I
      if (perfectDay || threeExact) {
        candidates.push({ thresholdKey: 'accuracy_perfect_day_or_3_exact', level: 3, priority: 10, sourceEventKey: `matchday_fact:${args.matchdayId}`, earnedAt: occurredAt });
      }

      // accumulative 15 exact scores
      if (newExact > 0) {
        const p = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'exact_scores_total' });
        const meta = toObj(p.meta);
        const prev = toNum(p.progress);
        const next = Math.min(15, prev + newExact);
        await saveProgress(tx, { profileId, seasonId, direction, counterKey: 'exact_scores_total', progress: next, meta: { ...meta, lastMatchdayId: args.matchdayId }, occurredAt });
        // Crossing now, or activation after 38-day restriction ended (A 04.3.1): first NEW valid event for this filled scale.
        if (prev < 15 && next >= 15) {
          candidates.push({ thresholdKey: 'accuracy_exact_total_15', level: 2, priority: 20, sourceEventKey: `matchday_fact:${args.matchdayId}`, earnedAt: occurredAt });
        } else if (prev >= 15) {
          const lastEarned = await getLastEarnedAtForDirection(tx, profileId, seasonId, direction);
          if (!isDirectionBlockedBy38Days(lastEarned, occurredAt)) {
            candidates.push({ thresholdKey: 'accuracy_exact_total_15', level: 2, priority: 20, sourceEventKey: `matchday_fact:${args.matchdayId}`, earnedAt: occurredAt });
          }
        }
      }

      if (twoExact) {
        candidates.push({ thresholdKey: 'accuracy_exact_day_2', level: 1, priority: 30, sourceEventKey: `matchday_fact:${args.matchdayId}`, earnedAt: occurredAt });
      }

      const cand = await maybeAwardCandidates(tx, { profileId, seasonId, direction, gameDate, candidates, now });
      // Finalize only previous game dates; keep current day pending so late same-day facts can upgrade candidate (04.3.1).
      const fin = await finalizePendingTriumphAchievementDayAwards(tx, { profileId, seasonId, direction, beforeGameDate: gameDate, now });
      res.awardedRights += fin.finalized;
      res.advancedChests += fin.chestIds.length;
      void cand;
    }

    // ---- LINEUP/ACTIVITY direction (activity streak semantics) ----
    // "Active matchday" uses accepted semantics: player has any answer in this matchday.
    const anyAnswer = (answeredOrdinary > 0) || (await tx<{ one: number }[]>`
      select 1 as one from public.answers a
      join public.questions q on q.id = a.question_id
      where q.matchday_id = ${args.matchdayId} and a.profile_id = ${profileId} limit 1`).length > 0;
    if (anyAnswer) {
      const direction: TriumphAchievementDirection = 'lineup_activity';
      const activeInserted = await recordEvent(tx, {
        profileId, seasonId, direction,
        eventKey: `active_matchday:${args.matchdayId}`,
        occurredAt, gameDate,
        payload: { matchdayId: args.matchdayId, gameDate },
      });
      if (activeInserted) {
        res.insertedEvents++;
        // Recompute streak state from post-boundary active-day events (idempotent, order-safe).
        const activeDays = await tx<Array<{ game_date: string | Date }>>`
          select distinct md.game_date
            from public.triumph_achievement_events e
            join public.matchdays md on md.id::text = replace(e.event_key, 'active_matchday:', '')
           where e.profile_id = ${profileId}
             and coalesce(e.season_id, '00000000-0000-0000-0000-000000000000'::uuid) = ${seasonKey(seasonId)}::uuid
             and e.direction = ${direction}
             and e.event_key like 'active_matchday:%'
           order by md.game_date asc`;
        // Fallback if join fails to parse: use event game_date
        const days: string[] = (activeDays.length > 0 ? activeDays : await tx<Array<{ game_date: string | Date }>>`
          select distinct game_date from public.triumph_achievement_events
           where profile_id = ${profileId}
             and coalesce(season_id, '00000000-0000-0000-0000-000000000000'::uuid) = ${seasonKey(seasonId)}::uuid
             and direction = ${direction}
             and event_key like 'active_matchday:%'
             and game_date is not null
           order by game_date asc`).map((r) => asIsoDate(r.game_date));

        // compute current consecutive streak ending at last day (by calendar day steps in matchday order is not available;
        // we use consecutive in ordered active matchday sequence as accepted semantics: consecutive active matchdays = no missing active matchday in season matchday order)
        // Safer: fetch season matchday order and count consecutive active membership.
        const seasonMds = await tx<Array<{ id: string; game_date: string | Date }>>`
          select id, game_date from public.matchdays where season_id = ${seasonId} order by game_date asc, id asc`;
        const activeSet = new Set(days);
        // walk matchdays in order and compute streaks; we need streak ending at current gameDate
        let currentStreak = 0;
        let streakAtCurrentDay = 0;
        for (const mdRow of seasonMds) {
          const gd = asIsoDate(mdRow.game_date);
          if (activeSet.has(gd)) {
            currentStreak += 1;
          } else {
            currentStreak = 0;
          }
          if (gd === gameDate) streakAtCurrentDay = currentStreak;
          // don't break; but keep last known
        }
        // if gameDate not found (unlikely), fallback
        if (streakAtCurrentDay === 0 && activeSet.has(gameDate)) {
          // recompute from tail
          streakAtCurrentDay = 1;
        }

        const candidates: DailyCandidate[] = [];

        // First series 30 game days (II) - one-off marker
        const seriesMarker = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'full_squad_or_streak30_awarded' });
        const seriesAwarded = toNum(seriesMarker.progress) >= 1;
        // track current streak length in separate progress row
        await saveProgress(tx, { profileId, seasonId, direction, counterKey: 'active_streak_state', progress: streakAtCurrentDay, meta: { lastGameDate: gameDate, lastMatchdayId: args.matchdayId }, occurredAt });
        if (!seriesAwarded && streakAtCurrentDay >= 30) {
          candidates.push({ thresholdKey: 'activity_full_squad_bonus_or_streak_30', level: 2, priority: 10, sourceEventKey: `active_matchday:${args.matchdayId}`, earnedAt: occurredAt });
        }

        // Non-overlapping block 14 days (I), repeatable
        const block = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'streak_block_14' });
        const blockMeta = toObj(block.meta);
        let awardedBlocks = toNum(blockMeta.awardedBlocks);
        let lastAwardedStreakLen = toNum(blockMeta.lastAwardedStreakLen);
        // if streak broke below last awarded marker, start a fresh segment
        if (streakAtCurrentDay > 0 && streakAtCurrentDay <= lastAwardedStreakLen) {
          lastAwardedStreakLen = 0;
          // awardedBlocks keeps historical count? not needed for next block; keep as info
        }
        const effectiveSegment = Math.max(0, streakAtCurrentDay - lastAwardedStreakLen);
        const prevSeg = toNum(block.progress);
        const nextSeg = Math.min(14, effectiveSegment);
        await saveProgress(tx, { profileId, seasonId, direction, counterKey: 'streak_block_14', progress: nextSeg, meta: { ...blockMeta, awardedBlocks, lastAwardedStreakLen, currentStreak: streakAtCurrentDay, lastGameDate: gameDate }, occurredAt });
        const crossedBlock = (prevSeg < 14 && nextSeg >= 14) || (effectiveSegment >= 14 && (effectiveSegment % 14 === 0) && prevSeg < 14);
        const activatedBlock = prevSeg >= 14 && nextSeg >= 14 && activeInserted; // A 04.3.1: filled scale activated by new valid event
        if (crossedBlock || activatedBlock) {
          if (activatedBlock && !crossedBlock) {
            const lastEarned = await getLastEarnedAtForDirection(tx, profileId, seasonId, direction);
            if (!isDirectionBlockedBy38Days(lastEarned, occurredAt)) {
              candidates.push({ thresholdKey: 'activity_streak_block_14', level: 1, priority: 20, sourceEventKey: `active_matchday:${args.matchdayId}`, earnedAt: occurredAt });
            }
          } else {
            candidates.push({ thresholdKey: 'activity_streak_block_14', level: 1, priority: 20, sourceEventKey: `active_matchday:${args.matchdayId}`, earnedAt: occurredAt });
          }
        }

        const cand = await maybeAwardCandidates(tx, { profileId, seasonId, direction, gameDate, candidates, now });
        const fin = await finalizePendingTriumphAchievementDayAwards(tx, { profileId, seasonId, direction, beforeGameDate: gameDate, now });
        res.awardedRights += fin.finalized;
        res.advancedChests += fin.chestIds.length;
        void cand;
      }
    }
  }

  // Auto-finalize current game date when no unresolved matchdays remain for that date (closure point).
  // If other same-day matchdays are still unresolved, keep candidates pending for possible upgrade (04.3.1).
  // Stage 04.3.3: also require project calendar boundary (09:00 MSK) so active day is never closed early.
  // Only finalize matchday-driven directions here; collection may still receive same-day upgrades.
  const unresolvedSameDay = await tx<{ one: number }[]>`
    select 1 as one from public.matchdays
     where season_id = ${seasonId}
       and game_date = ${gameDate}::date
       and (resolved_at is null or status <> 'closed')
     limit 1`;
  const dayIsPastByCalendar = gameDate < gameDateOf(now);
  if (unresolvedSameDay.length === 0 && dayIsPastByCalendar) {
    // Stage 04.3.3: also require no pending/failed ingest jobs for resolved matchdays of this same day.
    // Exclude current matchday: it is being ingested right now (its job is pending until this tx marks done).
    const blockedByIngest = await hasPendingTriumphMatchdayIngestForDay(tx, { seasonId, gameDate, excludeMatchdayId: args.matchdayId });
    if (!blockedByIngest) {
      const pending = await tx<Array<{ profile_id: string; direction: TriumphAchievementDirection }>>`
        select distinct profile_id, direction from public.triumph_achievement_day_awards
         where season_id = ${seasonId} and game_date = ${gameDate}::date and finalized_at is null
           and direction in ('predictions','accuracy','lineup_activity')`;
      for (const pRow of pending) {
        const fin = await finalizeDayAward(tx, { profileId: pRow.profile_id, seasonId, direction: pRow.direction, gameDate, now });
        if (fin.finalized) {
          res.awardedRights += 1;
          const adv = await advanceEarnedTriumphQueueForProfile(tx, { profileId: pRow.profile_id, now, requestKey: `ach-finalize:${pRow.direction}:${gameDate}` });
          res.advancedChests += adv.madeAvailable.length;
        }
      }
    }
  }

  return res;
}

export type CollectionReceiptInput = {
  profileId: string;
  seasonId: string;
  occurredAt: Date;
  sourceEventKey: string; // unique per actual receipt (e.g. pack_opening:<id>:card:<cardId> or scout_draft:<chestId>:card:<cardId>)
  cardId: string; // card template id (NOT card_instance id)
  rarity: 'common' | 'rare' | 'epic' | 'legend';
  setId?: string | null;
  nationalTeamId?: string | null;
  clubId?: string | null;
  clubName?: string | null;
  teamName?: string | null;
  playerName?: string | null;
  now?: Date;
};

export async function markTriumphMatchdayIngestJobDone(sql: Db, args: { matchdayId: string; now?: Date; error?: string | null }): Promise<void> {
  // Stage 04.3.3: best-effort status mark; job row is created atomically by rpc_resolve_matchday.
  const now = args.now ?? new Date();
  try {
    const reg = await sql<{ oid: string | null }[]>`select to_regclass('public.triumph_matchday_ingest_jobs')::text as oid`;
    if (!reg[0]?.oid) return;
    if (args.error) {
      await sql`
        update public.triumph_matchday_ingest_jobs
           set status = case when status = 'done' then 'done' else 'failed' end,
               attempts = attempts + 1,
               last_error = ${args.error.slice(0, 500)},
               last_attempt_at = ${now.toISOString()}::timestamptz,
               updated_at = now()
         where matchday_id = ${args.matchdayId}::uuid`;
    } else {
      await sql`
        update public.triumph_matchday_ingest_jobs
           set status = 'done', attempts = attempts + 1, last_error = null,
               last_attempt_at = ${now.toISOString()}::timestamptz,
               processed_at = ${now.toISOString()}::timestamptz,
               updated_at = now()
         where matchday_id = ${args.matchdayId}::uuid`;
    }
  } catch {
    // best-effort; recovery will retry
  }
}

export type TriumphMatchdayIngestRecoveryResult = {
  enabled: boolean;
  scanned: number;
  processed: number;
  recovered: number;
  skipped: number;
  failed: number;
  errors: string[];
};

type PendingIngestJobRow = {
  matchday_id: string;
  season_id: string;
  game_date: string | Date;
  resolved_at: Date | string | null;
  status: string;
  attempts: number | string;
};

export async function recoverPendingTriumphMatchdayIngests(sql: Sql, args?: { limit?: number; now?: Date }): Promise<TriumphMatchdayIngestRecoveryResult> {
  // Stage 04.3.3: bounded recovery for matchday achievements ingest after committed rpc_resolve_matchday.
  // Scans matchdays/jobs (small) only; never scans player history. Idempotent.
  const limit = Math.max(1, Math.min(args?.limit ?? 50, 200));
  const now = args?.now ?? new Date();
  const gated = await gate(sql, now);
  if (!gated.ok) return { enabled: false, scanned: 0, processed: 0, recovered: 0, skipped: 0, failed: 0, errors: [] };
  const boundary = gated.boundary;

  const reg = await sql<{ oid: string | null }[]>`select to_regclass('public.triumph_matchday_ingest_jobs')::text as oid`;
  if (!reg[0]?.oid) return { enabled: true, scanned: 0, processed: 0, recovered: 0, skipped: 0, failed: 0, errors: [] };

  // Reconcile: ensure pending job rows exist for resolved matchdays missing a job row (bounded).
  // Only matchdays resolved at/after boundary are actionable; older ones are marked done (no retro accrual).
  await sql`
    insert into public.triumph_matchday_ingest_jobs (
      matchday_id, season_id, game_date, resolved_at, status, attempts, last_error, processed_at, last_attempt_at, created_at, updated_at
    )
    select md.id, md.season_id, md.game_date, md.resolved_at,
           case when md.resolved_at < ${boundary.toISOString()}::timestamptz then 'done' else 'pending' end,
           0,
           case when md.resolved_at < ${boundary.toISOString()}::timestamptz then 'skipped_before_boundary' else null end,
           case when md.resolved_at < ${boundary.toISOString()}::timestamptz then now() else null end,
           case when md.resolved_at < ${boundary.toISOString()}::timestamptz then now() else null end,
           now(), now()
      from public.matchdays md
      left join public.triumph_matchday_ingest_jobs j on j.matchday_id = md.id
     where md.resolved_at is not null
       and md.status = 'closed'
       and j.matchday_id is null
     order by md.game_date asc, md.resolved_at asc, md.id asc
     limit ${limit}
    on conflict (matchday_id) do nothing`;

  const jobs = await sql<PendingIngestJobRow[]>`
    select md.id as matchday_id, md.season_id, md.game_date, md.resolved_at, coalesce(j.status, 'pending') as status, coalesce(j.attempts, 0) as attempts
      from public.matchdays md
      left join public.triumph_matchday_ingest_jobs j on j.matchday_id = md.id
     where md.resolved_at is not null
       and md.status = 'closed'
       and coalesce(j.status, 'pending') in ('pending', 'failed')
     order by md.game_date asc, md.resolved_at asc, md.id asc
     limit ${limit}`;

  const errors: string[] = [];
  let processed = 0;
  let recovered = 0;
  let skipped = 0;
  let failed = 0;

  for (const job of jobs) {
    processed += 1;
    try {
      const r = await sql.begin(async (tx) => {
        // lock job row (or create it) so concurrent recoveries don't double-process
        await tx`
          insert into public.triumph_matchday_ingest_jobs (matchday_id, season_id, game_date, resolved_at, status, attempts, created_at, updated_at)
          values (${job.matchday_id}::uuid, ${job.season_id}::uuid, ${asIsoDate(job.game_date)}::date, ${job.resolved_at as any}, 'pending', 0, now(), now())
          on conflict (matchday_id) do nothing`;
        const [locked] = await tx<Array<{ status: string; resolved_at: Date | string | null }>>`
          select status, resolved_at from public.triumph_matchday_ingest_jobs where matchday_id = ${job.matchday_id}::uuid for update`;
        if (!locked || locked.status === 'done') {
          return { skipped: true as const };
        }
        const resolvedAt = locked.resolved_at ? asDate(locked.resolved_at) : (job.resolved_at ? asDate(job.resolved_at) : null);
        if (resolvedAt && resolvedAt.getTime() < boundary.getTime()) {
          await tx`
            update public.triumph_matchday_ingest_jobs
               set status = 'done', attempts = attempts + 1, last_error = 'skipped_before_boundary',
                   last_attempt_at = ${now.toISOString()}::timestamptz, processed_at = ${now.toISOString()}::timestamptz, updated_at = now()
             where matchday_id = ${job.matchday_id}::uuid`;
          return { skipped: true as const };
        }
        const ingestRes = await ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: job.matchday_id, now });
        // Mark done only after ingest transactionally saved its progress.
        await tx`
          update public.triumph_matchday_ingest_jobs
             set status = 'done',
                 attempts = attempts + 1,
                 last_error = null,
                 last_attempt_at = ${now.toISOString()}::timestamptz,
                 processed_at = ${now.toISOString()}::timestamptz,
                 updated_at = now()
           where matchday_id = ${job.matchday_id}::uuid`;
        return { skipped: false as const, ingestRes };
      });
      if (r.skipped) skipped += 1;
      else recovered += 1;
    } catch (e) {
      failed += 1;
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(`${job.matchday_id}:${msg}`.slice(0, 300));
      try {
        await sql`
          insert into public.triumph_matchday_ingest_jobs (matchday_id, season_id, game_date, resolved_at, status, attempts, last_error, last_attempt_at, created_at, updated_at)
          values (${job.matchday_id}::uuid, ${job.season_id}::uuid, ${asIsoDate(job.game_date)}::date, ${job.resolved_at as any}, 'failed', 1, ${msg.slice(0, 500)}, ${now.toISOString()}::timestamptz, now(), now())
          on conflict (matchday_id) do update
            set status = case when triumph_matchday_ingest_jobs.status = 'done' then 'done' else 'failed' end,
                attempts = triumph_matchday_ingest_jobs.attempts + 1,
                last_error = case when triumph_matchday_ingest_jobs.status = 'done' then triumph_matchday_ingest_jobs.last_error else ${msg.slice(0, 500)} end,
                last_attempt_at = ${now.toISOString()}::timestamptz,
                updated_at = now()`;
      } catch {
        // best-effort diagnostics update
      }
    }
  }

  return { enabled: true, scanned: jobs.length, processed, recovered, skipped, failed, errors: errors.slice(0, 20) };
}

export async function ingestCollectionCardReceipt(tx: TransactionSql, input: CollectionReceiptInput): Promise<AchievementIngestResult> {
  const now = input.now ?? new Date();
  const gated = await gate(tx, now);
  if (!gated.ok) return gated.res;
  const boundary = gated.boundary;
  if (!canCountOccurredAt(input.occurredAt, boundary)) {
    return { ...EMPTY, enabled: true, boundaryStartedAt: boundary.toISOString(), skippedReason: 'before_boundary' };
  }
  const occurredAt = input.occurredAt;
  const seasonId = input.seasonId;
  const profileId = input.profileId;
  const direction: TriumphAchievementDirection = 'collection';
  const gameDate = gameDateIso(occurredAt);
  const res: AchievementIngestResult = { enabled: true, boundaryStartedAt: boundary.toISOString(), insertedEvents: 0, awardedRights: 0, advancedChests: 0 };

  // idempotent per unique footballer identity (card template) for this direction
  const inserted = await recordEvent(tx, {
    profileId, seasonId, direction,
    eventKey: `unique_card:${input.cardId}`,
    occurredAt, gameDate,
    payload: { sourceEventKey: input.sourceEventKey, cardId: input.cardId, rarity: input.rarity, setId: input.setId ?? null, nationalTeamId: input.nationalTeamId ?? null, clubName: input.clubName ?? null },
  });
  if (!inserted) return res; // duplicate / already known (no progress)
  res.insertedEvents++;

  const candidates: DailyCandidate[] = [];

  // 40 new unique footballers (I)
  {
    const p = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'unique_new' });
    const prev = toNum(p.progress);
    const next = Math.min(40, prev + 1);
    await saveProgress(tx, { profileId, seasonId, direction, counterKey: 'unique_new', progress: next, meta: { ...toObj(p.meta), lastCardId: input.cardId }, occurredAt });
    if (prev < 40 && next >= 40) {
      candidates.push({ thresholdKey: 'collection_unique_40', level: 1, priority: 40, sourceEventKey: input.sourceEventKey, earnedAt: occurredAt });
    } else if (prev >= 40) {
      const lastEarned = await getLastEarnedAtForDirection(tx, profileId, seasonId, direction);
      if (!isDirectionBlockedBy38Days(lastEarned, occurredAt)) {
        candidates.push({ thresholdKey: 'collection_unique_40', level: 1, priority: 40, sourceEventKey: input.sourceEventKey, earnedAt: occurredAt });
      }
    }
  }

  // 7 new legendary footballers (III)
  if (input.rarity === 'legend') {
    const p = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'legendary_new' });
    const prev = toNum(p.progress);
    const next = Math.min(7, prev + 1);
    await saveProgress(tx, { profileId, seasonId, direction, counterKey: 'legendary_new', progress: next, meta: { ...toObj(p.meta), lastCardId: input.cardId }, occurredAt });
    if (prev < 7 && next >= 7) {
      candidates.push({ thresholdKey: 'collection_legendary_7', level: 3, priority: 10, sourceEventKey: input.sourceEventKey, earnedAt: occurredAt });
    } else if (prev >= 7) {
      const lastEarned = await getLastEarnedAtForDirection(tx, profileId, seasonId, direction);
      if (!isDirectionBlockedBy38Days(lastEarned, occurredAt)) {
        candidates.push({ thresholdKey: 'collection_legendary_7', level: 3, priority: 10, sourceEventKey: input.sourceEventKey, earnedAt: occurredAt });
      }
    }
  }

  // 15 new epics (II)
  if (input.rarity === 'epic') {
    const p = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'epic_new' });
    const prev = toNum(p.progress);
    const next = Math.min(15, prev + 1);
    await saveProgress(tx, { profileId, seasonId, direction, counterKey: 'epic_new', progress: next, meta: { ...toObj(p.meta), lastCardId: input.cardId }, occurredAt });
    if (prev < 15 && next >= 15) {
      candidates.push({ thresholdKey: 'collection_epic_15', level: 2, priority: 30, sourceEventKey: input.sourceEventKey, earnedAt: occurredAt });
    } else if (prev >= 15) {
      const lastEarned = await getLastEarnedAtForDirection(tx, profileId, seasonId, direction);
      if (!isDirectionBlockedBy38Days(lastEarned, occurredAt)) {
        candidates.push({ thresholdKey: 'collection_epic_15', level: 2, priority: 30, sourceEventKey: input.sourceEventKey, earnedAt: occurredAt });
      }
    }
  }

  // Full team (B 04.3.1 / 04.3.2): reuse existing "Full team" achievement criterion at the level of a specific team.
  // Criterion (same as full_teams_completed): stable player key (player_slug/player_id/external_player_id/name fallback),
  // roles GK/DEF/MID/FWD. Complete when (total>=11 and owned>=11 and owned_roles>=4)
  // OR (total<11 and total_roles>0 and owned>=total and owned_roles>=total_roles).
  // Identity uses stable IDs first (club_id / national_team_id). Legacy club_name-only is allowed only when unambiguous.
  // Old cards count as ownership (no season filter), but award only on first transition after start caused by this receipt.
  const clubId = (input.clubId ?? '').trim() || null;
  const nationalTeamId = (input.nationalTeamId ?? '').trim() || null;
  const legacyClubName = (!clubId && !nationalTeamId ? (input.clubName ?? '').trim() : '') || null;
  const teamKeyHint = clubId ? `club:${clubId}` : (nationalTeamId ? `national:${nationalTeamId}` : (legacyClubName ? `clubname:${legacyClubName.toLowerCase()}` : null));
  if (teamKeyHint) {
    // We compute status first to get canonical teamKey (legacy may be rejected as ambiguous).
    const st = await getSpecificTeamFullnessStatus(tx, {
      profileId,
      clubId,
      nationalTeamId,
      legacyClubName,
      excludeCardIdForBefore: input.cardId,
    });
    if (st) {
      const completedEventKey = `team_complete:${st.teamKey}`;
      // Global (not season-scoped): "do not reset history solely because of new season".
      const alreadyCompleted = await tx<{ one: number }[]>`
        select 1 as one from public.triumph_achievement_events
         where profile_id = ${profileId}
           and direction = ${direction}
           and event_key = ${completedEventKey}
         limit 1`;
      if (alreadyCompleted.length === 0) {
      if (st && st.isComplete && !st.wasCompleteBefore) {
        const completedInserted = await recordEvent(tx, {
          profileId, seasonId, direction,
          eventKey: completedEventKey,
          occurredAt, gameDate,
          payload: {
            teamKey: st.teamKey,
            clubId: clubId || null,
            nationalTeamId: nationalTeamId || null,
            clubName: input.clubName ?? null,
            cardId: input.cardId,
            totalCards: st.totalCards,
            totalRoles: st.totalRoles,
            ownedCards: st.ownedCards,
            ownedRoles: st.ownedRoles,
            beforeCards: st.ownedCardsBefore,
            beforeRoles: st.ownedRolesBefore,
          },
        });
        if (completedInserted) {
          candidates.push({ thresholdKey: 'collection_full_team_first', level: 2, priority: 20, sourceEventKey: input.sourceEventKey, earnedAt: occurredAt });
        }
      }
      }
    }
  }

  // Award max one per day/direction using priority. Keep same-day candidate pending (upgradeable) until finalization (04.3.1).
  const cand = await maybeAwardCandidates(tx, { profileId, seasonId, direction, gameDate, candidates, now });
  const fin = await finalizePendingTriumphAchievementDayAwards(tx, { profileId, seasonId, direction, beforeGameDate: gameDate, now });
  res.awardedRights += fin.finalized;
  res.advancedChests += fin.chestIds.length;
  void cand;

  return res;
}

export type LineupBonusAwardInput = {
  profileId: string;
  seasonId: string;
  matchId: string;
  slot: 'GK' | 'OF1' | 'OF2';
  awarded: boolean;
  sourceEventKey: string; // unique (e.g. lineup_slot:<slotId>)
  occurredAt: Date;
  now?: Date;
};

export async function ingestLineupBonusAward(tx: TransactionSql, input: LineupBonusAwardInput): Promise<AchievementIngestResult> {
  const now = input.now ?? new Date();
  const gated = await gate(tx, now);
  if (!gated.ok) return gated.res;
  const boundary = gated.boundary;
  if (!canCountOccurredAt(input.occurredAt, boundary)) {
    return { ...EMPTY, enabled: true, boundaryStartedAt: boundary.toISOString(), skippedReason: 'before_boundary' };
  }
  if (!input.awarded) return { ...EMPTY, enabled: true, boundaryStartedAt: boundary.toISOString(), skippedReason: 'not_awarded' };

  const seasonId = input.seasonId;
  const profileId = input.profileId;
  const direction: TriumphAchievementDirection = 'lineup_activity';
  const gameDate = gameDateIso(input.occurredAt);
  const occurredAt = input.occurredAt;
  const res: AchievementIngestResult = { enabled: true, boundaryStartedAt: boundary.toISOString(), insertedEvents: 0, awardedRights: 0, advancedChests: 0 };

  const inserted = await recordEvent(tx, {
    profileId, seasonId, direction,
    eventKey: `lineup_bonus:${input.sourceEventKey}`,
    occurredAt, gameDate,
    payload: { matchId: input.matchId, slot: input.slot, sourceEventKey: input.sourceEventKey },
  });
  if (!inserted) return res;
  res.insertedEvents++;

  const candidates: DailyCandidate[] = [];

  // 40 actually triggered bonuses
  {
    const p = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'lineup_bonuses_triggered' });
    const prev = toNum(p.progress);
    const next = Math.min(40, prev + 1);
    await saveProgress(tx, { profileId, seasonId, direction, counterKey: 'lineup_bonuses_triggered', progress: next, meta: { ...toObj(p.meta), lastMatchId: input.matchId }, occurredAt });
    if (prev < 40 && next >= 40) {
      candidates.push({ thresholdKey: 'activity_bonus_40', level: 1, priority: 30, sourceEventKey: input.sourceEventKey, earnedAt: occurredAt });
    } else if (prev >= 40) {
      const lastEarned = await getLastEarnedAtForDirection(tx, profileId, seasonId, direction);
      if (!isDirectionBlockedBy38Days(lastEarned, occurredAt)) {
        candidates.push({ thresholdKey: 'activity_bonus_40', level: 1, priority: 30, sourceEventKey: input.sourceEventKey, earnedAt: occurredAt });
      }
    }
  }

  // Bonus from whole squad (all 3 slots GK/OF1/OF2 awarded for same match) - one-off trigger (level II)
  const squadRows = await tx<Array<{ slot: string }>>`
    select distinct ls.slot
      from public.lineup_card_results lcr
      join public.lineup_slots ls on ls.id = lcr.lineup_slot_id
     where lcr.profile_id = ${profileId}
       and lcr.match_id = ${input.matchId}
       and lcr.awarded = true
       and ls.season_id = ${seasonId}`;
  const slots = new Set(squadRows.map((r) => r.slot));
  const wholeSquad = slots.has('GK') && slots.has('OF1') && slots.has('OF2');
  if (wholeSquad) {
    const wholeKey = `whole_squad_bonus:${input.matchId}`;
    const wholeInserted = await recordEvent(tx, {
      profileId, seasonId, direction,
      eventKey: wholeKey,
      occurredAt, gameDate,
      payload: { matchId: input.matchId },
    });
    if (wholeInserted) {
      const marker = await lockProgressRow(tx, { profileId, seasonId, direction, counterKey: 'full_squad_or_streak30_awarded' });
      const prev = toNum(marker.progress);
      if (prev < 1) {
        candidates.push({ thresholdKey: 'activity_full_squad_bonus_or_streak_30', level: 2, priority: 10, sourceEventKey: wholeKey, earnedAt: occurredAt });
      }
    }
  }

  const cand = await maybeAwardCandidates(tx, { profileId, seasonId, direction, gameDate, candidates, now });
  const fin = await finalizePendingTriumphAchievementDayAwards(tx, { profileId, seasonId, direction, beforeGameDate: gameDate, now });
  res.awardedRights += fin.finalized;
  res.advancedChests += fin.chestIds.length;
  void cand;

  return res;
}

