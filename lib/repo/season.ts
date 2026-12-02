/**
 * Единая точка, откуда экраны берут состояние сезона.
 *
 * Без `DATABASE_URL` источник — детерминированный демо-снимок.
 * С базой: общий (публичный) снимок кэшируется между пользователями,
 * личные данные (я, мои ответы, ожидание, мой итог дня) догружаются отдельно
 * маленькими запросами. Это снижает нагрузку на БД и ускоряет холодные заходы.
 */

import { cache } from 'react';
import { revalidateTag } from 'next/cache';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { closeDb, db } from '@/lib/db';
import { getViewer } from '@/lib/auth/session';
import { buildDemoSnapshot } from '@/lib/demo/snapshot';
import { hasDatabase } from '@/lib/env';
import { loadClosedMatchdays, loadLatestClosedMatchdayResultForViewer, loadMatchdayResults } from '@/lib/repo/matchday-results';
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
import type { CellView, MyLastClosedDayResult, PendingChoiceView, PlayerView, QuestionView, SeasonSnapshot } from '@/lib/types';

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

const SNAPSHOT_TTL_MS = 30_000;

export function invalidateSeasonSnapshotCache(profileId?: string | null): void {
  if (profileId) {
    personalCache.delete(profileId);
  } else {
    personalCache.clear();
  }
  publicMem = null;
  try { revalidateTag('season-snapshot-v1'); } catch { /* ignore */ }
  try { revalidateTag('season-public-v1'); } catch { /* ignore */ }
}

type PublicSnapshot = Omit<SeasonSnapshot, 'me' | 'pending' | 'myLastClosedDayResult'> & {
  me: null;
  pending: null;
  myLastClosedDayResult: null;
};

type PersonalOverlay = {
  me: SeasonSnapshot['me'];
  pending: PendingChoiceView | null;
  myLastClosedDayResult: MyLastClosedDayResult | null;
  myChoices: Record<string, string>;
  myAnsweredByMatch: Record<string, number>;
};

const personalCache = new Map<string, { at: number; value: PersonalOverlay }>();
let publicMem: { at: number; value: Promise<PublicSnapshot> } | null = null;
let lastGoodPublic: PublicSnapshot | null = null;

function snapshotTmpPath(key: string): string {
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, '_');
  return join(tmpdir(), `football-snapshot-${safe}.json`);
}

async function readSnapshotFile<T>(key: string, maxAgeMs = 30 * 60_000): Promise<T | null> {
  try {
    const raw = await readFile(snapshotTmpPath(key), 'utf8');
    const parsed = JSON.parse(raw) as { at: number; value: T };
    if (!parsed?.value || !parsed?.at) return null;
    if (Date.now() - parsed.at > maxAgeMs) return null;
    return parsed.value;
  } catch {
    return null;
  }
}

async function writeSnapshotFile<T>(key: string, value: T): Promise<void> {
  try {
    await writeFile(snapshotTmpPath(key), JSON.stringify({ at: Date.now(), value }), 'utf8');
  } catch {
    // ignore
  }
}

const PUBLIC_CACHE_KEY = 'season:public:v1';

async function readPublicSnapshotCache(): Promise<PublicSnapshot | null> {
  if (!hasDatabase()) return null;
  try {
    const sql = db();
    const rows = await sql<{ payload: unknown; updated_at: string }[]>`
      select payload, updated_at
      from season_snapshot_cache
      where cache_key = ${PUBLIC_CACHE_KEY}
      limit 1
    `;
    const row = rows[0];
    if (!row?.payload) return null;
    let payload = row.payload;
    if (typeof payload === 'string') {
      try { payload = JSON.parse(payload); } catch { return null; }
    }
    if (!payload || typeof payload !== 'object') return null;
    const p = payload as Partial<PublicSnapshot>;
    if (!Array.isArray(p.players) || !Array.isArray(p.matches) || !Array.isArray(p.questions) || !p.season) return null;
    return p as PublicSnapshot;
  } catch {
    return null;
  }
}

async function writePublicSnapshotCache(snapshot: PublicSnapshot): Promise<void> {
  if (!hasDatabase()) return;
  try {
    const sql = db();
    await sql`
      insert into season_snapshot_cache (cache_key, payload, updated_at)
      values (${PUBLIC_CACHE_KEY}, ${sql.json(snapshot as any)}, now())
      on conflict (cache_key) do update
      set payload = excluded.payload, updated_at = now()
    `;
  } catch (err) {
    console.warn('[snapshot-cache] write failed:', err);
  }
}

function withHardTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return Promise.race([
    promise.finally(() => { if (timer) clearTimeout(timer); }),
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error('season_snapshot_timeout')), ms);
    }),
  ]);
}

