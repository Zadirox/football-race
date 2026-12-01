/**
 * ╨Х╨┤╨╕╨╜╤Б╤В╨▓╨╡╨╜╨╜╨░╤П ╤В╨╛╤З╨║╨░, ╨╛╤В╨║╤Г╨┤╨░ ╤Н╨║╤А╨░╨╜╤Л ╨▒╨╡╤А╤Г╤В ╤Б╨╛╤Б╤В╨╛╤П╨╜╨╕╨╡ ╤Б╨╡╨╖╨╛╨╜╨░.
 *
 * ╨С╨╡╨╖ `DATABASE_URL` ╨╕╤Б╤В╨╛╤З╨╜╨╕╨║ тАФ ╨┤╨╡╤В╨╡╤А╨╝╨╕╨╜╨╕╤А╨╛╨▓╨░╨╜╨╜╤Л╨╣ ╨┤╨╡╨╝╨╛-╤Б╨╜╨╕╨╝╨╛╨║: ╨╜╨░ ╨╜╤С╨╝ ╤А╨░╨▒╨╛╤В╨░╨╡╤В
 * ╨▓╨╡╤Б╤М ╨╕╨│╤А╨╛╨▓╨╛╨╣ ╤Ж╨╕╨║╨╗, ╨║╨░╤А╤В╨░, ╨┐╤А╨╡╨┤╨╕╨║╤В╤Л ╨╕ ╤А╨╡╨╣╤В╨╕╨╜╨│╨╕.
 *
 * ╨б ╨▒╨░╨╖╨╛╨╣ ╤Б╨╜╨╕╨╝╨╛╨║ ╤Б╨╛╨▒╨╕╤А╨░╨╡╤В╤Б╤П ╨╕╨╖ `seasons` / `season_players` / `matchdays` /
 * `matches` / `questions` / `dice` / `active_effects` / `activity_log`.
 * SQL ╨╕ ╤Б╨▒╨╛╤А╨║╨░ ╨╢╨╕╨▓╤Г╤В ╨╖╨┤╨╡╤Б╤М, ╨╝╨░╨┐╨┐╨╕╨╜╨│ ╤Б╤В╤А╨╛╨║ тАФ ╨▓ `lib/repo/mappers.ts` (╨╛╨╜ ╨┐╨╛╨║╤А╤Л╤В
 * ╤О╨╜╨╕╤В-╤В╨╡╤Б╤В╨░╨╝╨╕, ╨┐╨╛╤В╨╛╨╝╤Г ╤З╤В╨╛ ╨╢╨╕╨▓╨╛╨╣ ╨▒╨░╨╖╤Л ╨┤╨╛ ╨┐╨╛╨┤╨║╨╗╤О╤З╨╡╨╜╨╕╤П ╨║╨╗╤О╤З╨╡╨╣ ╨╜╨╡╤В).
 */

import { cache } from 'react';
import { revalidateTag, unstable_cache } from 'next/cache';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { closeDb, db } from '@/lib/db';
import { getViewer } from '@/lib/auth/session';
import { buildDemoSnapshot } from '@/lib/demo/snapshot';
import { hasDatabase } from '@/lib/env';
import { loadClosedMatchdays, loadLatestClosedMatchdayResultForViewer } from '@/lib/repo/matchday-results';
import {
  toActivityViews,
  toCellViews,
  toMatchdayView,
  toMatchView,
  toMeView,
  toPendingChoice,
  toPlayerViews,
  toQuestionView,
  toRatingsSeed,
  toSeasonView,
  type ActivityRow,
  type CellRow,
  type EffectRow,
  type MatchdayRow,
  type MatchRow,
  type PendingRow,
  type PlayerRow,
  type QuestionRow,
  type SeasonRow,
} from '@/lib/repo/mappers';
import { gameDateOf } from '@/lib/time';
import type { CellView, MyLastClosedDayResult, SeasonSnapshot } from '@/lib/types';

function maskSecretCells(cells: CellView[], players: { position: number }[]): CellView[] {
  const revealed = players.some((p) => p.position >= 30);
  if (revealed) return cells;
  return cells.map((cell) =>
    cell.idx >= 41 && cell.idx <= 80
      ? { ...cell, kind: 'event', mechanicCode: 'secret' }
      : cell,
  );
}

export type SeasonViewer = Awaited<ReturnType<typeof getViewer>>;

