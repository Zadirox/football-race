/**
 * Единственная точка, откуда экраны берут состояние сезона.
 *
 * Без `DATABASE_URL` источник — детерминированный демо-снимок: на нём работает
 * весь игровой цикл, карта, предикты и рейтинги.
 *
 * С базой снимок собирается из `seasons` / `season_players` / `matchdays` /
 * `matches` / `questions` / `dice` / `active_effects` / `activity_log`.
 * SQL и сборка живут здесь, маппинг строк — в `lib/repo/mappers.ts` (он покрыт
 * юнит-тестами, потому что живой базы до подключения ключей нет).
 */

import { cache } from 'react';
import { db } from '@/lib/db';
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

// Короткий серверный кэш: вкладки запрашивают снимок подряд при навигации,
// а полный сбор из БД + auth заметно задерживает открытие (1-2с).
// TTL очень маленький, чтобы не мешать обновлениям после мутаций/revalidatePath.
const SNAPSHOT_TTL_MS = 5_000;

export function invalidateSeasonSnapshotCache(profileId?: string | null): void {
  if (profileId) {
    snapshotCache.delete(profileId);
    return;
  }
  snapshotCache.clear();
}
const snapshotCache = new Map<string, { at: number; value: Promise<SeasonSnapshot> }>();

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

const lastGoodSnapshotByViewer = new Map<string, SeasonSnapshot>();

function viewerCacheKey(viewer: SeasonViewer): string {
  return viewer?.profileId ?? '__anon__';
}

async function readPrecomputedSnapshotCache(): Promise<SeasonSnapshot | null> {
  if (!hasDatabase()) return null;
  try {
    const sql = db();
    const rows = await sql<{ payload: unknown }[]>`
      select payload from season_snapshot_cache
      where cache_key = 'season:public:v1'
      limit 1
    `;
    const row = rows[0];
    if (!row?.payload) return null;
    let payload = row.payload;
    if (typeof payload === 'string') {
      try { payload = JSON.parse(payload); } catch { return null; }
    }
    if (!payload || typeof payload !== 'object') return null;
    const p = payload as Partial<SeasonSnapshot>;
    if (!p.season || !Array.isArray(p.players)) return null;
    return p as SeasonSnapshot;
  } catch {
    return null;
  }
}

export function overlayViewer(base: SeasonSnapshot, viewer: SeasonViewer): SeasonSnapshot {
  const viewerId = viewer?.profileId ?? null;
  const players = (base.players ?? []).map((p) => ({ ...p, isMe: viewerId ? p.profileId === viewerId : false }));
  const matches = (base.matches ?? []).map((m) => ({ ...m, myAnswered: 0 }));
  const questions = (base.questions ?? []).map((q) => ({ ...q, myChoice: null }));

  if (!viewer) {
    return {
      ...base,
      players,
      matches,
      questions,
      me: null,
      pending: null,
      myLastClosedDayResult: null,
    };
  }

  const inSeason = players.some((p) => p.profileId === viewer.profileId);
  return {
    ...base,
    players,
    matches,
    questions,
    me: {
      profileId: viewer.profileId,
      nickname: viewer.nickname,
      role: viewer.role,
      isPlayer: viewer.role !== 'spectator' && inSeason,
    },
    // Personal fields from a public/precomputed/other-user snapshot are not viewer-safe.
    pending: null,
    myLastClosedDayResult: null,
  };
}

function degradedFallback(viewer: SeasonViewer): SeasonSnapshot {
  const key = viewerCacheKey(viewer);
  const own = lastGoodSnapshotByViewer.get(key);
  if (own) return { ...own, demo: false, degraded: true };
  const withViewer = overlayViewer(buildDemoSnapshot(), viewer);
  return { ...withViewer, demo: false, degraded: true };
}

async function loadSeasonSnapshotUncachedForViewer(viewer: SeasonViewer): Promise<SeasonSnapshot> {
  if (!hasDatabase()) return buildDemoSnapshot();

  // Fast path: precomputed DB cache row (if present).
  const precomputed = await withHardTimeout(readPrecomputedSnapshotCache(), 3000).catch(() => null);
  if (precomputed) {
    const safe = { ...precomputed, degraded: false, demo: false };
    const overlaid = overlayViewer(safe, viewer);
    lastGoodSnapshotByViewer.set(viewerCacheKey(viewer), overlaid);
    return overlaid;
  }

  try {
    const value = await withHardTimeout(loadFromDatabase(viewer), 25000);
    lastGoodSnapshotByViewer.set(viewerCacheKey(viewer), value);
    return value;
  } catch (error) {
    console.error('Failed to load season snapshot from DB:', error);
    const cached = await readPrecomputedSnapshotCache().catch(() => null);
    if (cached) {
      const safe = { ...cached, degraded: true, demo: false };
      const overlaid = overlayViewer(safe, viewer);
      lastGoodSnapshotByViewer.set(viewerCacheKey(viewer), overlaid);
      return overlaid;
    }
    return degradedFallback(viewer);
  }
}

export const loadSeasonSnapshot = cache(async (): Promise<SeasonSnapshot> => {
  const viewer = await getCachedViewer();
  const key = viewer?.profileId ?? '__anon__';
  const now = Date.now();
  const hit = snapshotCache.get(key);
  if (hit && now - hit.at < SNAPSHOT_TTL_MS) return hit.value;

  const loadPromise = loadSeasonSnapshotUncachedForViewer(viewer)
    .then((value) => {
      snapshotCache.set(key, { at: Date.now(), value: Promise.resolve(value) });
      return value;
    })
    .catch((err) => {
      if (hit) {
        console.error('Failed to refresh snapshot, serving stale:', err);
        hit.at = Date.now();
        snapshotCache.set(key, hit);
        return hit.value;
      }
      snapshotCache.delete(key);
      return degradedFallback(viewer);
    });

  snapshotCache.set(key, { at: now, value: loadPromise });
  return loadPromise;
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
    // База подключена, но сезон ещё не засижен — честно остаёмся на демо.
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
