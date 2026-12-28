import { readChristmasEquipment } from '@/lib/repo/secret-wish-equipment';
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
import { readWinterPass } from '@/lib/repo/winter-pass';
import { LARGE_SEASON_ROUTE, LEGACY_ROUTE } from '@/lib/game/season-route';
import { chapterOneCells, hasCompleteChapterOne } from '@/lib/game/chapter-one-cells';
import { loadVisibleWinterBoard } from '@/lib/repo/winter-board';
import { getViewer } from '@/lib/auth/session';
import { buildDemoSnapshot } from '@/lib/demo/snapshot';
import { hasDatabase, serverEnv } from '@/lib/env';
import { loadPromotionOffers } from '@/lib/repo/promotion-rewards';
import { loadWinterArrivalForViewer } from '@/lib/repo/winter-arrival';
import { loadTacticalInventories } from '@/lib/repo/tactical-inventory';
import { getTacticalStateForSnapshot } from '@/lib/repo/tactical-applications';
import { listEquippedWinterAuras } from '@/lib/repo/winter-aura';
import { loadWinterCosmeticSnapshot, loadWinterPublicCosmeticsForSeason } from '@/lib/repo/winter-cosmetics';
import { loadTrialDiscoveries } from '@/lib/repo/trials/discovery';
import { loadClosedMatchdays, loadLatestClosedMatchdayResultForViewer } from '@/lib/repo/matchday-results';
import { projectOwnPredictionChoices, type OwnPredictionChoice } from '@/lib/repo/prediction-choice-view';
import {
  toActivityViews,
  toCellViews,
  toEffectRows,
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
    const rows = await sql<{ payload: unknown; route_version: string | null }[]>`
      select cache.payload, to_jsonb(s)->>'route_version' as route_version
        from season_snapshot_cache cache
        join seasons s on s.id::text = cache.payload::jsonb->'season'->>'id' and s.status = 'active'
       where cache.cache_key = 'season:public:v1'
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
    if (!p.season || !Array.isArray(p.players) || !hasCompleteChapterOne(p.cells)) return null;
    // Older precomputed rows can lack counters; read the authoritative DB snapshot
    // instead of rendering incomplete statistics as zeros or NaN.
    if (!p.players.every((player) => player &&
      Number.isSafeInteger(player.answered) && player.answered >= 0 &&
      Number.isSafeInteger(player.correct) && player.correct >= 0 && player.correct <= player.answered &&
      Number.isFinite(player.points))) return null;
    const winterBoard = row.route_version === LARGE_SEASON_ROUTE.version
      ? await loadVisibleWinterBoard(sql, p.season.id)
      : undefined;
    const routeVersion = row.route_version === LARGE_SEASON_ROUTE.version ? LARGE_SEASON_ROUTE.version : undefined;
    return { ...p, cells: maskSecretCells(chapterOneCells(p.cells!), p.players), season: { ...p.season, routeVersion }, winterBoard } as SeasonSnapshot;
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
      myPromotionOffers: undefined,
      myWinterPass: undefined,
      myLastClosedDayResult: null,
      winterTrialDiscoveries: undefined,
      myWinterArrival: { kind: 'unavailable', chapter: 2 },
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
    myWinterPass: undefined,
    pending: null,
    myPromotionOffers: undefined,
    myLastClosedDayResult: null,
    winterTrialDiscoveries: undefined,
    myWinterArrival: base.myWinterArrival ?? (base.season.routeVersion === LARGE_SEASON_ROUTE.version && base.winterBoard
      ? { kind: 'visitor', chapter: 2 }
      : { kind: 'unavailable', chapter: 2 }),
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
  // The RSC route and server actions may use distinct module instances. Keep the
  // expensive board cached, but never let that 5 s cache hide a successful
  // spend, delivered item, or history entry on opening the tactical tray.
  const snapshot = await loadCachedBoardSnapshot(viewer);
  if (snapshot.degraded || snapshot.demo) return snapshot;
  const env = serverEnv();
  const seasonId = snapshot.season.id;
  const tacticalInventoryEnabled = Boolean(snapshot.winterBoard && env.winterTacticalInventoryEnabled);
  const ownTacticals = Boolean(snapshot.winterBoard && env.winterTacticalsEnabled && viewer);
  const promotionsEnabled = Boolean(viewer && snapshot.me?.isPlayer &&
    snapshot.season.routeVersion === LARGE_SEASON_ROUTE.version && env.winterPromotionsEnabled);
  const ownPosition = snapshot.players.find(p => p.profileId === viewer?.profileId)?.position ?? 0;
  const [offers, tacticalInventories, tacticalState, ownEffects, secondChanceRows, myWinterArrival, myWinterPass] = await Promise.all([
    promotionsEnabled && viewer
      ? withHardTimeout(loadPromotionOffers(db(), seasonId, viewer.profileId), 2500).catch(() => undefined)
      : undefined,
    tacticalInventoryEnabled
      ? withHardTimeout(loadTacticalInventories(db(), seasonId), 2500).catch(() => undefined)
      : undefined,
    ownTacticals && viewer
      ? withHardTimeout(getTacticalStateForSnapshot(db(), { seasonId, profileId: viewer.profileId, now: new Date() }), 2500).catch(() => undefined)
      : undefined,
    ownTacticals && viewer
      ? withHardTimeout(db()<EffectRow[]>`
          select profile_id, code, charges
            from public.active_effects
           where season_id = ${seasonId} and profile_id = ${viewer.profileId}
             and (expires_at is null or expires_at > now()) and charges > 0
        `, 2500).catch(() => undefined)
      : undefined,
    // The automatic roll refresh must not replace a freshly shown prompt
    // with an older board snapshot's null pending during its 10-second window.
    ownTacticals && viewer
      ? withHardTimeout(db()<PendingRow[]>`
          select id, event_id, kind, payload, expires_at
            from public.pending_actions
           where season_id = ${seasonId} and profile_id = ${viewer.profileId}
             and kind = 'second_chance' and resolved_at is null and expires_at > now()
           order by created_at desc
           limit 1
        `, 2500).catch(() => undefined)
      : undefined,
    // RSC and actions may run separate module instances: the board's five-
    // second cache must not replay a cinematic already acknowledged in PG.
    viewer && snapshot.winterBoard
      ? withHardTimeout(loadWinterArrivalForViewer(
          db(), seasonId, snapshot.season.routeVersion, viewer.profileId, true,
        ), 2500).catch(() => undefined)
      : undefined,
    env.winterPassEnabled && viewer && snapshot.me?.isPlayer && snapshot.winterBoard &&
      snapshot.season.routeVersion === LARGE_SEASON_ROUTE.version && ownPosition >= 81
      ? withHardTimeout(readWinterPass(db(), seasonId, viewer.profileId), 2500).catch(() => undefined)
      : undefined,
  ]);
  let pending = snapshot.pending;
  if (secondChanceRows) {
    const activeSecondChance = toPendingChoice(secondChanceRows[0] ?? null);
    if (activeSecondChance || pending?.kind === 'second_chance') pending = activeSecondChance;
  }
  let players = snapshot.players;
  if (viewer && ownEffects) {
    const effects = toEffectRows(ownEffects).get(viewer.profileId) ?? [];
    players = players.map((player) => player.profileId === viewer.profileId ? { ...player, effects } : player);
  }
  return {
    ...snapshot,
    players,
    pending,
    myWinterArrival: myWinterArrival ?? { kind: 'unavailable', chapter: 2 },
    myWinterPass,
    ...(promotionsEnabled ? { myPromotionOffers: offers } : {}),
    ...(tacticalInventoryEnabled ? { tacticalInventories } : {}),
    ...(ownTacticals ? { tacticalState } : {}),
  };
});

/** Keep the current viewer's committed answers fresh on Predictions and Matches only. */
export async function loadCurrentPredictionSnapshot(): Promise<SeasonSnapshot> {
  const snapshot = await loadSeasonSnapshot();
  if (snapshot.demo || snapshot.degraded || !snapshot.matchday || !snapshot.me || snapshot.questions.length === 0) {
    return snapshot;
  }
  const viewer = await getCachedViewer();
  if (!viewer || viewer.profileId !== snapshot.me.profileId) return snapshot;

  // The RSC route may hold a board cache separate from the server action.
  // Read only this viewer's answer rows; don't bypass or refresh the full board.
  const rows = await withHardTimeout(db()<OwnPredictionChoice[]>`
    select a.question_id, a.choice
      from public.questions q
      join public.answers a on a.question_id = q.id and a.profile_id = ${viewer.profileId}::uuid
     where q.matchday_id = ${snapshot.matchday.id}::uuid
  `, 2500).catch(() => undefined);
  return rows ? { ...snapshot, ...projectOwnPredictionChoices(snapshot.questions, snapshot.matches, rows) } : snapshot;
}

async function loadCachedBoardSnapshot(viewer: SeasonViewer): Promise<SeasonSnapshot> {
  const key = viewer?.profileId ?? '__anon__';
  const now = Date.now();
  const hit = snapshotCache.get(key);
  if (hit && now - hit.at < SNAPSHOT_TTL_MS) return hit.value;

  const loadPromise = loadSeasonSnapshotUncachedForViewer(viewer)
    .then(async (value) => {
      if (!value.degraded && value.winterBoard && serverEnv().winterCosmeticsEnabled) {
        const [equipped, publicCosmetics, myEquipment] = await Promise.all([
          withHardTimeout(listEquippedWinterAuras(db(), value.season.id), 2500).catch(() => undefined),
          withHardTimeout(loadWinterPublicCosmeticsForSeason(db(), value.season.id), 2500).catch(() => undefined),
          viewer ? withHardTimeout(loadWinterCosmeticSnapshot(db(), viewer.profileId), 2500).catch(() => undefined) : Promise.resolve(undefined),
        ]);
        if (equipped) value = { ...value, equippedWinterAuraIds: equipped };
        if (publicCosmetics && publicCosmetics.size > 0) {
          value = {
            ...value,
            players: value.players.map((player) => {
              const loadout = publicCosmetics.get(player.profileId);
              return loadout ? { ...player, winterCosmetics: loadout } : player;
            }),
          };
        }
        if (myEquipment) value = { ...value, myWinterEquipment: myEquipment };
      }
      if (!value.degraded && value.winterBoard && viewer && serverEnv().winterTrialsEnabled) {
        const discoveries = await withHardTimeout(loadTrialDiscoveries(db(), viewer.profileId), 2500)
          .catch(() => undefined);
        if (discoveries) value = { ...value, winterTrialDiscoveries: discoveries };
      }
      // Do not repopulate an invalidated entry after a roll or claim committed.
      if (snapshotCache.get(key)?.value === loadPromise) {
        snapshotCache.set(key, { at: Date.now(), value: Promise.resolve(value) });
      }
      return value;
    })
    .catch((err) => {
      if (snapshotCache.get(key)?.value !== loadPromise) return degradedFallback(viewer);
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
}

async function loadFromDatabase(viewer: SeasonViewer): Promise<SeasonSnapshot> {
  const sql = db();

  const [seasonRows, effectRows] = await Promise.all([
    sql<Array<SeasonRow & { route_version: string | null }>>`
      select id, slug, title, status, starts_on::text as starts_on, ends_on::text as ends_on,
             to_jsonb(s)->>'route_version' as route_version
      from seasons s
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
  ]);

  const season = seasonRows[0];
  if (!season) {
    // База подключена, но сезон ещё не засижен — честно остаёмся на демо.
    return buildDemoSnapshot();
  }

  const todayGameDate = gameDateOf(new Date());

  const [cellRows, playerRows, matchdayRows, winterBoard] = await Promise.all([
    sql<CellRow[]>`
      select idx, kind, mechanic_code
        from cells
       where season_id = ${season.id}
         and idx between ${LEGACY_ROUTE.firstCell} and ${LEGACY_ROUTE.lastCell}
       order by idx
    `,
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
    season.route_version === LARGE_SEASON_ROUTE.version
      ? loadVisibleWinterBoard(sql, season.id)
      : Promise.resolve(undefined),
  ]);

  const matchday = matchdayRows[0] ?? null;
  const viewerId = viewer?.profileId ?? null;
  const routeVersion = season.route_version === LARGE_SEASON_ROUTE.version ? LARGE_SEASON_ROUTE.version : undefined;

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
          order by m.kickoff_utc, m.id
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
  if (process.env.ART12_SECRET_WISH_ENABLED==='true') {
    const equipment=await readChristmasEquipment(sql,players.map(player=>player.profileId));
    for (const player of players) player.christmasEquipment=equipment.get(player.profileId);
  }
  const cells = maskSecretCells(chapterOneCells(toCellViews(cellRows)), players);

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
    season: {
      ...toSeasonView(season),
      routeVersion,
    },
    winterBoard,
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
      order by m.kickoff_utc, m.id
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