const getCachedViewer = cache(getViewer);

// ╨Ъ╨╛╤А╨╛╤В╨║╨╕╨╣ ╤Б╨╡╤А╨▓╨╡╤А╨╜╤Л╨╣ ╨║╤Н╤И: ╨▓╨║╨╗╨░╨┤╨║╨╕ ╨╖╨░╨┐╤А╨░╤И╨╕╨▓╨░╤О╤В ╤Б╨╜╨╕╨╝╨╛╨║ ╨┐╨╛╨┤╤А╤П╨┤ ╨┐╤А╨╕ ╨╜╨░╨▓╨╕╨│╨░╤Ж╨╕╨╕,
// ╨░ ╨┐╨╛╨╗╨╜╤Л╨╣ ╤Б╨▒╨╛╤А ╨╕╨╖ ╨С╨Ф + auth ╨╖╨░╨╝╨╡╤В╨╜╨╛ ╨╖╨░╨┤╨╡╤А╨╢╨╕╨▓╨░╨╡╤В ╨╛╤В╨║╤А╤Л╤В╨╕╨╡ (1-2╤Б).
// TTL ╨╛╤З╨╡╨╜╤М ╨╝╨░╨╗╨╡╨╜╤М╨║╨╕╨╣, ╤З╤В╨╛╨▒╤Л ╨╜╨╡ ╨╝╨╡╤И╨░╤В╤М ╨╛╨▒╨╜╨╛╨▓╨╗╨╡╨╜╨╕╤П╨╝ ╨┐╨╛╤Б╨╗╨╡ ╨╝╤Г╤В╨░╤Ж╨╕╨╣/revalidatePath.
const SNAPSHOT_TTL_MS = 30_000;

export function invalidateSeasonSnapshotCache(profileId?: string | null): void {
  if (profileId) {
    snapshotCache.delete(profileId);
  } else {
    snapshotCache.clear();
  }
  try { revalidateTag('season-snapshot-v1'); } catch { /* ignore outside server action */ }
}
const snapshotCache = new Map<string, { at: number; value: Promise<SeasonSnapshot> }>();
const lastGoodSnapshot = new Map<string, SeasonSnapshot>();
let lastGoodAny: SeasonSnapshot | null = null;

function snapshotTmpPath(key: string): string {
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, '_');
  return join(tmpdir(), `football-snapshot-${safe}.json`);
}

async function readSnapshotFile(key: string, maxAgeMs = 30 * 60_000): Promise<SeasonSnapshot | null> {
  try {
    const raw = await readFile(snapshotTmpPath(key), 'utf8');
    const parsed = JSON.parse(raw) as { at: number; value: SeasonSnapshot };
    if (!parsed?.value || !parsed?.at) return null;
    if (Date.now() - parsed.at > maxAgeMs) return null;
    return parsed.value;
  } catch {
    return null;
  }
}

async function writeSnapshotFile(key: string, value: SeasonSnapshot): Promise<void> {
  try {
    await writeFile(snapshotTmpPath(key), JSON.stringify({ at: Date.now(), value }), 'utf8');
  } catch {
    // ignore
  }
}

function withHardTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return Promise.race([
    promise.finally(() => {
      if (timer) clearTimeout(timer);
    }),
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error('season_snapshot_timeout')), ms);
    }),
  ]);
}

async function loadSeasonSnapshotUncachedForViewer(viewer: SeasonViewer): Promise<SeasonSnapshot> {
  if (!hasDatabase()) return buildDemoSnapshot();
  let lastErr: unknown;
  for (let i = 0; i < 4; i++) {
    try {
      return await withHardTimeout(loadFromDatabase(viewer), 8000);
    } catch (error) {
      lastErr = error;
      console.warn(`[snapshot] attempt ${i + 1} failed:`, error);
      await closeDb().catch(() => {});
      await new Promise((r) => setTimeout(r, 300 * (i + 1)));
    }
  }
  console.error('[snapshot] failed after retries:', lastErr);
  await closeDb().catch(() => {});
  if (hasDatabase()) throw lastErr;
  return buildDemoSnapshot();
}