function withTimeoutFallback<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return Promise.race([
    promise.finally(() => { if (timer) clearTimeout(timer); }),
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    }),
  ]);
}

function applyPersonalOverlay(pub: PublicSnapshot, personal: PersonalOverlay): SeasonSnapshot {
  const players = pub.players.map((p) => ({ ...p, isMe: p.profileId === personal.me?.profileId }));
  const questions = pub.questions.map((q) => ({
    ...q,
    myChoice: personal.myChoices[q.id] ?? null,
  }));
  const matches = pub.matches.map((m) => ({
    ...m,
    myAnswered: personal.myAnsweredByMatch[m.id] ?? m.myAnswered ?? 0,
  }));
  return {
    ...pub,
    players,
    questions,
    matches,
    me: personal.me,
    pending: personal.pending,
    myLastClosedDayResult: personal.myLastClosedDayResult,
  };
}

async function loadPublicFromDb(): Promise<PublicSnapshot> {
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
  if (!season) return { ...buildDemoSnapshot(), demo: true, me: null, pending: null, myLastClosedDayResult: null };

  const todayGameDate = gameDateOf(new Date());
  const [playerRows, matchdayRows] = await Promise.all([
    sql<PlayerRow[]>`
      select
        sp.profile_id, p.nickname, p.avatar_url, p.role,
        sp.position, sp.finished_at,
        coalesce(points.total, 0) as points,
        coalesce(ans.answered, 0) as answered,
        coalesce(ans.correct, 0) as correct,
        last_msg.message as last_action,
        coalesce(dc.wood, 0) as dice_wood,
        coalesce(dc.bronze, 0) as dice_bronze,
        coalesce(dc.silver, 0) as dice_silver,
        coalesce(dc.gold, 0) as dice_gold,
        p.favorite_club_id, fc.name as favorite_club_name,
        p.favorite_national_team_id, fnt.name as favorite_national_team_name,
        p.favorite_player_id, fp.name as favorite_player_name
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
        where md.season_id = sp.season_id and a.profile_id = sp.profile_id and q.status = 'resolved'
      ) ans on true
      left join lateral (
        select al.message from activity_log al
        where al.season_id = sp.season_id and al.profile_id = sp.profile_id
        order by al.created_at desc limit 1
      ) last_msg on true
      left join lateral (
        select
          count(*) filter (where d.tier = 'wood')::int as wood,
          count(*) filter (where d.tier = 'bronze')::int as bronze,
          count(*) filter (where d.tier = 'silver')::int as silver,
          count(*) filter (where d.tier = 'gold')::int as gold
        from dice d
        where d.season_id = sp.season_id and d.profile_id = sp.profile_id and d.consumed_at is null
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

  const [matchRows, questionRows, activityRows] = matchday
    ? await Promise.all([
        sql<MatchRow[]>`
          select
            m.id, m.league_code, m.league_title, m.home_name, m.home_logo, m.away_name, m.away_logo,
            m.kickoff_utc, m.status, m.minute, m.home_score, m.away_score,
            m.ht_home_score, m.ht_away_score, m.corners_home, m.corners_away,
            m.yellow_cards_home, m.yellow_cards_away, m.red_cards_home, m.red_cards_away,
            m.possession_home, m.possession_away, m.shots_on_target_home, m.shots_on_target_away,
            mm.in_scope,
            (
              select count(*)::int from questions q
              where q.match_id = m.id and q.matchday_id = ${matchday.id} and q.is_bonus = false
            ) as question_count,
            0 as my_answered
          from matchday_matches mm
          join matches m on m.id = mm.match_id
          where mm.matchday_id = ${matchday.id}
          order by m.kickoff_utc
        `,
        sql<QuestionRow[]>`
          select
            q.id, q.match_id, q.kind, q.prompt, q.options, q.is_bonus, q.locks_at, q.status,
            q.correct_option, q.rule,
            null as my_choice,
            case when q.status <> 'open' then dist.distribution else null end as distribution
          from questions q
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

  const players = toPlayerViews(playerRows, effectRows, null);
  const cells = maskSecretCells(toCellViews(cellRows), players);
  const inScopeMatchIds = new Set(matchRows.filter((r) => r.in_scope).map((r) => r.id));

  // Public top for latest closed day (no personal mine)
  let lastClosedDayTop: SeasonSnapshot['lastClosedDayTop'] = [];
  const closedMatchdays = await loadClosedMatchdays(season.id, 12).catch(() => []);
  if (closedMatchdays[0]) {
    const ranked = await loadMatchdayResults(season.id, closedMatchdays[0].id).catch(() => []);
    lastClosedDayTop = ranked.slice(0, 3);
  }

  return {
    season: toSeasonView(season),
    players,
    cells,
    matchday: toMatchdayView(matchday),
    matches: matchRows.filter((r) => r.in_scope).map(toMatchView),
    questions: questionRows.filter((q) => inScopeMatchIds.has(q.match_id)).map(toQuestionView),
    activity: toActivityViews(activityRows),
    ratingsSeed: toRatingsSeed(players),
    me: null,
    pending: null,
    myLastClosedDayResult: null,
    lastClosedDayTop,
    closedMatchdays,
    serverNow: new Date().toISOString(),
    demo: false,
  };
}

async function loadPublicSnapshot(): Promise<PublicSnapshot> {
  if (!hasDatabase()) return { ...buildDemoSnapshot(), demo: true, me: null, pending: null, myLastClosedDayResult: null };

  const now = Date.now();
  const emergency = { ...buildDemoSnapshot(), demo: false, degraded: true, me: null, pending: null, myLastClosedDayResult: null } as PublicSnapshot;

  if (publicMem && now - publicMem.at < SNAPSHOT_TTL_MS) {
    return withTimeoutFallback(publicMem.value, 4000, lastGoodPublic ?? emergency);
  }

  if (!lastGoodPublic) {
    const staleFile = await readSnapshotFile<PublicSnapshot>('__public__', 24 * 60 * 60_000);
    if (staleFile) lastGoodPublic = staleFile;
  }

  // Fast path: read precomputed snapshot from DB cache table (single row).
  const cached = await withTimeoutFallback(readPublicSnapshotCache(), 2500, null);
  if (cached) {
    lastGoodPublic = cached;
    publicMem = { at: now, value: Promise.resolve(cached) };
    void writeSnapshotFile('__public__', cached);
    return cached;
  }

  // Fallback: build from DB (heavy). Still guarded with timeout.
  const loadPromise = withHardTimeout(loadPublicFromDb(), 8000)
    .then((value) => {
      lastGoodPublic = value;
      publicMem = { at: Date.now(), value: Promise.resolve(value) };
      void writeSnapshotFile('__public__', value);
      void writePublicSnapshotCache(value);
      return value;
    })
    .catch(async (err) => {
      console.warn('[snapshot-public] refresh failed:', err);
      await closeDb().catch(() => {});
      if (lastGoodPublic) return lastGoodPublic;
      const file = await readSnapshotFile<PublicSnapshot>('__public__', 24 * 60 * 60_000);
      if (file) { lastGoodPublic = file; return file; }
      return emergency;
    });

  const safePromise = withTimeoutFallback(loadPromise, 10000, lastGoodPublic ?? emergency);

  if (lastGoodPublic) {
    publicMem = { at: now, value: safePromise };
    return lastGoodPublic;
  }

  const raced = await Promise.race([
    loadPromise,
    new Promise<PublicSnapshot | null>((resolve) => setTimeout(() => resolve(null), 6000)),
  ]);
  if (raced) return raced;

  publicMem = { at: now, value: safePromise };
  return emergency;
}

async function loadPersonalOverlay(viewer: SeasonViewer, pub: PublicSnapshot): Promise<PersonalOverlay> {
  const empty: PersonalOverlay = { me: null, pending: null, myLastClosedDayResult: null, myChoices: {}, myAnsweredByMatch: {} };
  if (!viewer || !hasDatabase() || pub.demo || pub.degraded) {
    return { ...empty, me: viewer ? toMeView([], viewer) : null };
  }

  const cacheKey = viewer.profileId;
  const now = Date.now();
  const hit = personalCache.get(cacheKey);
  if (hit && now - hit.at < SNAPSHOT_TTL_MS) return hit.value;

  try {
    const sql = db();
    const matchdayId = pub.matchday?.id ?? null;
    const questionIds = pub.questions.map((q) => q.id);

    const [pendingRows, choiceRows, closedForViewer, inSeasonRows] = await withTimeoutFallback(
      Promise.all([
        sql<PendingRow[]>`
          select id, event_id, kind, payload, expires_at
          from pending_actions
          where season_id = ${pub.season.id} and profile_id = ${viewer.profileId}::uuid
            and resolved_at is null and expires_at > now()
          order by (case when payload->>'waiting' = 'true' then 1 else 0 end) asc, created_at desc
          limit 1
        `.catch(() => [] as PendingRow[]),
        matchdayId && questionIds.length > 0
          ? sql<{ question_id: string; choice: string; match_id: string; is_bonus: boolean }[]>`
              select a.question_id, a.choice, q.match_id, q.is_bonus
              from answers a
              join questions q on q.id = a.question_id
              where a.profile_id = ${viewer.profileId}::uuid and q.matchday_id = ${matchdayId}
            `.catch(() => [])
          : Promise.resolve([]),
        loadLatestClosedMatchdayResultForViewer(pub.season.id, viewer.profileId).catch(() => null),
        sql<{ ok: boolean }[]>`
          select true as ok from season_players
          where season_id = ${pub.season.id} and profile_id = ${viewer.profileId}::uuid and is_active
          limit 1
        `.catch(() => [] as { ok: boolean }[]),
      ]),
      2500,
      [[], [], null, []] as any,
    );

    const myChoices: Record<string, string> = {};
    const myAnsweredByMatch: Record<string, number> = {};
    for (const r of choiceRows as any[]) {
      myChoices[String(r.question_id)] = String(r.choice);
      if (!r.is_bonus) {
        const mid = String(r.match_id);
        myAnsweredByMatch[mid] = (myAnsweredByMatch[mid] ?? 0) + 1;
      }
    }

    let myLastClosedDayResult: MyLastClosedDayResult | null = null;
    if (closedForViewer) {
      myLastClosedDayResult = { ...closedForViewer.mine, matchday: closedForViewer.matchday };
    }

    const overlay: PersonalOverlay = {
      me: {
        profileId: viewer.profileId,
        nickname: viewer.nickname,
        role: viewer.role,
        isPlayer: viewer.role !== 'spectator' && inSeasonRows.length > 0,
      },
      pending: toPendingChoice((pendingRows as PendingRow[])[0] ?? null),
      myLastClosedDayResult,
      myChoices,
      myAnsweredByMatch,
    };
    personalCache.set(cacheKey, { at: Date.now(), value: overlay });
    return overlay;
  } catch (err) {
    console.warn('[snapshot-personal] failed:', err);
    await closeDb().catch(() => {});
    return { ...empty, me: toMeView([], viewer) };
  }
}

export const loadSeasonSnapshot = cache(async (): Promise<SeasonSnapshot> => {
  const [viewer, pub] = await Promise.all([getCachedViewer(), loadPublicSnapshot()]);
  const personal = await loadPersonalOverlay(viewer, pub);
  const merged = applyPersonalOverlay(pub, personal);
  merged.players = merged.players.map((p) => ({ ...p, isMe: p.profileId === personal.me?.profileId }));
  return merged;
});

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
        m.id, m.league_code, m.league_title, m.home_name, m.home_logo, m.away_name, m.away_logo,
        m.kickoff_utc, m.status, m.minute, m.home_score, m.away_score,
        m.ht_home_score, m.ht_away_score, m.corners_home, m.corners_away,
        m.yellow_cards_home, m.yellow_cards_away, m.red_cards_home, m.red_cards_away,
        m.possession_home, m.possession_away, m.shots_on_target_home, m.shots_on_target_away,
        mm.in_scope,
        (
          select count(*)::int from questions q
          where q.match_id = m.id and q.matchday_id = ${matchday.id} and q.is_bonus = false
        ) as question_count,
        (
          select count(*)::int from answers a
          join questions q on q.id = a.question_id
          where q.match_id = m.id and q.matchday_id = ${matchday.id} and q.is_bonus = false
            and a.profile_id = ${viewerId}::uuid
        ) as my_answered
      from matchday_matches mm
      join matches m on m.id = mm.match_id
      where mm.matchday_id = ${matchday.id}
      order by m.kickoff_utc
    `,
    sql<QuestionRow[]>`
      select
        q.id, q.match_id, q.kind, q.prompt, q.options, q.is_bonus, q.locks_at, q.status,
        q.correct_option, q.rule,
        my.choice as my_choice,
        case when q.status <> 'open' then dist.distribution else null end as distribution
      from questions q
      left join answers my on my.question_id = q.id and my.profile_id = ${viewerId}::uuid
      left join lateral (
        select jsonb_object_agg(t.choice, t.n) as distribution
        from (select a2.choice, count(*)::int as n from answers a2 where a2.question_id = q.id group by a2.choice) t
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

/** Build and store the public snapshot in DB cache. Called from cron/sync. */
export async function refreshPublicSnapshotCache(): Promise<boolean> {
  if (!hasDatabase()) return false;
  try {
    const snapshot = await withHardTimeout(loadPublicFromDb(), 20000);
    lastGoodPublic = snapshot;
    publicMem = { at: Date.now(), value: Promise.resolve(snapshot) };
    await writePublicSnapshotCache(snapshot);
    void writeSnapshotFile('__public__', snapshot);
    return true;
  } catch (err) {
    console.warn('[snapshot-cache] refresh failed:', err);
    await closeDb().catch(() => {});
    return false;
  }
}