/** Dedup within request + short TTL between requests. On failure serve stale cache if available. */
export const loadSeasonSnapshot = cache(async (): Promise<SeasonSnapshot> => {
  const viewer = await getCachedViewer();
  const key = viewer?.profileId ?? '__anon__';
  const now = Date.now();
  const hit = snapshotCache.get(key);
  if (hit && now - hit.at < SNAPSHOT_TTL_MS) return hit.value;

  let stale = hit?.value ?? (lastGoodSnapshot.has(key) ? Promise.resolve(lastGoodSnapshot.get(key)!) : null);
  if (!stale) {
    const fileSnap = await readSnapshotFile(key);
    if (fileSnap) stale = Promise.resolve(fileSnap);
  }
  if (!stale) {
    // Emergency: accept any age tmp snapshot rather than blocking 30s on cold instance.
    const oldFileSnap = await readSnapshotFile(key, 24 * 60 * 60_000);
    if (oldFileSnap) stale = Promise.resolve(oldFileSnap);
  }

  const loadPromise = unstable_cache(
    async () => loadSeasonSnapshotUncachedForViewer(viewer),
    ['season-snapshot-v1', key],
    { revalidate: 30, tags: ['season-snapshot-v1', `season-snapshot:${key}`] },
  )()
    .then((value) => {
      lastGoodSnapshot.set(key, value);
      const safeAny = key === '__anon__' ? value : { ...value, me: null };
      lastGoodAny = safeAny;
      snapshotCache.set(key, { at: Date.now(), value: Promise.resolve(value) });
      void writeSnapshotFile(key, value);
      if (key !== '__anon__') {
        lastGoodSnapshot.set('__anon__', safeAny);
        void writeSnapshotFile('__anon__', safeAny);
      }
      return value;
    })
    .catch((err) => {
      const fallbackValue = stale ?? (lastGoodSnapshot.has(key) ? Promise.resolve(lastGoodSnapshot.get(key)!) : null);
      if (fallbackValue) {
        console.warn('[snapshot] serving stale cache after refresh failure:', err);
        void closeDb().catch(() => {});
        const fallback = { at: Date.now(), value: fallbackValue };
        snapshotCache.set(key, fallback);
        return fallbackValue;
      }
      const anyFallback = lastGoodAny ?? lastGoodSnapshot.get('__anon__') ?? null;
      if (anyFallback) {
        console.warn('[snapshot] serving anon fallback after refresh failure:', err);
        return { ...anyFallback, me: key === '__anon__' ? anyFallback.me : null, degraded: true };
      }
      snapshotCache.delete(key);
      console.error('[snapshot] no fallback available, serving demo:', err);
      return { ...buildDemoSnapshot(), demo: false, degraded: true };
    });

  // If we have stale data, serve it immediately and refresh in background.
  if (stale) {
    snapshotCache.set(key, { at: now, value: loadPromise.catch(() => stale) });
    return stale;
  }

  // No stale at all: never block navigation for long. Race with a hard cap.
  const raced = await Promise.race([
    loadPromise,
    new Promise<SeasonSnapshot | null>((resolve) => setTimeout(() => resolve(null), 2500)),
  ]);
  if (raced) return raced;

  // Still loading after 2.5s: recheck file/memory/anon fallback.
  let emergency = lastGoodSnapshot.get(key)
    ?? await readSnapshotFile(key, 24 * 60 * 60_000)
    ?? (key !== '__anon__' ? (lastGoodSnapshot.get('__anon__') ?? await readSnapshotFile('__anon__', 24 * 60 * 60_000)) : null);
  if (emergency) {
    snapshotCache.set(key, { at: now, value: loadPromise.catch(() => Promise.resolve(emergency)) });
    return emergency;
  }
  // Absolute last resort: cap wait instead of hanging 30s.
  try {
    return await Promise.race([
      loadPromise,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('season_snapshot_cold_timeout')), 15000)),
    ]);
  } catch (err) {
    const lastResort = lastGoodSnapshot.get(key) ?? await readSnapshotFile(key, 24 * 60 * 60_000);
    if (lastResort) return lastResort;
    // One more attempt from scratch
    try {
      const retry = await withHardTimeout(loadSeasonSnapshotUncachedForViewer(viewer), 12000);
      lastGoodSnapshot.set(key, retry);
      lastGoodAny = retry;
      snapshotCache.set(key, { at: Date.now(), value: Promise.resolve(retry) });
      void writeSnapshotFile(key, retry);
      return retry;
    } catch (retryErr) {
      console.error('[snapshot] all attempts exhausted:', err, retryErr);
      const fallback = lastGoodAny ?? lastGoodSnapshot.get('__anon__') ?? await readSnapshotFile('__anon__', 24 * 60 * 60_000);
      if (fallback) return { ...fallback, me: key === '__anon__' ? fallback.me : null, degraded: true };
      return { ...buildDemoSnapshot(), demo: false, degraded: true };
    }
  }
});

async function loadFromDatabase(viewer: SeasonViewer): Promise<SeasonSnapshot> {
  const sql = db();

  const [seasonRows, effectRows, cellRows] = await Promise.all([
    sql<SeasonRow[]>`
      select id, slug, title, status, starts_on::text as starts_on, ends_on::text as ends_on
      from seasons
      where status = 'active'
      order by starts_on desc
      limit 1
    `,
    sql<EffectRow[]>`
      select ae.profile_id, ae.code, ae.charges
      from active_effects ae
      join seasons s on s.id = ae.season_id
      where s.status = 'active'
        and (ae.expires_at is null or ae.expires_at > now())
        and ae.charges > 0
    `,
    sql<CellRow[]>`
      select c.idx, c.kind, c.mechanic_code
      from cells c
      join seasons s on s.id = c.season_id
      where s.status = 'active'
      order by c.idx
    `,
  ]);

  const season = seasonRows[0];
  if (!season) {
    // ╨С╨░╨╖╨░ ╨┐╨╛╨┤╨║╨╗╤О╤З╨╡╨╜╨░, ╨╜╨╛ ╤Б╨╡╨╖╨╛╨╜ ╨╡╤Й╤С ╨╜╨╡ ╨╖╨░╤Б╨╕╨╢╨╡╨╜ тАФ ╤З╨╡╤Б╤В╨╜╨╛ ╨╛╤Б╤В╨░╤С╨╝╤Б╤П ╨╜╨░ ╨┤╨╡╨╝╨╛.
    return buildDemoSnapshot();
  }

  const todayGameDate = gameDateOf(new Date());

  const [playerRows, matchdayRows] = await Promise.all([
    sql<PlayerRow[]>`
      select
        sp.profile_id,
        p.nickname,
        p.avatar_url,
        p.role,
        sp.position,
        sp.finished_at,
        coalesce(points.total, 0) as points,
        coalesce(ans.answered, 0) as answered,
        coalesce(ans.correct, 0) as correct,
        last_msg.message as last_action,
        coalesce(dc.wood, 0) as dice_wood,
        coalesce(dc.bronze, 0) as dice_bronze,
        coalesce(dc.silver, 0) as dice_silver,
        coalesce(dc.gold, 0) as dice_gold,
        p.favorite_club_id,
        fc.name as favorite_club_name,
        p.favorite_national_team_id,
        fnt.name as favorite_national_team_name,
        p.favorite_player_id,
        fp.name as favorite_player_name
      from season_players sp
      join profiles p on p.id = sp.profile_id
      left join clubs fc on fc.id = p.favorite_club_id
      left join national_teams fnt on fnt.id = p.favorite_national_team_id
      left join players fp on fp.id = p.favorite_player_id
      left join lateral (
        select sum(se.points)::int as total
        from score_events se
        where se.season_id = sp.season_id and se.profile_id = sp.profile_id
      ) points on true
      left join lateral (
        select
          count(*) filter (where q.is_bonus = false)::int as answered,
          count(*) filter (where q.is_bonus = false and a.is_correct is true)::int as correct
        from answers a
        join questions q on q.id = a.question_id
        join matchdays md on md.id = q.matchday_id
        where md.season_id = sp.season_id
          and a.profile_id = sp.profile_id
          and q.status = 'resolved'
      ) ans on true
      left join lateral (
        select al.message
        from activity_log al
        where al.season_id = sp.season_id and al.profile_id = sp.profile_id
        order by al.created_at desc
        limit 1
      ) last_msg on true
      left join lateral (
        select
          count(*) filter (where d.tier = 'wood')::int as wood,
          count(*) filter (where d.tier = 'bronze')::int as bronze,
          count(*) filter (where d.tier = 'silver')::int as silver,
          count(*) filter (where d.tier = 'gold')::int as gold
        from dice d
        where d.season_id = sp.season_id
          and d.profile_id = sp.profile_id
          and d.consumed_at is null
      ) dc on true
      where sp.season_id = ${season.id} and sp.is_active
      order by sp.position desc, p.nickname
    `,
    sql<MatchdayRow[]>`
      select id, game_date::text as game_date, opens_at, closes_at, status, q_total
      from matchdays
      where season_id = ${season.id}
      order by
        case
          when game_date = ${todayGameDate}::date then 0
          when game_date > ${todayGameDate}::date then 1
          else 2
        end,
        case when game_date >= ${todayGameDate}::date then game_date end asc,
        game_date desc
      limit 1
    `,
  ]);

  const matchday = matchdayRows[0] ?? null;
  const viewerId = viewer?.profileId ?? null;

  const [matchRows, questionRows, activityRows] = matchday
    ? await Promise.all([
        sql<MatchRow[]>`
          select
            m.id,
            m.league_code,
            m.league_title,
            m.home_name,
            m.home_logo,
            m.away_name,
            m.away_logo,
            m.kickoff_utc,
            m.status,
            m.minute,
            m.home_score,
            m.away_score,
            m.ht_home_score,
            m.ht_away_score,
            m.corners_home,
            m.corners_away,
            m.yellow_cards_home,
            m.yellow_cards_away,
            m.red_cards_home,
            m.red_cards_away,
            m.possession_home,
            m.possession_away,
            m.shots_on_target_home,
            m.shots_on_target_away,
            mm.in_scope,
            (
              select count(*)::int
              from questions q
              where q.match_id = m.id and q.matchday_id = ${matchday.id} and q.is_bonus = false
            ) as question_count,
            (
              select count(*)::int
              from answers a
              join questions q on q.id = a.question_id
              where q.match_id = m.id
                and q.matchday_id = ${matchday.id}
                and q.is_bonus = false
                and a.profile_id = ${viewerId}::uuid
            ) as my_answered
          from matchday_matches mm
          join matches m on m.id = mm.match_id
          where mm.matchday_id = ${matchday.id}
          order by m.kickoff_utc
        `,
        sql<QuestionRow[]>`
          select
            q.id,
            q.match_id,
            q.kind,
            q.prompt,
            q.options,
            q.is_bonus,
            q.locks_at,
            q.status,
            q.correct_option,
            q.rule,
            my.choice as my_choice,
            case when q.status <> 'open' then dist.distribution else null end as distribution
          from questions q
          left join answers my on my.question_id = q.id and my.profile_id = ${viewerId}::uuid
          left join lateral (
            select jsonb_object_agg(t.choice, t.n) as distribution
            from (
              select a2.choice, count(*)::int as n
              from answers a2
              where a2.question_id = q.id
              group by a2.choice
            ) t
          ) dist on q.status <> 'open'
          where q.matchday_id = ${matchday.id}
          order by q.locks_at, q.is_bonus, q.id
        `,
        sql<ActivityRow[]>`
          select id::text as id, kind, message, created_at
          from activity_log
          where season_id = ${season.id}
          order by created_at desc
          limit 40
        `,
      ])
    : [[], [], []];

  const pendingRows = viewerId
    ? await sql<PendingRow[]>`
        select id, event_id, kind, payload, expires_at
        from pending_actions
        where season_id = ${season.id}
          and profile_id = ${viewerId}::uuid
          and resolved_at is null
          and expires_at > now()
        order by (case when payload->>'waiting' = 'true' then 1 else 0 end) asc, created_at desc
        limit 1
      `
    : [];

  const players = toPlayerViews(playerRows, effectRows, viewerId);
  const cells = maskSecretCells(toCellViews(cellRows), players);

  const withSoftTimeout = async <T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((resolve) => {
          timer = setTimeout(() => resolve(fallback), ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const [closedForViewer, closedMatchdays] = await Promise.all([
    viewerId
      ? withSoftTimeout(loadLatestClosedMatchdayResultForViewer(season.id, viewerId).catch(() => null), 4000, null)
      : Promise.resolve(null),
    withSoftTimeout(loadClosedMatchdays(season.id, 12).catch(() => []), 4000, []),
  ]);

  let myLastClosedDayResult: MyLastClosedDayResult | null = null;
  let lastClosedDayTop: SeasonSnapshot['lastClosedDayTop'] = [];
  if (closedForViewer) {
    myLastClosedDayResult = { ...closedForViewer.mine, matchday: closedForViewer.matchday };
    lastClosedDayTop = closedForViewer.top;
  }

  const inScopeMatchIds = new Set(matchRows.filter((r) => r.in_scope).map((r) => r.id));
  return {
    season: toSeasonView(season),
    players,
    cells,
    matchday: toMatchdayView(matchday),
    matches: matchRows.filter((r) => r.in_scope).map(toMatchView),
    questions: questionRows.filter((q) => inScopeMatchIds.has(q.match_id)).map(toQuestionView),
    activity: toActivityViews(activityRows),
    ratingsSeed: toRatingsSeed(players),
    me: toMeView(playerRows, viewer),
    pending: toPendingChoice(pendingRows[0] ?? null),
    myLastClosedDayResult,
    lastClosedDayTop,
    closedMatchdays,
    serverNow: new Date().toISOString(),
    demo: false,
  };
}

export function seasonClosesAt(snapshot: SeasonSnapshot): string | null {
  return snapshot.matchday?.closesAt ?? null;
}

export type MatchdayPredictionsData = {
  matchday: NonNullable<ReturnType<typeof toMatchdayView>>;
  matches: ReturnType<typeof toMatchView>[];
  questions: ReturnType<typeof toQuestionView>[];
};

export async function loadMatchdayPredictions(matchdayId: string): Promise<MatchdayPredictionsData | null> {
  if (!hasDatabase()) return null;
  const viewer = await getCachedViewer();
  const viewerId = viewer?.profileId ?? null;
  const sql = db();

  const mdRows = await sql<MatchdayRow[]>`
    select md.id, md.game_date::text as game_date, md.opens_at, md.closes_at, md.status, md.q_total
    from matchdays md
    join seasons s on s.id = md.season_id and s.status = 'active'
    where md.id = ${matchdayId}
    limit 1
  `;
  const matchdayRow = mdRows[0];
  if (!matchdayRow) return null;
  const matchday = toMatchdayView(matchdayRow);
  if (!matchday) return null;

  const [matchRows, questionRows] = await Promise.all([
    sql<MatchRow[]>`
      select
        m.id,
        m.league_code,
        m.league_title,
        m.home_name,
        m.home_logo,
        m.away_name,
        m.away_logo,
        m.kickoff_utc,
        m.status,
        m.minute,
        m.home_score,
        m.away_score,
        m.ht_home_score,
        m.ht_away_score,
        m.corners_home,
        m.corners_away,
        m.yellow_cards_home,
        m.yellow_cards_away,
        m.red_cards_home,
        m.red_cards_away,
        m.possession_home,
        m.possession_away,
        m.shots_on_target_home,
        m.shots_on_target_away,
        mm.in_scope,
        (
          select count(*)::int
          from questions q
          where q.match_id = m.id and q.matchday_id = ${matchday.id} and q.is_bonus = false
        ) as question_count,
        (
          select count(*)::int
          from answers a
          join questions q on q.id = a.question_id
          where q.match_id = m.id
            and q.matchday_id = ${matchday.id}
            and q.is_bonus = false
            and a.profile_id = ${viewerId}::uuid
        ) as my_answered
      from matchday_matches mm
      join matches m on m.id = mm.match_id
      where mm.matchday_id = ${matchday.id}
      order by m.kickoff_utc
    `,
    sql<QuestionRow[]>`
      select
        q.id,
        q.match_id,
        q.kind,
        q.prompt,
        q.options,
        q.is_bonus,
        q.locks_at,
        q.status,
        q.correct_option,
        q.rule,
        my.choice as my_choice,
        case when q.status <> 'open' then dist.distribution else null end as distribution
      from questions q
      left join answers my on my.question_id = q.id and my.profile_id = ${viewerId}::uuid
      left join lateral (
        select jsonb_object_agg(t.choice, t.n) as distribution
        from (
          select a2.choice, count(*)::int as n
          from answers a2
          where a2.question_id = q.id
          group by a2.choice
        ) t
      ) dist on true
      where q.matchday_id = ${matchday.id}
      order by q.locks_at, q.is_bonus, q.id
    `,
  ]);

  const inScopeMatchIds = new Set(matchRows.filter((r) => r.in_scope).map((r) => r.id));
  return {
    matchday,
    matches: matchRows.filter((r) => r.in_scope).map(toMatchView),
    questions: questionRows.filter((q) => inScopeMatchIds.has(q.match_id)).map(toQuestionView),
  };
}
