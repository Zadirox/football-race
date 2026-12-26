/**
 * Слой футбольных данных: общий оркестратор синка.
 *
 * Вход: cron-эндпоинты (ручной/расписание).
 * Выход: актуальные матчи/матчдэи/вопросы в БД + sync_runs.
 * Важно: не бросать 500 наружу — нормализовать ответы и логировать ошибки.
 */

import { db } from '@/lib/db';
import { hasDatabase, serverEnv } from '@/lib/env';
import { fetchFixtures, fetchFootballDataMatch } from '@/lib/data/footballData';
import { enrichSstatsMatchesWithStats, fetchSstatsFixtures, fetchSstatsGameDetail, fetchSstatsUnlFixtures } from '@/lib/data/sstats';
import { normalizeMatch, normalizeMatches, type NormalizedMatch } from '@/lib/data/normalize';
import { generateMatchQuestions, questionFor } from '@/lib/data/questions';
import { teamNameRu } from '@/lib/data/team-names';
import { canonicalMatchKey, evaluateFuzzyMatchPair, normalizeMatchTeamName } from '@/lib/data/match-identity';
import { syncWindow } from '@/lib/data/sync-window';
import { isAppError } from '@/lib/errors';
import { grantPacksForResolvedMatchday } from '@/lib/repo/cards-grants';
import { evaluateCoachContractsForMatchday } from '@/lib/repo/coach-contracts';
import { ingestMatchdayPredictionsAndAccuracy, markTriumphMatchdayIngestJobDone } from '@/lib/repo/triumph-achievements';
import { ingestNewYearMatchdayExactScores } from '@/lib/repo/new-year-2027';
import { syncResolvedMatchdayAchievementMetrics } from '@/lib/repo/achievements';
import { CLUB_COMPETITIONS, CLUB_COMPETITION_BY_LEAGUE_CODE, isClubMatchAllowedForCompetition, isWhitelistedClubMatch } from '@/lib/data/club-phase';
import {
  allMatchesFinal,
  nextMatchdayStatus,
  type DayMatch,
  type MatchdayStatus,
  type MatchStatus,
} from '@/lib/game/matchday-lifecycle';
import { gameDateOf, gameDayWindow, type GameDate } from '@/lib/time';

export type SyncReason =
  | 'CONFIG_MISSING'
  | 'PROVIDER_NOT_CONFIGURED'
  | 'NO_ACTIVE_SEASON'
  | 'SYNC_QUOTA_EXCEEDED'
  | 'SYNC_PROVIDER_DOWN'
  | 'SYNC_ALREADY_RUNNING';

export type SyncFixturesReport = {
  ok: boolean;
  reason: SyncReason | null;
  fetched: number;
  kept: number;
  matches: number;
  matchdays: number;
  questions: number;
  durationMs: number;
  httpStatus: number | null;
  error: string | null;
};

export type SyncMode = 'full' | 'live';

export type SyncFixturesOptions = {
  now?: Date;
  /** Окно дат (YYYY-MM-DD), перекрывает авто-окно. */
  window?: { from: GameDate; to: GameDate };
  /** Лимит времени sync в мс (для cron/прокси). По умолчанию 80с. */
  budgetMs?: number;
  /** live: только in-scope started/live/soon матчи (быстро, для 1-2 мин cron). full: полный sync. */
  mode?: SyncMode;
};

export type AdvanceReport = {
  ok: boolean;
  checked: number;
  changed: number;
  resolved: number;
  errors: string[];
};

type SyncRunEntry = {
  endpoint: string;
  status: 'ok' | 'skipped' | 'error';
  httpStatus: number | null;
  durationMs: number;
  requestsUsed: number;
  error: string | null;
  provider?: string;
};

async function logSyncRun(entry: SyncRunEntry): Promise<void> {
  try {
    await db()`
      insert into sync_runs (provider, endpoint, status, http_status, duration_ms, requests_used, error)
      values (
        ${entry.provider ?? 'multi'},
        ${entry.endpoint},
        ${entry.status},
        ${entry.httpStatus},
        ${entry.durationMs},
        ${entry.requestsUsed},
        ${entry.error}
      )
    `;
  } catch (error) {
    // Лог не должен ломать sync: ошибка в логах, данные от этого не теряются.
    console.error('Не удалось записать sync_runs:', error);
  }
}

function mergeMatches(groups: NormalizedMatch[][]): NormalizedMatch[] {
  // Last write wins by provider:externalId; callers should push lower-priority groups first.
  const map = new Map<string, NormalizedMatch>();
  for (const group of groups) {
    for (const match of group) {
      map.set(`${match.provider}:${match.externalId}`, match);
    }
  }
  return [...map.values()].sort((a, b) => a.kickoffUtc.getTime() - b.kickoffUtc.getTime());
}

function getRawTeamNames(raw: unknown): { home: string[]; away: string[] } {
  const r = raw as any;
  const home = [r?.homeTeam?.name, r?.homeTeam?.shortName].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  const away = [r?.awayTeam?.name, r?.awayTeam?.shortName].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  return { home, away };
}

function clubMatchInWhitelistScope(match: NormalizedMatch): boolean {
  const rawNames = getRawTeamNames(match.raw);
  const homeCandidates = [match.homeName, ...rawNames.home];
  const awayCandidates = [match.awayName, ...rawNames.away];
  for (const h of homeCandidates) {
    for (const a of awayCandidates) {
      if (isClubMatchAllowedForCompetition(h, a, match.leagueCode)) return true;
    }
  }
  return false;
}

function isQuotaError(error: unknown): boolean {
  if (isAppError(error) && error.code === 'SYNC_QUOTA_EXCEEDED') return true;
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('quota') || msg.includes('429');
}

export async function syncFixtures(options: SyncFixturesOptions = {}): Promise<SyncFixturesReport> {
  const now = options.now ?? new Date();
  const startedAt = Date.now();
  const mode: SyncMode = options.mode ?? 'full';
  const isLiveMode = mode === 'live';
  const endpoint = isLiveMode ? 'sync-live' : 'sync-fixtures';
  const budgetMs = Math.max(10_000, Math.min(options.budgetMs ?? (isLiveMode ? 20_000 : 80_000), 120_000));
  const deadlineMs = startedAt + budgetMs;
  // Резерв под DB/advance, чтобы sync успел завершить запись.
  const dbReserveMs = isLiveMode ? 2_000 : 5_000;
  const processingDeadlineMs = deadlineMs - dbReserveMs;
  const env = serverEnv();
  const window = options.window ?? syncWindow(now);

  const empty = {
    fetched: 0,
    kept: 0,
    matches: 0,
    matchdays: 0,
    questions: 0,
    httpStatus: null as number | null,
    error: null as string | null,
  };

  const finish = (reason: SyncReason | null, extra: Partial<SyncFixturesReport> = {}): SyncFixturesReport => {
    return {
      ...empty,
      ok: reason === null,
      reason,
      durationMs: Date.now() - startedAt,
      ...extra,
    };
  };

  if (!hasDatabase()) return finish('CONFIG_MISSING');

  const hasFootballData = Boolean(env.footballDataToken);
  let fdQuotaExhausted = false;

  const sql = db();

  const SYNC_LOCK_KEY_SHARED = 918273645;
  // HOTFIX 047.3: fixtures and live must not run in parallel (both mutate matches/questions).
  // Lock is taken inside the mutation transaction (pg_try_advisory_xact_lock) on the tx connection:
  // one physical DB session for the protected section, auto-release on commit/rollback, pooler-safe.
  const syncLockKey = SYNC_LOCK_KEY_SHARED;
  let syncLockSkipped = false;
  const errors: string[] = [];

  const [season] = await sql<{ id: string }[]>`
    select id from seasons where status = 'active' order by starts_on desc limit 1
  `;
  if (!season) {
    await logSyncRun({
      endpoint,
      status: 'skipped',
      httpStatus: null,
      durationMs: Date.now() - startedAt,
      requestsUsed: 0,
      error: 'Нет активного сезона',
      provider: 'multi',
    });
    return finish('NO_ACTIVE_SEASON');
  }

  let fetchedTotal = 0;
  let requestsUsed = 0;
  let httpStatus: number | null = null;
  const fdGroups: NormalizedMatch[][] = [];
  const sstatsGroups: NormalizedMatch[][] = [];
  let unlMatches: NormalizedMatch[] = [];
  let tListMs = 0;
  let tEnrichMs = 0;
  let tDbStartMs = 0;

  // 1) UNL (national contour, sstats) — как раньше. В live mode пропускаем: дорого/флейки, live in-scope дотянет targeted refresh.
  if (!isLiveMode) {
  try {
    if (!env.sstatsEnabled) {
      errors.push('Лига Наций: источник sstats отключён (SSTATS_ENABLED=false)');
    } else {
      const remainingMs = processingDeadlineMs - Date.now();
      if (remainingMs > 6_000) {
        const listTimeoutMs = Math.min(10_000, Math.max(3_000, remainingMs - 2_000));
        const unl = await fetchSstatsUnlFixtures({
          from: window.from,
          to: window.to,
          apiKey: env.sstatsApiKey,
          timeoutMs: listTimeoutMs,
        });
        fetchedTotal += unl.fetched;
        requestsUsed += unl.requestsUsed;
        if (httpStatus === null) httpStatus = unl.httpStatus;
        unlMatches = unl.matches;

        // Попытка переиспользовать уже сохранённую статистику (по external_id/матчу) из БД.
        try {
          const extIds = unl.matches.map((m) => m.externalId);
          const existing = extIds.length
            ? await sql<{ provider: string; external_id: string; home_name: string; away_name: string; kickoff_utc: Date; stats: any }[]>`
                select provider, external_id, home_name, away_name, kickoff_utc,
                  jsonb_build_object(
                    'cornersHome', corners_home, 'cornersAway', corners_away,
                    'yellowCardsHome', yellow_cards_home, 'yellowCardsAway', yellow_cards_away,
                    'redCardsHome', red_cards_home, 'redCardsAway', red_cards_away,
                    'possessionHome', possession_home, 'possessionAway', possession_away,
                    'shotsOnTargetHome', shots_on_target_home, 'shotsOnTargetAway', shots_on_target_away
                  ) as stats
                from matches
                where provider = 'sstats' and external_id = any(${sql(extIds)})
              `
            : [];
          const hasAny = (s: any) => s && Object.values(s).some((v) => v !== null && v !== undefined);
          const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, ' ').trim();
          for (let i = 0; i < unl.matches.length; i++) {
            const m = unl.matches[i]!;
            const byId = existing.find((e) => e.provider === 'sstats' && e.external_id === m.externalId);
            const byMatch = existing.find((e) => {
              const dt = Math.abs(new Date(e.kickoff_utc).getTime() - m.kickoffUtc.getTime());
              if (dt > 6 * 60 * 60 * 1000) return false;
              const hn = norm(e.home_name), an = norm(e.away_name), ih = norm(m.homeName), ia = norm(m.awayName);
              return (hn === ih && an === ia) || ((hn.includes(ih) || ih.includes(hn)) && (an.includes(ia) || ia.includes(an)));
            });
            const found = (byId && hasAny(byId.stats)) ? byId : (byMatch && hasAny(byMatch.stats)) ? byMatch : null;
            if (found) {
              unl.matches[i] = { ...m, stats: { ...m.stats, ...(found.stats as any) } };
            }
          }
        } catch {
          // Не критично: просто без переиспользования статистики.
        }

        tListMs = Date.now() - startedAt;
        const enrichable = unl.matches.filter(
          (m) => m.status !== 'NS' && m.status !== 'PST' && m.status !== 'CANC' && !Object.values(m.stats).some((v) => v !== null),
        ).length;
        const tEnrichStart = Date.now();
        const enriched = await enrichSstatsMatchesWithStats({
          matches: unl.matches,
          apiKey: env.sstatsApiKey,
          concurrency: 3,
          maxDetails: Math.min(20, Math.max(4, enrichable)),
          deadlineMs: processingDeadlineMs,
        });
        tEnrichMs = Date.now() - tEnrichStart;
        requestsUsed += enriched.requestsUsed;
        unlMatches = enriched.matches;
        sstatsGroups.push(unlMatches);
      } else {
        errors.push('Лига Наций: недостаточно бюджета на fetch');
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка получения Лиги Наций';
    errors.push(`Лига Наций: ${message}`);
  }
  }

  // 2) football-data listing: in live mode PRIMARY live-score source (A tactic).
  // One request per run, matched to in-scope matchday matches by team names.
  let fdListedMatches: NormalizedMatch[] = [];
  if (hasFootballData && !fdQuotaExhausted && Date.now() < processingDeadlineMs - 4_000) {
    try {
      const fixtures = await fetchFixtures({ token: env.footballDataToken!, from: window.from, to: window.to });
      fetchedTotal += fixtures.matches.length;
      requestsUsed += fixtures.requestsUsed;
      httpStatus = fixtures.httpStatus;
      fdListedMatches = normalizeMatches(fixtures.matches);
      fdGroups.push(fdListedMatches);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'football-data fetch error';
      errors.push(message);
      if (isQuotaError(error)) {
        fdQuotaExhausted = true;
      }
    }
  } else if (hasFootballData && !fdQuotaExhausted) {
    errors.push('football-data: недостаточно бюджета на fetch');
  }

  const normTeamKey = (s: string) => teamNameRu(s).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, ' ').trim();
  const sameTeamLoose = (a: string, b: string) => a === b || a.includes(b) || b.includes(a);
  const fdApiFixtureCache = new Map<string, NormalizedMatch[] | null>();
  const findSstatsFallback = async (
    row: {
      external_id: string; league_code: string; league_title: string;
      home_name: string; home_logo: string | null; away_name: string; away_logo: string | null;
      kickoff_utc: Date; status: string; minute: number | null;
      home_score: number | null; away_score: number | null; ht_home_score: number | null; ht_away_score: number | null;
      corners_home: number | null; corners_away: number | null; yellow_cards_home: number | null; yellow_cards_away: number | null;
      red_cards_home: number | null; red_cards_away: number | null; possession_home: number | null; possession_away: number | null;
      shots_on_target_home: number | null; shots_on_target_away: number | null;
    },
    target: { provider: 'football-data' | 'sstats'; externalId: string },
    opts?: { timeoutMs?: number },
  ): Promise<NormalizedMatch[]> => {
    if (!env.sstatsEnabled) return [];
    const timeoutMs = Math.max(2_000, Math.min(opts?.timeoutMs ?? 8_000, 12_000));
    const mh = normTeamKey(row.home_name);
    const ma = normTeamKey(row.away_name);
    const from = new Date(row.kickoff_utc.getTime() - 6 * 60 * 60 * 1000);
    const to = new Date(row.kickoff_utc.getTime() + 6 * 60 * 60 * 1000);
    const candidates = await sql<{
      external_id: string; home_name: string; away_name: string; kickoff_utc: Date; status: string; minute: number | null;
      home_score: number | null; away_score: number | null; ht_home_score: number | null; ht_away_score: number | null;
      corners_home: number | null; corners_away: number | null; yellow_cards_home: number | null; yellow_cards_away: number | null;
      red_cards_home: number | null; red_cards_away: number | null; possession_home: number | null; possession_away: number | null;
      shots_on_target_home: number | null; shots_on_target_away: number | null;
    }[]>`
      select external_id, home_name, away_name, kickoff_utc, status, minute, home_score, away_score, ht_home_score, ht_away_score,
             corners_home, corners_away, yellow_cards_home, yellow_cards_away, red_cards_home, red_cards_away,
             possession_home, possession_away, shots_on_target_home, shots_on_target_away
      from matches
      where provider = 'sstats'
        and kickoff_utc >= ${from.toISOString()}::timestamptz
        and kickoff_utc <= ${to.toISOString()}::timestamptz
      limit 40
    `;
    const cand = candidates.find((c) => {
      const ch = normTeamKey(c.home_name);
      const ca = normTeamKey(c.away_name);
      return sameTeamLoose(ch, mh) && sameTeamLoose(ca, ma);
    });
    if (!cand) return [];
    try {
      const detail = await fetchSstatsGameDetail({ id: cand.external_id, apiKey: env.sstatsApiKey, timeoutMs });
      requestsUsed += 1;
      const core = detail.core;
      const stats = {
        cornersHome: detail.stats.cornersHome ?? cand.corners_home,
        cornersAway: detail.stats.cornersAway ?? cand.corners_away,
        yellowCardsHome: detail.stats.yellowCardsHome ?? cand.yellow_cards_home,
        yellowCardsAway: detail.stats.yellowCardsAway ?? cand.yellow_cards_away,
        redCardsHome: detail.stats.redCardsHome ?? cand.red_cards_home,
        redCardsAway: detail.stats.redCardsAway ?? cand.red_cards_away,
        possessionHome: detail.stats.possessionHome ?? cand.possession_home,
        possessionAway: detail.stats.possessionAway ?? cand.possession_away,
        shotsOnTargetHome: detail.stats.shotsOnTargetHome ?? cand.shots_on_target_home,
        shotsOnTargetAway: detail.stats.shotsOnTargetAway ?? cand.shots_on_target_away,
      };
      const base = {
        leagueCode: row.league_code,
        leagueTitle: row.league_title,
        homeName: row.home_name,
        homeLogo: row.home_logo,
        awayName: row.away_name,
        awayLogo: row.away_logo,
        kickoffUtc: new Date(row.kickoff_utc),
        status: (core?.status ?? cand.status) as NormalizedMatch['status'],
        minute: core?.minute ?? cand.minute,
        homeScore: core?.homeScore ?? cand.home_score,
        awayScore: core?.awayScore ?? cand.away_score,
        htHomeScore: core?.htHomeScore ?? cand.ht_home_score,
        htAwayScore: core?.htAwayScore ?? cand.ht_away_score,
        stats,
        raw: { refresh: 'sstats-fallback', fdExternalId: row.external_id, sstatsExternalId: cand.external_id, at: now.toISOString() },
      };
      const out: NormalizedMatch[] = [];
      out.push({ provider: target.provider, externalId: target.externalId, ...base });
      if (!(target.provider === 'sstats' && target.externalId === cand.external_id)) {
        out.push({ provider: 'sstats', externalId: cand.external_id, ...base });
      }
      return out;
    } catch {
      return [];
    }
  };

  const findFootballDataFallback = async (
    row: {
      external_id: string; league_code: string; league_title: string;
      home_name: string; away_name: string; kickoff_utc: Date;
    },
    target: { provider: 'football-data' | 'sstats'; externalId: string },
    opts?: { timeoutMs?: number; deadlineMs?: number },
  ): Promise<NormalizedMatch[]> => {
    if (!hasFootballData || fdQuotaExhausted) return [];
    const deadlineMs = opts?.deadlineMs ?? processingDeadlineMs;
    if (Date.now() >= deadlineMs - 2_500) return [];
    const mh = normTeamKey(row.home_name);
    const ma = normTeamKey(row.away_name);
    const from = new Date(row.kickoff_utc.getTime() - 6 * 60 * 60 * 1000);
    const to = new Date(row.kickoff_utc.getTime() + 6 * 60 * 60 * 1000);

    const buildOut = (nm: NormalizedMatch, fdExternalId: string, refresh: string): NormalizedMatch[] => {
      const out: NormalizedMatch[] = [nm];
      if (!(target.provider === nm.provider && target.externalId === nm.externalId)) {
        out.push({ ...nm, provider: target.provider, externalId: target.externalId, raw: { refresh, fdExternalId, target: target.externalId, at: now.toISOString() } });
      }
      return out;
    };

    try {
      const candidates = await sql<{ external_id: string; home_name: string; away_name: string }[]>`
        select external_id, home_name, away_name
        from matches
        where provider = 'football-data'
          and kickoff_utc >= ${from.toISOString()}::timestamptz
          and kickoff_utc <= ${to.toISOString()}::timestamptz
        limit 40
      `;
      const cand = candidates.find((c) => sameTeamLoose(normTeamKey(c.home_name), mh) && sameTeamLoose(normTeamKey(c.away_name), ma));
      if (cand) {
        if (Date.now() >= deadlineMs - 2_000) return [];
        const remaining = Math.max(2_000, deadlineMs - Date.now() - 1_000);
        const fd = await fetchFootballDataMatch({ token: env.footballDataToken!, matchId: cand.external_id, timeoutMs: Math.min(8_000, remaining) });
        requestsUsed += fd.requestsUsed;
        if (fd.httpStatus) httpStatus = fd.httpStatus;
        if (!fd.match) return [];
        const nm = normalizeMatch(fd.match);
        if (!nm) return [];
        return buildOut(nm, cand.external_id, 'fd-fallback');
      }

      // C/variant-3: no FD row in DB — bounded direct API lookup by date window.
      if (Date.now() >= deadlineMs - 2_500) return [];
      const dayFromDate = new Date(row.kickoff_utc.getTime() - 24 * 60 * 60 * 1000);
      const dayToDate = new Date(row.kickoff_utc.getTime() + 24 * 60 * 60 * 1000);
      const fromDay = dayFromDate.toISOString().slice(0, 10);
      const toDay = dayToDate.toISOString().slice(0, 10);
      const cacheKey = `${fromDay}:${toDay}`;
      let apiMatches = fdApiFixtureCache.get(cacheKey);
      if (apiMatches === undefined) {
        try {
          const remaining = Math.max(2_000, deadlineMs - Date.now() - 1_500);
          const fixtures = await fetchFixtures({ token: env.footballDataToken!, from: fromDay, to: toDay, timeoutMs: Math.min(8_000, remaining) });
          requestsUsed += fixtures.requestsUsed;
          fetchedTotal += fixtures.matches.length;
          if (fixtures.httpStatus) httpStatus = fixtures.httpStatus;
          apiMatches = normalizeMatches(fixtures.matches);
          fdApiFixtureCache.set(cacheKey, apiMatches);
        } catch (error) {
          if (isQuotaError(error)) fdQuotaExhausted = true;
          fdApiFixtureCache.set(cacheKey, null);
          return [];
        }
      }
      if (!apiMatches || apiMatches.length === 0) return [];

      const targetTime = row.kickoff_utc.getTime();
      const apiCand = apiMatches.find((m) => {
        if (Math.abs(m.kickoffUtc.getTime() - targetTime) > 3 * 60 * 60 * 1000) return false;
        return sameTeamLoose(normTeamKey(m.homeName), mh) && sameTeamLoose(normTeamKey(m.awayName), ma);
      });
      if (!apiCand) return [];
      return buildOut(apiCand, apiCand.externalId, 'fd-fallback-api');
    } catch (error) {
      if (isQuotaError(error)) fdQuotaExhausted = true;
      return [];
    }
  };

  const quickUpdateInScopeMatch = async (nm: NormalizedMatch) => {
    try {
      await sql`
        update matches set
          status = ${nm.status},
          minute = coalesce(${nm.minute ?? null}, minute),
          home_score = ${nm.homeScore ?? null},
          away_score = ${nm.awayScore ?? null},
          ht_home_score = ${nm.htHomeScore ?? null},
          ht_away_score = ${nm.htAwayScore ?? null},
          corners_home = coalesce(${nm.stats.cornersHome ?? null}, corners_home),
          corners_away = coalesce(${nm.stats.cornersAway ?? null}, corners_away),
          yellow_cards_home = coalesce(${nm.stats.yellowCardsHome ?? null}, yellow_cards_home),
          yellow_cards_away = coalesce(${nm.stats.yellowCardsAway ?? null}, yellow_cards_away),
          red_cards_home = coalesce(${nm.stats.redCardsHome ?? null}, red_cards_home),
          red_cards_away = coalesce(${nm.stats.redCardsAway ?? null}, red_cards_away),
          possession_home = coalesce(${nm.stats.possessionHome ?? null}, possession_home),
          possession_away = coalesce(${nm.stats.possessionAway ?? null}, possession_away),
          shots_on_target_home = coalesce(${nm.stats.shotsOnTargetHome ?? null}, shots_on_target_home),
          shots_on_target_away = coalesce(${nm.stats.shotsOnTargetAway ?? null}, shots_on_target_away),
          updated_at = now()
        where provider = ${nm.provider} and external_id = ${nm.externalId}
      `;
    } catch { /* best-effort live update */ }
  };

  // 2.4) Live mode (A tactic): primary live score from FD listing - one request, no sstats dependency.
  if (isLiveMode && fdListedMatches.length > 0) {
    try {
      const liveScopeRows = await sql<{
        provider: string; external_id: string; league_code: string; league_title: string;
        home_name: string; home_logo: string | null; away_name: string; away_logo: string | null;
        kickoff_utc: Date; status: string; minute: number | null;
        home_score: number | null; away_score: number | null; ht_home_score: number | null; ht_away_score: number | null;
        corners_home: number | null; corners_away: number | null; yellow_cards_home: number | null; yellow_cards_away: number | null;
        red_cards_home: number | null; red_cards_away: number | null; possession_home: number | null; possession_away: number | null;
        shots_on_target_home: number | null; shots_on_target_away: number | null;
      }[]>`
        select m.provider, m.external_id, m.league_code, m.league_title,
               m.home_name, m.home_logo, m.away_name, m.away_logo,
               m.kickoff_utc, m.status, m.minute,
               m.home_score, m.away_score, m.ht_home_score, m.ht_away_score,
               m.corners_home, m.corners_away, m.yellow_cards_home, m.yellow_cards_away,
               m.red_cards_home, m.red_cards_away, m.possession_home, m.possession_away,
               m.shots_on_target_home, m.shots_on_target_away
        from matchday_matches mm
        join matchdays md on md.id = mm.matchday_id
        join matches m on m.id = mm.match_id
        where md.season_id = ${season.id}
          and md.game_date >= ${window.from}::date
          and md.game_date <= ${window.to}::date
          and mm.in_scope = true
          and m.status not in ('FT','PST','CANC','ABD')
          and m.kickoff_utc <= now() + interval '15 minutes'
        order by case when m.status in ('LIVE','HT') then 0 else 1 end, m.kickoff_utc asc
        limit 30
      `;
      for (const row of liveScopeRows) {
        if (Date.now() >= processingDeadlineMs - 6_000) break;
        const mh = normTeamKey(row.home_name);
        const ma = normTeamKey(row.away_name);
        const targetTime = new Date(row.kickoff_utc).getTime();
        const fd = fdListedMatches.find((m) => {
          if (Math.abs(m.kickoffUtc.getTime() - targetTime) > 3 * 60 * 60 * 1000) return false;
          return sameTeamLoose(normTeamKey(m.homeName), mh) && sameTeamLoose(normTeamKey(m.awayName), ma);
        });
        if (!fd) continue;
        const nm: NormalizedMatch = {
          ...fd,
          provider: row.provider as NormalizedMatch['provider'],
          externalId: row.external_id,
          leagueCode: row.league_code,
          leagueTitle: row.league_title,
          homeName: row.home_name,
          homeLogo: row.home_logo,
          awayName: row.away_name,
          awayLogo: row.away_logo,
          kickoffUtc: new Date(row.kickoff_utc),
          status: fd.status,
          minute: fd.minute,
          homeScore: fd.homeScore,
          awayScore: fd.awayScore,
          htHomeScore: fd.htHomeScore,
          htAwayScore: fd.htAwayScore,
          raw: { refresh: 'fd-live-primary', fdExternalId: fd.externalId, at: now.toISOString() },
        };
        await quickUpdateInScopeMatch(nm);
        fdGroups.push([fd]);
        sstatsGroups.push([nm]);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`fd-live-primary: ${message}`);
    }
  }

  // 2.5) Early targeted refresh for in-scope live/started matches — must run before slow club comp loop.
  try {
    const liveRows = await sql<{
      provider: string; external_id: string; league_code: string; league_title: string;
      home_name: string; home_logo: string | null; away_name: string; away_logo: string | null;
      kickoff_utc: Date; status: string; minute: number | null;
      home_score: number | null; away_score: number | null; ht_home_score: number | null; ht_away_score: number | null;
      corners_home: number | null; corners_away: number | null; yellow_cards_home: number | null; yellow_cards_away: number | null;
      red_cards_home: number | null; red_cards_away: number | null; possession_home: number | null; possession_away: number | null;
      shots_on_target_home: number | null; shots_on_target_away: number | null;
    }[]>`
      select m.provider, m.external_id, m.league_code, m.league_title,
             m.home_name, m.home_logo, m.away_name, m.away_logo,
             m.kickoff_utc, m.status, m.minute,
             m.home_score, m.away_score, m.ht_home_score, m.ht_away_score,
             m.corners_home, m.corners_away, m.yellow_cards_home, m.yellow_cards_away,
             m.red_cards_home, m.red_cards_away, m.possession_home, m.possession_away,
             m.shots_on_target_home, m.shots_on_target_away
      from matchday_matches mm
      join matchdays md on md.id = mm.matchday_id
      join matches m on m.id = mm.match_id
      where md.season_id = ${season.id}
        and md.game_date >= ${window.from}::date
        and md.game_date <= ${window.to}::date
        and mm.in_scope = true
        and m.status not in ('FT','PST','CANC','ABD')
        and m.kickoff_utc <= now() + interval '15 minutes'
      order by case when m.status in ('LIVE','HT') then 0 else 1 end, m.kickoff_utc asc
      limit ${isLiveMode ? 16 : 8}
    `;
    let earlyBudget = isLiveMode ? 4 : 4;
    let earlySlowFails = 0;
    for (const row of liveRows) {
      if (earlyBudget <= 0) break;
      if (Date.now() >= processingDeadlineMs - (isLiveMode ? 10_000 : 8_000)) break;
      if (earlySlowFails >= 2 && Date.now() >= processingDeadlineMs - 14_000) break;
      const matchStartedAt = Date.now();
      try {
        if (row.provider === 'football-data' && hasFootballData && !fdQuotaExhausted) {
          earlyBudget -= 1;
          const fd = await fetchFootballDataMatch({ token: env.footballDataToken!, matchId: row.external_id });
          requestsUsed += fd.requestsUsed;
          fetchedTotal += 1;
          if (fd.httpStatus) httpStatus = fd.httpStatus;
          if (fd.match) {
            const nm = normalizeMatch(fd.match);
            if (nm) {
              fdGroups.push([nm]);
              await quickUpdateInScopeMatch(nm);
              if (nm.status !== 'NS' && nm.status !== 'PST' && nm.status !== 'CANC' && Date.now() < processingDeadlineMs - 3_000) {
                const extras = await findSstatsFallback(row, { provider: 'football-data', externalId: row.external_id }, { timeoutMs: isLiveMode ? 4_000 : 8_000 }).catch(() => [] as NormalizedMatch[]);
                const sstatsNm = extras.find((x) => x.provider === 'sstats');
                if (sstatsNm) { sstatsGroups.push([sstatsNm]); await quickUpdateInScopeMatch(sstatsNm); }
              }
            }
          }
        } else if (row.provider === 'football-data' && hasFootballData && fdQuotaExhausted && env.sstatsEnabled) {
          earlyBudget -= 1;
          const fbs = await findSstatsFallback(row, { provider: 'football-data', externalId: row.external_id }, { timeoutMs: isLiveMode ? 4_000 : 8_000 }).catch(() => [] as NormalizedMatch[]);
          if (fbs.length) {
            for (const fb of fbs) {
              if (fb.provider === 'football-data') fdGroups.push([fb]);
              else sstatsGroups.push([fb]);
              if (fb.provider === row.provider && fb.externalId === row.external_id) await quickUpdateInScopeMatch(fb);
            }
            errors.push(`early-refresh/fd-quota-fallback/${row.external_id}: used sstats same-game`);
          }
        } else if (row.provider === 'sstats' && env.sstatsEnabled) {
          earlyBudget -= 1;
          requestsUsed += 1;
          let detail;
          const sstatsTimeoutMs = isLiveMode ? 4_000 : 8_000;
          try {
            detail = await fetchSstatsGameDetail({ id: row.external_id, apiKey: env.sstatsApiKey, timeoutMs: sstatsTimeoutMs });
          } catch (e) {
            const canFallbackFd = hasFootballData && !fdQuotaExhausted && Date.now() < processingDeadlineMs - 3_000;
            if (!canFallbackFd && Date.now() < processingDeadlineMs - 2_000) {
              requestsUsed += 1;
              detail = await fetchSstatsGameDetail({ id: row.external_id, apiKey: env.sstatsApiKey, timeoutMs: sstatsTimeoutMs * 2 });
            } else {
              throw e;
            }
          }
          const core = detail.core;
          const nm: NormalizedMatch = {
            provider: 'sstats',
            externalId: row.external_id,
            leagueCode: row.league_code,
            leagueTitle: row.league_title,
            homeName: row.home_name,
            homeLogo: row.home_logo,
            awayName: row.away_name,
            awayLogo: row.away_logo,
            kickoffUtc: new Date(row.kickoff_utc),
            status: (core?.status ?? row.status) as NormalizedMatch['status'],
            minute: core?.minute ?? row.minute,
            homeScore: core?.homeScore ?? row.home_score,
            awayScore: core?.awayScore ?? row.away_score,
            htHomeScore: core?.htHomeScore ?? row.ht_home_score,
            htAwayScore: core?.htAwayScore ?? row.ht_away_score,
            stats: {
              cornersHome: detail.stats.cornersHome ?? row.corners_home,
              cornersAway: detail.stats.cornersAway ?? row.corners_away,
              yellowCardsHome: detail.stats.yellowCardsHome ?? row.yellow_cards_home,
              yellowCardsAway: detail.stats.yellowCardsAway ?? row.yellow_cards_away,
              redCardsHome: detail.stats.redCardsHome ?? row.red_cards_home,
              redCardsAway: detail.stats.redCardsAway ?? row.red_cards_away,
              possessionHome: detail.stats.possessionHome ?? row.possession_home,
              possessionAway: detail.stats.possessionAway ?? row.possession_away,
              shotsOnTargetHome: detail.stats.shotsOnTargetHome ?? row.shots_on_target_home,
              shotsOnTargetAway: detail.stats.shotsOnTargetAway ?? row.shots_on_target_away,
            },
            raw: detail.game ?? { refresh: 'early-detail', externalId: row.external_id, at: now.toISOString() },
          };
          sstatsGroups.push([nm]);
          await quickUpdateInScopeMatch(nm);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (isQuotaError(error)) fdQuotaExhausted = true;
        let recovered = false;
        if (row.provider === 'football-data' && !fdQuotaExhausted && Date.now() < processingDeadlineMs - 3_000) {
          const fbs = await findSstatsFallback(row, { provider: 'football-data', externalId: row.external_id }, { timeoutMs: isLiveMode ? 4_000 : 8_000 }).catch(() => [] as NormalizedMatch[]);
          if (fbs.length) {
            for (const fb of fbs) {
              if (fb.provider === 'football-data') fdGroups.push([fb]);
              else sstatsGroups.push([fb]);
              if (fb.provider === row.provider && fb.externalId === row.external_id) await quickUpdateInScopeMatch(fb);
            }
            errors.push(`early-refresh/fd-fallback/${row.external_id}: used sstats same-game`);
            recovered = true;
          }
        } else if (row.provider === 'sstats' && hasFootballData && !fdQuotaExhausted && Date.now() < processingDeadlineMs - 3_000) {
          const fbs = await findFootballDataFallback(row, { provider: 'sstats', externalId: row.external_id }, { timeoutMs: isLiveMode ? 4_000 : 8_000 }).catch(() => [] as NormalizedMatch[]);
          if (fbs.length) {
            for (const fb of fbs) {
              if (fb.provider === 'football-data') fdGroups.push([fb]);
              else sstatsGroups.push([fb]);
              if (fb.provider === row.provider && fb.externalId === row.external_id) await quickUpdateInScopeMatch(fb);
            }
            errors.push(`early-refresh/sstats-fallback/${row.external_id}: used football-data same-game`);
            recovered = true;
          }
        }
        if (!recovered) errors.push(`early-refresh/${row.provider}/${row.external_id}: ${message}`);
        earlySlowFails = (Date.now() - matchStartedAt > 3_000) ? earlySlowFails + 1 : 0;
      }
      if (!errors.length || !errors[errors.length - 1]?.startsWith(`early-refresh/${row.provider}/${row.external_id}:`)) {
        earlySlowFails = 0;
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(`early-refresh: ${message}`);
  }

  // 3) Club competitions (Stage 3 B, Y4): sstats primary, all comps best-effort, euro-cups priority.
  let clubFetched = 0;
  let clubKept = 0;
  let clubSkippedNoBudget = 0;
  let clubRetryRecovered = 0;
  if (!isLiveMode && env.sstatsEnabled) {
    const clubPriority = [...CLUB_COMPETITIONS].sort((a, b) => {
      const pa = a.kind === 'europe_cup' ? 0 : 1;
      const pb = b.kind === 'europe_cup' ? 0 : 1;
      return pa - pb;
    });
    const rotateBy = Math.floor(Date.now() / 60_000) % Math.max(1, clubPriority.length);
    const rotatedClubPriority = [...clubPriority.slice(rotateBy), ...clubPriority.slice(0, rotateBy)];

    const prioritizedComps = [...rotatedClubPriority];
    try {
      const windowFrom = new Date(`${window.from}T00:00:00.000Z`);
      const windowToExclusive = new Date(`${window.to}T00:00:00.000Z`);
      windowToExclusive.setUTCDate(windowToExclusive.getUTCDate() + 1);
      const leagueCodes = clubPriority.map((c) => c.leagueCode);
      const present = await sql<{ league_code: string }[]>`
        select distinct league_code
        from matches
        where provider = 'sstats'
          and league_code = any(${leagueCodes}::text[])
          and kickoff_utc >= ${windowFrom.toISOString()}::timestamptz
          and kickoff_utc < ${windowToExclusive.toISOString()}::timestamptz
      `;
      const presentSet = new Set(present.map((r) => r.league_code));
      const missing = prioritizedComps.filter((c) => !presentSet.has(c.leagueCode));
      if (missing.length > 0) {
        const missingSet = new Set(missing.map((c) => c.key));
        prioritizedComps.sort((a, b) => (missingSet.has(a.key) ? 0 : 1) - (missingSet.has(b.key) ? 0 : 1));
        errors.push(`club: приоритет добора comps без матчей в окне: ${missing.map((c) => c.key).join(',')}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`club: не удалось определить comps для добора: ${message}`);
    }

    let clubConsecutiveFailures = 0;
    for (const comp of prioritizedComps) {
      const remainingMs = processingDeadlineMs - Date.now();
      if (remainingMs <= 8_000) {
        clubSkippedNoBudget += 1;
        continue;
      }

      const fetchComp = async (timeoutMs: number) => {
        const res = await fetchSstatsFixtures({
          leagueId: comp.sstatsLeagueId,
          year: comp.year,
          leagueCode: comp.leagueCode,
          leagueTitle: comp.short || comp.title,
          from: window.from,
          to: window.to,
          apiKey: env.sstatsApiKey,
          timeoutMs,
        });
        fetchedTotal += res.fetched;
        requestsUsed += res.requestsUsed;
        clubFetched += res.fetched;
        if (httpStatus === null) httpStatus = res.httpStatus;

        let scoped = res.matches;
        if (comp.scope === 'whitelist_only') {
          scoped = scoped.filter(clubMatchInWhitelistScope);
        }
        clubKept += scoped.length;
        if (scoped.length > 0) sstatsGroups.push(scoped);
      };

      let compOk = false;
      let lastCompError: unknown = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const remainingAttemptMs = processingDeadlineMs - Date.now();
        if (remainingAttemptMs <= 6_000) break;
        if (attempt > 0 && isQuotaError(lastCompError)) break;
        const baseTimeout = clubConsecutiveFailures >= 2 ? 3_000 : 5_000;
        const listTimeoutMs = Math.min(baseTimeout, Math.max(2_000, remainingAttemptMs - 3_000));
        try {
          await fetchComp(listTimeoutMs);
          if (attempt > 0) {
            clubRetryRecovered += 1;
            errors.push(`club/${comp.key}: добор после повтора успешен`);
          }
          compOk = true;
          clubConsecutiveFailures = 0;
          break;
        } catch (error) {
          lastCompError = error;
          if (isQuotaError(error)) break;
          if (attempt === 0 && processingDeadlineMs - Date.now() > 6_000) {
            errors.push(`club/${comp.key}: повтор после таймаута/ошибки`);
          }
        }
      }

      if (!compOk) {
        clubConsecutiveFailures += 1;
        if (isQuotaError(lastCompError)) {
          errors.push(`club/${comp.key}: quota exceeded`);
          break;
        }
        const message = lastCompError instanceof Error ? lastCompError.message : String(lastCompError ?? 'unknown error');
        errors.push(`club/${comp.key}: ${message}`);
        if (clubConsecutiveFailures >= 3 && remainingMs < 20_000) {
          errors.push('club: sstats нестабилен, пропускаем оставшиеся comps в этом прогоне');
          break;
        }
      }
    }

        if (clubSkippedNoBudget > 0) {
      errors.push(`club: пропущено comps из-за бюджета: ${clubSkippedNoBudget}`);
    }
  }

  // Enrich club sstats matches with detail stats (corners/cards/possession/shots).
  // UNL was enriched earlier; club comps were not. Enrich any remaining sstats matches.
  const allSstatsFlat = sstatsGroups.flat();
  const needsStatEnrich = allSstatsFlat.filter(
    (m) => m.provider === 'sstats' && m.status !== 'NS' && m.status !== 'PST' && m.status !== 'CANC' && !Object.values(m.stats).some((v) => v !== null),
  ).length;
  if (!isLiveMode && needsStatEnrich > 0 && processingDeadlineMs - Date.now() > 6_000) {
    try {
      const enrichStart = Date.now();
      const enrichedSstats = await enrichSstatsMatchesWithStats({
        matches: allSstatsFlat,
        apiKey: env.sstatsApiKey,
        concurrency: 3,
        maxDetails: Math.min(30, Math.max(4, needsStatEnrich)),
        deadlineMs: processingDeadlineMs,
      });
      requestsUsed += enrichedSstats.requestsUsed;
      tEnrichMs += Date.now() - enrichStart;
      sstatsGroups.length = 0;
      sstatsGroups.push(enrichedSstats.matches);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`club-enrich: ${message}`);
    }
  }

  // Merge with sstats priority on provider:externalId conflicts.
  const normalized = mergeMatches([...fdGroups, ...sstatsGroups]);

  // Propagate stats from sstats matches to same-game football-data matches.
  // FD has no corners/cards/possession/SOT; stat questions on FD matches need them.
  {
    const normTeam = (s: string) => teamNameRu(s).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, ' ').trim();
    const hasStats = (m: NormalizedMatch) => Object.values(m.stats).some((v) => v !== null);
    const sstatsWithStats = normalized.filter((m) => m.provider === 'sstats' && hasStats(m));
    if (sstatsWithStats.length > 0) {
      for (let i = 0; i < normalized.length; i++) {
        const m = normalized[i]!;
        if (m.provider === 'sstats' || hasStats(m)) continue;
        if (m.status === 'NS' || m.status === 'PST' || m.status === 'CANC') continue;
        const mh = normTeam(m.homeName);
        const ma = normTeam(m.awayName);
        const mt = m.kickoffUtc.getTime();
        const donor = sstatsWithStats.find((s) => {
          const dt = Math.abs(s.kickoffUtc.getTime() - mt);
          if (dt > 6 * 60 * 60 * 1000) return false;
          const sh = normTeam(s.homeName);
          const sa = normTeam(s.awayName);
          const homeOk = sh === mh || sh.includes(mh) || mh.includes(sh);
          const awayOk = sa === ma || sa.includes(ma) || ma.includes(sa);
          return homeOk && awayOk;
        });
        if (donor) {
          const donorFT = donor.status === 'FT';
          const mFT = m.status === 'FT';
          const donorScore = (donor.homeScore ?? 0) + (donor.awayScore ?? 0);
          const mScore = (m.homeScore ?? 0) + (m.awayScore ?? 0);
          const takeCore = (donorFT && !mFT) || (!mFT && !donorFT && donorScore > mScore);
          const minute = (donor.minute != null && (m.status === 'LIVE' || m.status === 'HT')) ? donor.minute : (m.minute ?? donor.minute);
          normalized[i] = {
            ...m,
            stats: { ...m.stats, ...donor.stats },
            minute: takeCore ? (donor.minute ?? minute) : minute,
            ...(takeCore ? {
              status: donor.status,
              homeScore: donor.homeScore ?? m.homeScore,
              awayScore: donor.awayScore ?? m.awayScore,
              htHomeScore: donor.htHomeScore ?? m.htHomeScore,
              htAwayScore: donor.htAwayScore ?? m.htAwayScore,
            } : {}),
          };
        }
      }
    }
  }

  if (normalized.length === 0) {
    if (errors.length === 0) {
      await logSyncRun({
        endpoint,
        status: 'ok',
        httpStatus,
        durationMs: Date.now() - startedAt,
        requestsUsed,
        error: null,
        provider: 'multi',
      });
      return finish(null, { fetched: fetchedTotal, kept: 0, matches: 0, matchdays: 0, questions: 0, httpStatus });
    }

    const quota = errors.some((e) => e.toLowerCase().includes('quota') || e.includes('429'));
    if (quota) {
      const reason: SyncReason = 'SYNC_QUOTA_EXCEEDED';
      await logSyncRun({
        endpoint,
        status: 'error',
        httpStatus,
        durationMs: Date.now() - startedAt,
        requestsUsed,
        error: errors.join('; ').slice(0, 500),
        provider: 'multi',
      });
      return finish(reason, { fetched: fetchedTotal, kept: 0, httpStatus, error: errors.join('; ') || null });
    }

    const errorText = errors.join('; ').slice(0, 500);
    await logSyncRun({
      endpoint,
      status: 'ok',
      httpStatus,
      durationMs: Date.now() - startedAt,
      requestsUsed,
      error: errorText,
      provider: 'multi',
    });
    return {
      ok: true,
      reason: null,
      fetched: fetchedTotal,
      kept: 0,
      matches: 0,
      matchdays: 0,
      questions: 0,
      durationMs: Date.now() - startedAt,
      httpStatus,
      error: errorText,
    };
  }

  // Scope filter (B): attach only UNL + in-scope club comps. Whitelist-only comps require whitelist team.
  const clubLeagueCodes = new Set(CLUB_COMPETITIONS.map((c) => c.leagueCode));
  const inScopeNormalized: NormalizedMatch[] = [];
  let excludedOutOfScope = 0;
  for (const m of normalized) {
    if (m.leagueCode === 'UNL') {
      inScopeNormalized.push(m);
      continue;
    }
    const comp = CLUB_COMPETITION_BY_LEAGUE_CODE[m.leagueCode];
    if (!comp) {
      excludedOutOfScope += 1;
      continue;
    }
    if (comp.scope === 'whitelist_only' && !clubMatchInWhitelistScope(m)) {
      excludedOutOfScope += 1;
      continue;
    }
    inScopeNormalized.push(m);
  }
  if (excludedOutOfScope > 0) {
    errors.push(`scope: исключено матчей вне whitelist/scope: ${excludedOutOfScope}`);
  }

  // Targeted refresh: /matches window listing can miss updates for some comps/matches.
  // For in-scope, not-final matches in window, fetch by provider ID (budgeted).
  try {
    const staleRows = await sql<{
      id: string; provider: string; external_id: string; league_code: string; league_title: string;
      home_name: string; home_logo: string | null; away_name: string; away_logo: string | null;
      kickoff_utc: Date; status: string; minute: number | null;
      home_score: number | null; away_score: number | null; ht_home_score: number | null; ht_away_score: number | null;
      corners_home: number | null; corners_away: number | null; yellow_cards_home: number | null; yellow_cards_away: number | null;
      red_cards_home: number | null; red_cards_away: number | null; possession_home: number | null; possession_away: number | null;
      shots_on_target_home: number | null; shots_on_target_away: number | null;
    }[]>`
      select m.id, m.provider, m.external_id, m.league_code, m.league_title,
             m.home_name, m.home_logo, m.away_name, m.away_logo,
             m.kickoff_utc, m.status, m.minute,
             m.home_score, m.away_score, m.ht_home_score, m.ht_away_score,
             m.corners_home, m.corners_away, m.yellow_cards_home, m.yellow_cards_away,
             m.red_cards_home, m.red_cards_away, m.possession_home, m.possession_away,
             m.shots_on_target_home, m.shots_on_target_away
      from matchday_matches mm
      join matchdays md on md.id = mm.matchday_id
      join matches m on m.id = mm.match_id
      where md.season_id = ${season.id}
        and md.game_date >= ${window.from}::date
        and md.game_date <= ${window.to}::date
        and mm.in_scope = true
        and m.status not in ('FT','PST','CANC','ABD')
        and m.kickoff_utc <= now() + interval '2 hours'
      order by case when m.status in ('LIVE','HT') then 0 else 1 end, m.kickoff_utc asc
      limit ${isLiveMode ? 12 : 12}
    `;
    const seen = new Set(normalized.map((m) => `${m.provider}:${m.externalId}`));
    let refreshBudget = isLiveMode ? 4 : 6; // protect FD quota / cron budget
    let staleSlowFails = 0;
    for (const row of staleRows) {
      if (refreshBudget <= 0) break;
      if (Date.now() >= processingDeadlineMs - (isLiveMode ? 8_000 : 4_000)) break;
      if (staleSlowFails >= 2 && Date.now() >= processingDeadlineMs - 12_000) break;
      const staleMatchStartedAt = Date.now();
      const key = `${row.provider}:${row.external_id}`;
      // Refresh even if already in window listing: listing can be stale (NS/old minute/score).
      if (seen.has(key)) {
        // replace stale entry so refreshed data wins in merge/processing
        for (let i = normalized.length - 1; i >= 0; i--) {
          if (`${normalized[i]!.provider}:${normalized[i]!.externalId}` === key) normalized.splice(i, 1);
        }
        for (let i = inScopeNormalized.length - 1; i >= 0; i--) {
          if (`${inScopeNormalized[i]!.provider}:${inScopeNormalized[i]!.externalId}` === key) inScopeNormalized.splice(i, 1);
        }
      }
      try {
        if (row.provider === 'football-data' && hasFootballData && !fdQuotaExhausted) {
          refreshBudget -= 1;
          requestsUsed += 1;
          fetchedTotal += 1;
          const fd = await fetchFootballDataMatch({ token: env.footballDataToken!, matchId: row.external_id });
          if (fd.httpStatus) httpStatus = fd.httpStatus;
          if (fd.match) {
            const nm = normalizeMatch(fd.match);
            if (nm) {
              normalized.push(nm);
              // also include in inScopeNormalized if it passes scope rules
              if (nm.leagueCode === 'UNL') inScopeNormalized.push(nm);
              else {
                const comp = CLUB_COMPETITION_BY_LEAGUE_CODE[nm.leagueCode];
                if (comp && (comp.scope !== 'whitelist_only' || clubMatchInWhitelistScope(nm))) inScopeNormalized.push(nm);
              }
              seen.add(key);
              await quickUpdateInScopeMatch(nm);
              if (nm.status !== 'NS' && nm.status !== 'PST' && nm.status !== 'CANC' && Date.now() < processingDeadlineMs - 3_000) {
                const extras = await findSstatsFallback(row, { provider: 'football-data', externalId: row.external_id }, { timeoutMs: isLiveMode ? 4_000 : 8_000 }).catch(() => [] as NormalizedMatch[]);
                const sstatsNm = extras.find((x) => x.provider === 'sstats');
                if (sstatsNm) { normalized.push(sstatsNm); sstatsGroups.push([sstatsNm]); await quickUpdateInScopeMatch(sstatsNm); }
              }
            }
          }
        } else if (row.provider === 'football-data' && hasFootballData && fdQuotaExhausted && env.sstatsEnabled) {
          refreshBudget -= 1;
          const fbs = await findSstatsFallback(row, { provider: 'football-data', externalId: row.external_id }, { timeoutMs: isLiveMode ? 4_000 : 8_000 }).catch(() => [] as NormalizedMatch[]);
          if (fbs.length) {
            for (const fb of fbs) {
              normalized.push(fb);
              if (fb.leagueCode === 'UNL') inScopeNormalized.push(fb);
              else {
                const comp = CLUB_COMPETITION_BY_LEAGUE_CODE[fb.leagueCode];
                if (comp && (comp.scope !== 'whitelist_only' || clubMatchInWhitelistScope(fb))) inScopeNormalized.push(fb);
              }
              seen.add(`${fb.provider}:${fb.externalId}`);
              if (fb.provider === row.provider && fb.externalId === row.external_id) await quickUpdateInScopeMatch(fb);
            }
            errors.push(`refresh/fd-quota-fallback/${row.external_id}: used sstats same-game`);
          }
        } else if (row.provider === 'sstats' && env.sstatsEnabled) {
          refreshBudget -= 1;
          requestsUsed += 1;
          let detail;
          const sstatsTimeoutMs = isLiveMode ? 5_000 : 8_000;
          try {
            detail = await fetchSstatsGameDetail({
              id: row.external_id,
              apiKey: env.sstatsApiKey,
              timeoutMs: sstatsTimeoutMs,
            });
          } catch (e) {
            const canFallbackFd = hasFootballData && !fdQuotaExhausted && Date.now() < processingDeadlineMs - 3_000;
            if (!canFallbackFd && Date.now() < processingDeadlineMs - 2_000) {
              requestsUsed += 1;
              detail = await fetchSstatsGameDetail({
                id: row.external_id,
                apiKey: env.sstatsApiKey,
                timeoutMs: sstatsTimeoutMs * 2,
              });
            } else {
              throw e;
            }
          }
          const core = detail.core;
          const nm: NormalizedMatch = {
            provider: 'sstats',
            externalId: row.external_id,
            leagueCode: row.league_code,
            leagueTitle: row.league_title,
            homeName: row.home_name,
            homeLogo: row.home_logo,
            awayName: row.away_name,
            awayLogo: row.away_logo,
            kickoffUtc: new Date(row.kickoff_utc),
            status: (core?.status ?? row.status) as NormalizedMatch['status'],
            minute: core?.minute ?? row.minute,
            homeScore: core?.homeScore ?? row.home_score,
            awayScore: core?.awayScore ?? row.away_score,
            htHomeScore: core?.htHomeScore ?? row.ht_home_score,
            htAwayScore: core?.htAwayScore ?? row.ht_away_score,
            stats: {
              cornersHome: detail.stats.cornersHome ?? row.corners_home,
              cornersAway: detail.stats.cornersAway ?? row.corners_away,
              yellowCardsHome: detail.stats.yellowCardsHome ?? row.yellow_cards_home,
              yellowCardsAway: detail.stats.yellowCardsAway ?? row.yellow_cards_away,
              redCardsHome: detail.stats.redCardsHome ?? row.red_cards_home,
              redCardsAway: detail.stats.redCardsAway ?? row.red_cards_away,
              possessionHome: detail.stats.possessionHome ?? row.possession_home,
              possessionAway: detail.stats.possessionAway ?? row.possession_away,
              shotsOnTargetHome: detail.stats.shotsOnTargetHome ?? row.shots_on_target_home,
              shotsOnTargetAway: detail.stats.shotsOnTargetAway ?? row.shots_on_target_away,
            },
            raw: detail.game ?? { refresh: 'detail', externalId: row.external_id, at: now.toISOString() },
          };
          normalized.push(nm);
          if (nm.leagueCode === 'UNL') inScopeNormalized.push(nm);
          else {
            const comp = CLUB_COMPETITION_BY_LEAGUE_CODE[nm.leagueCode];
            if (comp && (comp.scope !== 'whitelist_only' || clubMatchInWhitelistScope(nm))) inScopeNormalized.push(nm);
          }
          seen.add(key);
          await quickUpdateInScopeMatch(nm);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (isQuotaError(error)) fdQuotaExhausted = true;
        let recovered = false;
        if (row.provider === 'football-data' && !fdQuotaExhausted && Date.now() < processingDeadlineMs - 3_000) {
          const fbs = await findSstatsFallback(row, { provider: 'football-data', externalId: row.external_id }, { timeoutMs: isLiveMode ? 4_000 : 8_000 }).catch(() => [] as NormalizedMatch[]);
          if (fbs.length) {
            for (const fb of fbs) {
              normalized.push(fb);
              if (fb.leagueCode === 'UNL') inScopeNormalized.push(fb);
              else {
                const comp = CLUB_COMPETITION_BY_LEAGUE_CODE[fb.leagueCode];
                if (comp && (comp.scope !== 'whitelist_only' || clubMatchInWhitelistScope(fb))) inScopeNormalized.push(fb);
              }
              if (fb.provider === row.provider && fb.externalId === row.external_id) await quickUpdateInScopeMatch(fb);
            }
            errors.push(`refresh/fd-fallback/${row.external_id}: used sstats same-game`);
            recovered = true;
          }
        } else if (row.provider === 'sstats' && hasFootballData && !fdQuotaExhausted && Date.now() < processingDeadlineMs - 3_000) {
          const fbs = await findFootballDataFallback(row, { provider: 'sstats', externalId: row.external_id }, { timeoutMs: isLiveMode ? 4_000 : 8_000 }).catch(() => [] as NormalizedMatch[]);
          if (fbs.length) {
            for (const fb of fbs) {
              normalized.push(fb);
              if (fb.leagueCode === 'UNL') inScopeNormalized.push(fb);
              else {
                const comp = CLUB_COMPETITION_BY_LEAGUE_CODE[fb.leagueCode];
                if (comp && (comp.scope !== 'whitelist_only' || clubMatchInWhitelistScope(fb))) inScopeNormalized.push(fb);
              }
              if (fb.provider === row.provider && fb.externalId === row.external_id) await quickUpdateInScopeMatch(fb);
            }
            errors.push(`refresh/sstats-fallback/${row.external_id}: used football-data same-game`);
            recovered = true;
          }
        }
        if (!recovered) errors.push(`refresh/${row.provider}/${row.external_id}: ${message}`);
        staleSlowFails = (Date.now() - staleMatchStartedAt > 3_000) ? staleSlowFails + 1 : 0;
      }
      if (!errors.length || !errors[errors.length - 1]?.startsWith(`refresh/${row.provider}/${row.external_id}:`)) {
        staleSlowFails = 0;
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(`targeted-refresh: ${message}`);
  }

  // Propagate sstats stats to refreshed FD same-game matches.
  try {
    const normTeam = (s: string) => teamNameRu(s).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, ' ').trim();
    const hasStats = (m: NormalizedMatch) => Object.values(m.stats).some((v) => v !== null);
    const sstatsWithStats = normalized.filter((m) => m.provider === 'sstats' && hasStats(m));
    if (sstatsWithStats.length > 0) {
      for (const arr of [normalized, inScopeNormalized]) {
        for (let i = 0; i < arr.length; i++) {
          const m = arr[i]!;
          if (m.provider === 'sstats' || hasStats(m)) continue;
          if (m.status === 'NS' || m.status === 'PST' || m.status === 'CANC') continue;
          const mh = normTeam(m.homeName);
          const ma = normTeam(m.awayName);
          const mt = m.kickoffUtc.getTime();
          const donor = sstatsWithStats.find((s) => {
            const dt = Math.abs(s.kickoffUtc.getTime() - mt);
            if (dt > 6 * 60 * 60 * 1000) return false;
            const sh = normTeam(s.homeName);
            const sa = normTeam(s.awayName);
            return (sh === mh || sh.includes(mh) || mh.includes(sh)) && (sa === ma || sa.includes(ma) || ma.includes(sa));
          });
          if (donor) {
            const donorFT = donor.status === 'FT';
            const mFT = m.status === 'FT';
            const donorScore = (donor.homeScore ?? 0) + (donor.awayScore ?? 0);
            const mScore = (m.homeScore ?? 0) + (m.awayScore ?? 0);
            const takeCore = (donorFT && !mFT) || (!mFT && !donorFT && donorScore > mScore);
            const minute = (donor.minute != null && (m.status === 'LIVE' || m.status === 'HT')) ? donor.minute : (m.minute ?? donor.minute);
            arr[i] = {
              ...m,
              stats: { ...m.stats, ...donor.stats },
              minute: takeCore ? (donor.minute ?? minute) : minute,
              ...(takeCore ? {
                status: donor.status,
                homeScore: donor.homeScore ?? m.homeScore,
                awayScore: donor.awayScore ?? m.awayScore,
                htHomeScore: donor.htHomeScore ?? m.htHomeScore,
                htAwayScore: donor.htAwayScore ?? m.htAwayScore,
              } : {}),
            };
          }
        }
      }
    }
  } catch { /* non-critical */ }

  // 3.1=A: dates with national (UNL) in-scope matches are national-only; exclude club matches on those dates.
  const nationalDates = new Set<GameDate>();
  for (const m of inScopeNormalized) {
    if (m.leagueCode === 'UNL') nationalDates.add(gameDateOf(m.kickoffUtc));
  }

  const matchdayIds = new Map<string, string>();
  let savedMatches = 0;
  let createdQuestions = 0;
  let partial = false;
  let excludedClubOnNationalDate = 0;

  const maxMatchesPerRun = 50;
  const finalStatuses = new Set(['FT', 'PST', 'CANC', 'ABD']);
  const prioritized = [...inScopeNormalized].sort((a, b) => {
    const nowMsSort = now.getTime();
    const priority = (m: NormalizedMatch): number => {
      if (m.status === 'LIVE' || m.status === 'HT') return 0;
      const started = m.kickoffUtc.getTime() <= nowMsSort;
      if (started && (m.status === 'NS' || !finalStatuses.has(m.status))) return 1;
      if (finalStatuses.has(m.status)) return 2;
      return 3; // будущие NS
    };
    const aScore = priority(a);
    const bScore = priority(b);
    if (aScore !== bScore) return aScore - bScore;
    if (aScore <= 1) return a.kickoffUtc.getTime() - b.kickoffUtc.getTime();
    if (aScore === 2) return b.kickoffUtc.getTime() - a.kickoffUtc.getTime();
    return a.kickoffUtc.getTime() - b.kickoffUtc.getTime();
  });

  const eligibleForProcessing: NormalizedMatch[] = [];
  for (const match of prioritized) {
    const gameDate = gameDateOf(match.kickoffUtc);
    const isClubMatch = clubLeagueCodes.has(match.leagueCode);
    if (isClubMatch && nationalDates.has(gameDate)) {
      excludedClubOnNationalDate += 1;
      continue;
    }
    eligibleForProcessing.push(match);
  }
  if (excludedClubOnNationalDate > 0) {
    errors.push(`3.1=A: исключено club-матчей на national-даты: ${excludedClubOnNationalDate}`);
  }

  // Prefer matches not yet attached in window to avoid starving the tail of the queue.
  let prioritizedProcessing = eligibleForProcessing;
  let unattachedCount = 0;
  let attachedByKey = new Set<string>();
  let matchIdByKey = new Map<string, string>();
  if (eligibleForProcessing.length > 0) {
    const attachedRows = await sql<{ match_id: string }[]>`
      select mm.match_id
      from matchday_matches mm
      join matchdays md on md.id = mm.matchday_id
      where md.season_id = ${season.id}
        and md.game_date >= ${window.from}::date
        and md.game_date <= ${window.to}::date
    `;
    attachedByKey = new Set(attachedRows.map((r) => r.match_id));
    const providers = eligibleForProcessing.map((m) => m.provider);
    const extIds = eligibleForProcessing.map((m) => m.externalId);
    const idRows = await sql<{ id: string; provider: string; external_id: string }[]>`
      select m.id, m.provider, m.external_id
      from matches m
      where (m.provider, m.external_id) in (
        select * from unnest(${providers}::text[], ${extIds}::text[])
      )
    `;
    matchIdByKey = new Map(idRows.map((r) => [`${r.provider}:${r.external_id}`, r.id]));
    const head: NormalizedMatch[] = [];
    const tail: NormalizedMatch[] = [];
    for (const m of eligibleForProcessing) {
      const mid = matchIdByKey.get(`${m.provider}:${m.externalId}`);
      if (mid && attachedByKey.has(mid)) tail.push(m);
      else head.push(m);
    }
    // Rotate head so budget breaks don't starve the same tail matches every run.
    const rotateBy = head.length > 0 ? (Math.floor(startedAt / 60_000) % head.length) : 0;
    const rotatedHead = rotateBy > 0 ? [...head.slice(rotateBy), ...head.slice(0, rotateBy)] : head;
    unattachedCount = rotatedHead.length;
    prioritizedProcessing = [...rotatedHead, ...tail];
  }

  // Process all eligible in priority order; deadline break inside loop prevents overruns.
  // Unattached-first ordering means progress is made on missing matches each run.
  // Live mode: только актуальные матчи (live/ht/скоро старт/недавно стартовали) — меньше DB работы, быстрее.
  const matchesToProcess = isLiveMode
    ? prioritizedProcessing
        .filter((m) => {
          const nowMs = now.getTime();
          const kickoffMs = m.kickoffUtc.getTime();
          if (m.status === 'LIVE' || m.status === 'HT') return true;
          if (!finalStatuses.has(m.status) && kickoffMs <= nowMs + 30 * 60_000) return true;
          if (finalStatuses.has(m.status) && kickoffMs >= nowMs - 4 * 60 * 60_000) return true;
          return false;
        })
        .sort((a, b) => {
          const aId = matchIdByKey.get(`${a.provider}:${a.externalId}`);
          const bId = matchIdByKey.get(`${b.provider}:${b.externalId}`);
          const aAttached = aId ? attachedByKey.has(aId) : false;
          const bAttached = bId ? attachedByKey.has(bId) : false;
          if (aAttached !== bAttached) return aAttached ? -1 : 1;
          const aLive = a.status === 'LIVE' || a.status === 'HT' ? 0 : 1;
          const bLive = b.status === 'LIVE' || b.status === 'HT' ? 0 : 1;
          return aLive - bLive;
        })
    : prioritizedProcessing;

  tDbStartMs = Date.now();
  await sql.begin(async (tx) => {
    const [lockRow] = await tx<{ locked: boolean }[]>`
      select pg_try_advisory_xact_lock(${syncLockKey}) as locked
    `;
    if (!lockRow?.locked) {
      syncLockSkipped = true;
      return;
    }
    const hasQuestionsCache = new Map<string, boolean>();
    const questionExists = async (matchdayId: string, matchId: string): Promise<boolean> => {
      const key = `${matchdayId}:${matchId}`;
      const cached = hasQuestionsCache.get(key);
      if (cached !== undefined) return cached;
      const rows = await tx<{ exists: boolean }[]>`
        select exists(
          select 1 from questions where matchday_id = ${matchdayId} and match_id = ${matchId}
        ) as exists
      `;
      const exists = rows[0]?.exists === true;
      hasQuestionsCache.set(key, exists);
      return exists;
    };

    const normalizeName = (s: string): string =>
      teamNameRu(s).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, ' ').trim();

    for (const match of matchesToProcess) {
      if (Date.now() >= deadlineMs - 2_000) {
        partial = true;
        errors.push('Таймаут sync: достигнут лимит, остаток будет обработан в следующем прогоне');
        break;
      }

      const gameDate = gameDateOf(match.kickoffUtc);
      const { opensAt, closesAt } = gameDayWindow(gameDate);

      let matchdayId = matchdayIds.get(gameDate);
      if (!matchdayId) {
        const [matchday] = await tx<{ id: string }[]>`
          insert into matchdays (season_id, game_date, opens_at, closes_at)
          values (${season.id}, ${gameDate}::date, ${opensAt}, ${closesAt})
          on conflict (season_id, game_date) do update set game_date = excluded.game_date
          returning id
        `;
        if (!matchday) throw new Error('Не удалось создать/получить матчдэй');
        matchdayId = matchday.id;
        matchdayIds.set(gameDate, matchdayId);
      }

      // Для LIVE не вычисляем минуту от wall-clock: это включает перерыв и даёт неверное значение (63' -> ~80'+).
      // Если провайдер не дал minute, сохраняем null -> upsert оставит предыдущее значение из БД.
      const fallbackMinute = match.minute ?? (
        match.status === 'HT' ? 45 :
        match.status === 'FT' ? 90 :
        null
      );

      const [saved] = await tx<{ id: string }[]>`
        insert into matches (
          provider, external_id, league_code, league_title,
          home_name, home_logo, away_name, away_logo,
          kickoff_utc, status, minute, home_score, away_score,
          ht_home_score, ht_away_score,
          corners_home, corners_away,
          yellow_cards_home, yellow_cards_away,
          red_cards_home, red_cards_away,
          possession_home, possession_away,
          shots_on_target_home, shots_on_target_away,
          raw
        ) values (
          ${match.provider},
          ${match.externalId},
          ${match.leagueCode},
          ${match.leagueTitle},
          ${match.homeName},
          ${match.homeLogo},
          ${match.awayName},
          ${match.awayLogo},
          ${match.kickoffUtc},
          ${match.status},
          ${fallbackMinute},
          ${match.homeScore},
          ${match.awayScore},
          ${match.htHomeScore},
          ${match.htAwayScore},
          ${match.stats.cornersHome},
          ${match.stats.cornersAway},
          ${match.stats.yellowCardsHome},
          ${match.stats.yellowCardsAway},
          ${match.stats.redCardsHome},
          ${match.stats.redCardsAway},
          ${match.stats.possessionHome},
          ${match.stats.possessionAway},
          ${match.stats.shotsOnTargetHome},
          ${match.stats.shotsOnTargetAway},
          ${tx.json(match.raw as any)}
        )
        on conflict (provider, external_id) do update set
          league_code = excluded.league_code,
          league_title = excluded.league_title,
          home_name = excluded.home_name,
          home_logo = coalesce(excluded.home_logo, matches.home_logo),
          away_name = excluded.away_name,
          away_logo = coalesce(excluded.away_logo, matches.away_logo),
          kickoff_utc = excluded.kickoff_utc,
          status = case
            when matches.status in ('FT','PST','CANC','ABD') and excluded.status in ('NS','LIVE','HT') then matches.status
            when matches.status in ('LIVE','HT') and excluded.status = 'NS' then matches.status
            else excluded.status
          end,
          minute = case
            when excluded.status = 'NS' then matches.minute
            else coalesce(excluded.minute, matches.minute)
          end,
          home_score = case
            when excluded.status = 'NS' then matches.home_score
            else coalesce(excluded.home_score, matches.home_score)
          end,
          away_score = case
            when excluded.status = 'NS' then matches.away_score
            else coalesce(excluded.away_score, matches.away_score)
          end,
          ht_home_score = case
            when excluded.status = 'NS' then matches.ht_home_score
            else coalesce(excluded.ht_home_score, matches.ht_home_score)
          end,
          ht_away_score = case
            when excluded.status = 'NS' then matches.ht_away_score
            else coalesce(excluded.ht_away_score, matches.ht_away_score)
          end,
          corners_home = coalesce(excluded.corners_home, matches.corners_home),
          corners_away = coalesce(excluded.corners_away, matches.corners_away),
          yellow_cards_home = coalesce(excluded.yellow_cards_home, matches.yellow_cards_home),
          yellow_cards_away = coalesce(excluded.yellow_cards_away, matches.yellow_cards_away),
          red_cards_home = coalesce(excluded.red_cards_home, matches.red_cards_home),
          red_cards_away = coalesce(excluded.red_cards_away, matches.red_cards_away),
          possession_home = coalesce(excluded.possession_home, matches.possession_home),
          possession_away = coalesce(excluded.possession_away, matches.possession_away),
          shots_on_target_home = coalesce(excluded.shots_on_target_home, matches.shots_on_target_home),
          shots_on_target_away = coalesce(excluded.shots_on_target_away, matches.shots_on_target_away),
          raw = excluded.raw
        returning id
      `;

      if (!saved) continue;

      // Каноничность матча (1A) + защита от дублей (C/2A).
      const identity = canonicalMatchKey({ homeName: match.homeName, awayName: match.awayName });
      const canonicalKey = identity.key;

      if (identity.suspicious) {
        savedMatches += 1;
        errors.push(`suspicious:${match.provider}:${match.externalId}:${identity.reason ?? 'unknown'}`);
        try {
          await tx`
            insert into sync_match_reviews (
              season_id, matchday_id, provider, external_id, league_code,
              home_name, away_name, kickoff_utc, canonical_key_candidate, reason, payload, status, updated_at
            ) values (
              ${season.id}, ${matchdayId}, ${match.provider}, ${match.externalId}, ${match.leagueCode},
              ${match.homeName}, ${match.awayName}, ${match.kickoffUtc}, ${canonicalKey},
              ${identity.reason ?? 'suspicious'},
              ${tx.json({ source: 'sync', mode, match: { home: match.homeName, away: match.awayName, status: match.status } } as any)},
              'pending', now()
            )
            on conflict (matchday_id, provider, external_id) do update set
              reason = excluded.reason,
              payload = excluded.payload,
              home_name = excluded.home_name,
              away_name = excluded.away_name,
              kickoff_utc = excluded.kickoff_utc,
              updated_at = now()
            where sync_match_reviews.status = 'pending'
          `;
        } catch (reviewError) {
          const msg = reviewError instanceof Error ? reviewError.message : String(reviewError);
          if (!msg.includes('sync_match_reviews') && !msg.includes('does not exist')) {
            errors.push(`review:${match.provider}:${match.externalId}:${msg}`);
          }
        }
        // Если матч затрагивает клуб из нашего списка, не блокируем привязку:
        // это реальный матч отслеживаемого клуба (часто кубковый соперник вне словаря).
        const allowTrackedUnknownOpponent =
          identity.reason?.startsWith('unknown_team:') && isWhitelistedClubMatch(match.homeName, match.awayName);
        if (!allowTrackedUnknownOpponent) {
          continue;
        }
      }

      // Поиск канонического матча в матчдэе: сначала по canonical_key (DB guard), затем fallback.
      let linkedByKey: { match_id: string; provider: string; external_id: string } | null = null;
      if (canonicalKey) {
        try {
          const rows = await tx<{ match_id: string; provider: string; external_id: string }[]>`
            select mm.match_id, m.provider, m.external_id
            from matchday_matches mm
            join matches m on m.id = mm.match_id
            where mm.matchday_id = ${matchdayId} and mm.canonical_key = ${canonicalKey}
            limit 1
          `;
          linkedByKey = rows[0] ?? null;
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (!msg.includes('canonical_key') && !msg.includes('does not exist')) throw e;
          // Migration 0016 not applied yet — fallback below.
        }
      }

      const linked = await tx<{ id: string; provider: string; external_id: string; home_name: string; away_name: string; kickoff_utc: Date }[]>`
        select m.id, m.provider, m.external_id, m.home_name, m.away_name, m.kickoff_utc
        from matchday_matches mm
        join matches m on m.id = mm.match_id
        where mm.matchday_id = ${matchdayId}
      `;

      const targetTime = match.kickoffUtc.getTime();
      const inHome = normalizeName(match.homeName);
      const inAway = normalizeName(match.awayName);

      let canonical: (typeof linked)[number] | null =
        (linkedByKey ? linked.find((m) => m.id === linkedByKey!.match_id) ?? null : null) ??
        linked.find((m) => m.provider === match.provider && m.external_id === match.externalId) ??
        null;

      if (!canonical) {
        let best: { m: (typeof linked)[number]; score: number; dt: number; homeScore: number; awayScore: number } | null = null;
        for (const m of linked) {
          const dt = Math.abs(new Date(m.kickoff_utc).getTime() - targetTime);
          if (dt > 6 * 60 * 60 * 1000) continue;
          const pair = evaluateFuzzyMatchPair({
            existingHome: m.home_name,
            existingAway: m.away_name,
            incomingHome: match.homeName,
            incomingAway: match.awayName,
          });
          // HOTFIX 047.3: ambiguous fuzzy match => do NOT merge automatically.
          // Blocks one-sided token overlap and same-city/same-brand collisions.
          if (!pair.safe) continue;
          const timeScore = dt <= 2 * 60 * 1000 ? 2 : dt <= 30 * 60 * 1000 ? 1 : 0;
          const total = pair.total * 10 + timeScore;
          if (!best || total > best.score || (total === best.score && dt < best.dt)) {
            best = { m, score: total, dt, homeScore: pair.homeScore, awayScore: pair.awayScore };
          }
        }
        if (best) canonical = best.m;
      }

      let targetMatchId = canonical?.id ?? saved.id;

      // Приоритет sstats при конфликте: не перезаписывать sstats-каноникал данными другого провайдера.
      const shouldOverwriteCanonical =
        canonical &&
        canonical.id !== saved.id &&
        !(canonical.provider === 'sstats' && match.provider !== 'sstats');

      if (shouldOverwriteCanonical) {
        await tx`
          update matches set
            league_code = ${match.leagueCode},
            league_title = ${match.leagueTitle},
            home_name = ${match.homeName},
            home_logo = coalesce(${match.homeLogo}, home_logo),
            away_name = ${match.awayName},
            away_logo = coalesce(${match.awayLogo}, away_logo),
            kickoff_utc = ${match.kickoffUtc},
            status = case
              when status in ('FT','PST','CANC','ABD') and ${match.status} in ('NS','LIVE','HT') then status
              when status in ('LIVE','HT') and ${match.status} = 'NS' then status
              else ${match.status}
            end,
            minute = case when ${match.status} = 'NS' then minute else coalesce(${fallbackMinute}, minute) end,
            home_score = case when ${match.status} = 'NS' then home_score else coalesce(${match.homeScore}, home_score) end,
            away_score = case when ${match.status} = 'NS' then away_score else coalesce(${match.awayScore}, away_score) end,
            ht_home_score = case when ${match.status} = 'NS' then ht_home_score else coalesce(${match.htHomeScore}, ht_home_score) end,
            ht_away_score = case when ${match.status} = 'NS' then ht_away_score else coalesce(${match.htAwayScore}, ht_away_score) end,
            corners_home = coalesce(${match.stats.cornersHome}, corners_home),
            corners_away = coalesce(${match.stats.cornersAway}, corners_away),
            yellow_cards_home = coalesce(${match.stats.yellowCardsHome}, yellow_cards_home),
            yellow_cards_away = coalesce(${match.stats.yellowCardsAway}, yellow_cards_away),
            red_cards_home = coalesce(${match.stats.redCardsHome}, red_cards_home),
            red_cards_away = coalesce(${match.stats.redCardsAway}, red_cards_away),
            possession_home = coalesce(${match.stats.possessionHome}, possession_home),
            possession_away = coalesce(${match.stats.possessionAway}, possession_away),
            shots_on_target_home = coalesce(${match.stats.shotsOnTargetHome}, shots_on_target_home),
            shots_on_target_away = coalesce(${match.stats.shotsOnTargetAway}, shots_on_target_away),
            raw = ${tx.json(match.raw as any)}
          where id = ${canonical!.id}
        `;
      }

      savedMatches += 1;

      let attached = false;
      if (canonicalKey) {
        try {
          const ins = await tx<{ matchday_id: string; inserted: boolean }[]>`
            insert into matchday_matches (matchday_id, match_id, canonical_key)
            values (${matchdayId}, ${targetMatchId}, ${canonicalKey})
            on conflict (matchday_id, match_id) do update
              set canonical_key = coalesce(matchday_matches.canonical_key, excluded.canonical_key)
            returning matchday_id, (xmax = 0) as inserted
          `;
          attached = ins.length > 0;
          if (ins[0] && !ins[0].inserted) {
            const dup = await tx<{ match_id: string }[]>`
              select match_id from matchday_matches
              where matchday_id = ${matchdayId} and canonical_key = ${canonicalKey} and match_id <> ${targetMatchId}
              limit 1
            `;
            if (dup[0]) {
              errors.push(`dedup:${canonicalKey}:${match.provider}:${match.externalId}->${dup[0].match_id}`);
              targetMatchId = dup[0].match_id;
            }
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          const isCanonicalConflict = msg.includes('matchday_matches_canonical') || (msg.includes('duplicate key') && msg.includes('canonical'));
          if (isCanonicalConflict) {
            const existing = await tx<{ match_id: string }[]>`
              select match_id from matchday_matches
              where matchday_id = ${matchdayId} and canonical_key = ${canonicalKey}
              limit 1
            `;
            if (existing[0] && existing[0].match_id !== targetMatchId) {
              errors.push(`dedup:${canonicalKey}:${match.provider}:${match.externalId}->${existing[0].match_id}`);
              targetMatchId = existing[0].match_id;
            }
            attached = true;
          } else if (!msg.includes('canonical_key') && !msg.includes('does not exist')) {
            throw e;
          } else {
            await tx`
              insert into matchday_matches (matchday_id, match_id)
              values (${matchdayId}, ${targetMatchId})
              on conflict do nothing
            `;
            attached = true;
          }
        }
      } else {
        await tx`
          insert into matchday_matches (matchday_id, match_id)
          values (${matchdayId}, ${targetMatchId})
          on conflict do nothing
        `;
        attached = true;
      }

      if (canonicalKey) {
        try {
          await tx`
            update matchday_matches
               set canonical_key = ${canonicalKey}
             where matchday_id = ${matchdayId}
               and match_id = ${targetMatchId}
               and canonical_key is null
          `;
        } catch { /* migration not applied or already set */ }
      }

      // Вопросы генерируем один раз на матч в матчдэе.
      // HOTFIX 047.3: question text must follow the ACTUAL target match row.
      // Using incoming names when target is an existing canonical row that was not overwritten
      // corrupts question prompts (header/options from match row, prompt from wrong incoming match).
      const targetIsCanonical = Boolean(canonical && targetMatchId === canonical.id);
      const targetNames = targetIsCanonical && !shouldOverwriteCanonical
        ? { homeName: canonical!.home_name, awayName: canonical!.away_name }
        : { homeName: match.homeName, awayName: match.awayName };
      const namesMatchTarget = normalizeName(targetNames.homeName) === inHome && normalizeName(targetNames.awayName) === inAway;

      // Вопросы создаём один раз на матч в матчдэе.
      if (!(await questionExists(matchdayId, targetMatchId))) {
        // Safety: do not generate questions for a remapped canonical target when names diverge.
        if (targetIsCanonical && !namesMatchTarget && !shouldOverwriteCanonical) {
          errors.push(`question-skip:name-mismatch:${match.provider}:${match.externalId}->${targetMatchId}`);
        } else {
          const seed = Math.abs(hashString(`${match.provider}:${match.externalId}`));
          const generated = generateMatchQuestions(targetNames, seed, 4);
          for (const question of generated) {
            await tx`
              insert into questions (
                matchday_id, match_id, kind, template, prompt, options, rule,
                locks_at, is_bonus, status, source
              ) values (
                ${matchdayId}, ${targetMatchId}, ${question.kind}, ${question.rule.type}, ${question.prompt},
                ${tx.json(question.options as any)}, ${tx.json(question.rule as any)},
                ${match.kickoffUtc}, ${question.isBonus}, 'open', 'auto'
              )
            `;
            createdQuestions += 1;
          }
          hasQuestionsCache.set(`${matchdayId}:${targetMatchId}`, true);
        }
      } else {
        // Guard: if match team names changed, refresh stale prompt/options without touching rule/keys/answers.
        try {
          // Never rewrite questions for a canonical row using names that do not belong to that row.
          if (targetIsCanonical && !shouldOverwriteCanonical && !namesMatchTarget) {
            errors.push(`question-refresh-skip:name-mismatch:${match.provider}:${match.externalId}->${targetMatchId}`);
          } else {
            const existing = await tx<{ id: string; rule: unknown; prompt: string; options: unknown }[]>`
              select id, rule, prompt, options
              from questions
              where matchday_id = ${matchdayId} and match_id = ${targetMatchId}
            `;
            for (const q of existing) {
              const rule = q.rule as { type?: string } | null;
              if (!rule || typeof rule.type !== 'string') continue;
              let expected;
              try {
                expected = questionFor(rule as any, targetNames);
              } catch {
                continue;
              }
              const oldOpts = Array.isArray(q.options) ? (q.options as Array<{ key?: string; label?: string }>) : [];
              const newOpts = expected.options;
              const sameKeys =
                oldOpts.length === newOpts.length &&
                oldOpts.every((o, i) => String(o?.key ?? '') === String(newOpts[i]?.key ?? ''));
              if (!sameKeys) continue;
              const samePrompt = q.prompt === expected.prompt;
              const sameLabels = oldOpts.every((o, i) => String(o?.label ?? '') === String(newOpts[i]?.label ?? ''));
              if (samePrompt && sameLabels) continue;
              await tx`
                update questions
                   set prompt = ${expected.prompt}, options = ${tx.json(newOpts as any)}
                 where id = ${q.id}
              `;
            }
          }
        } catch (err) {
          console.warn('[sync] question refresh failed', { matchdayId, matchId: targetMatchId, err });
        }
      }
    }

    // Обновить q_total матчдэев.
    for (const [gameDate, matchdayId] of matchdayIds.entries()) {
      const totals = await tx<{ total: string }[]>`
        select count(*)::text as total from questions q
        join matchday_matches mm on mm.match_id = q.match_id and mm.matchday_id = q.matchday_id
        where q.matchday_id = ${matchdayId} and q.is_bonus = false and mm.in_scope
      `;
      await tx`update matchdays set q_total = ${Number(totals[0]?.total ?? '0')} where id = ${matchdayId}`;
      void gameDate;
    }
  });

  if (matchdayIds.size > 0) {
    const affectedMatchdayIds = [...new Set(matchdayIds.values())];

    // Backfill: resolve/grade questions when stats become available after initial resolve.
    try {
      // 1) Resolved questions missing correct_option (stats arrived late).
      await sql`
        with computed as (
          select q.id, public.fn_question_answer(q.rule, m) as answer
          from questions q
          join matches m on m.id = q.match_id
          where q.matchday_id in ${sql(affectedMatchdayIds)}
            and m.status = 'FT'
            and q.status = 'resolved'
            and q.correct_option is null
        ), resolved_q as (
          update questions q
             set correct_option = c.answer
            from computed c
           where q.id = c.id
             and c.answer is not null
          returning q.id, q.correct_option
        )
        update answers a
           set is_correct = (a.choice = rq.correct_option)
          from resolved_q rq
         where a.question_id = rq.id
      `;

      // 2) Open/locked questions on FT matches where answer is now computable.
      //    Covers orphaned questions in already-resolved matchdays and late stat arrival.
      const newlyResolved = await sql<{ matchday_id: string; resolved_at: string | null }[]>`
        with computed as (
          select q.id, q.matchday_id, public.fn_question_answer(q.rule, m) as answer
          from questions q
          join matches m on m.id = q.match_id
          where q.matchday_id in ${sql(affectedMatchdayIds)}
            and m.status = 'FT'
            and q.status in ('open', 'locked')
        ), updated_q as (
          update questions q
             set correct_option = c.answer,
                 status = 'resolved'
            from computed c
           where q.id = c.id
             and c.answer is not null
          returning q.id, q.matchday_id, q.correct_option
        ), graded as (
          update answers a
             set is_correct = (a.choice = uq.correct_option)
            from updated_q uq
           where a.question_id = uq.id
          returning a.question_id
        )
        select distinct uq.matchday_id, md.resolved_at::text as resolved_at
          from updated_q uq
          join matchdays md on md.id = uq.matchday_id
      `;

      // 3) Re-resolve already-resolved matchdays that got newly-resolved questions so
      //    score_events/dice/Q are recomputed. rpc_resolve_matchday is idempotent-ish:
      //    score_events/dice use ON CONFLICT DO NOTHING; Q and resolved_at are recalculated.
      const toReResolve = newlyResolved.filter((r) => r.resolved_at !== null).map((r) => r.matchday_id);
      for (const mdId of toReResolve) {
        await sql`update matchdays set resolved_at = null where id = ${mdId} and resolved_at is not null`;
        await sql`select public.rpc_resolve_matchday(${mdId}::uuid)`;
        try { await evaluateCoachContractsForMatchday(mdId, sql); } catch (e) { errors.push(`coach-contracts:${mdId}:${e instanceof Error ? e.message : String(e)}`); }
        try {
          await sql.begin(async (tx) => {
            await ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: mdId, now: new Date() });
          });
          await markTriumphMatchdayIngestJobDone(sql, { matchdayId: mdId });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          errors.push(`triumph-achievements:${mdId}: ${msg}`);
          await markTriumphMatchdayIngestJobDone(sql, { matchdayId: mdId, error: msg });
        }
        try {
          await sql.begin(async (tx) => {
            await ingestNewYearMatchdayExactScores(tx, { matchdayId: mdId, now: new Date() });
          });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          errors.push(`new-year-exact:${mdId}: ${msg}`);
        }
        try {
          if (serverEnv().achievementsEnabled) {
            const [md] = await sql<{ season_id: string }[]>`select season_id from matchdays where id = ${mdId} limit 1`;
            await syncResolvedMatchdayAchievementMetrics(mdId, md?.season_id ?? null, sql);
          }
        } catch (e) {
          // Resolve is already committed; keep visible so operators can retry/backfill award sync.
          errors.push(
            `achievements:${mdId}: sync failed after committed resolve (award state may lag; retry sync/backfill needed): ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
    } catch (error) {
      errors.push(`regrade: ${error instanceof Error ? error.message : String(error)}`);
    }

    try {
      const advanced = await advanceMatchdays(now);
      if (!advanced.ok && advanced.errors.length > 0) {
        errors.push(`advance: ${advanced.errors.join('; ').slice(0, 300)}`);
      }
    } catch (error) {
      errors.push(`advance: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const timingInfo = `[timing:list=${tListMs}ms,enrich=${tEnrichMs}ms,db=${tDbStartMs ? Date.now() - tDbStartMs : 0}ms,clubFetched=${clubFetched},clubKept=${clubKept}]`;
  const errorText = (errors.length ? `${errors.join('; ')} ${timingInfo}` : timingInfo).slice(0, 500);

  if (syncLockSkipped) {
    await logSyncRun({
      endpoint,
      status: 'skipped',
      httpStatus: null,
      durationMs: Date.now() - startedAt,
      requestsUsed,
      error: errors.join('; ') || 'Sync already running',
      provider: 'multi',
    });
    return finish('SYNC_ALREADY_RUNNING', { error: errors.join('; ') || 'Sync already running' });
  }

  await logSyncRun({
    endpoint,
    status: 'ok',
    httpStatus,
    durationMs: Date.now() - startedAt,
    requestsUsed,
    error: errorText,
    provider: 'multi',
  });

  return {
    ok: true,
    reason: null,
    fetched: fetchedTotal,
    kept: savedMatches,
    matches: savedMatches,
    matchdays: matchdayIds.size,
    questions: createdQuestions,
    durationMs: Date.now() - startedAt,
    httpStatus,
    error: errorText,
  };
}

function hashString(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) {
    h = (Math.imul(31, h) + value.charCodeAt(i)) | 0;
  }
  return h;
}

type DayRow = {
  id: string;
  season_id: string;
  status: MatchdayStatus;
  closes_ms: number | string | null;
};

type DayMatchRow = {
  status: MatchStatus;
  kickoff_ms: number | string;
};

/**
 * Продвигает статусы матчдэев по времени и состоянию матчей.
 * Резолвит через `rpc_resolve_matchday`; после успеха триггерит гранты паков (Stage 2).
 */
export async function advanceMatchdays(now = new Date()): Promise<AdvanceReport> {
  if (!hasDatabase()) {
    return { ok: false, checked: 0, changed: 0, resolved: 0, errors: ['CONFIG_MISSING'] };
  }

  const sql = db();
  const nowMs = now.getTime();
  const report: AdvanceReport = { ok: true, checked: 0, changed: 0, resolved: 0, errors: [] };

  if (process.env.RENDER!=='true' && process.env.NODE_ENV!=='production' && process.env.BONUS2_ALLOW_BACKGROUND_JOBS === 'true') {
    try {
      const { runDailyBonus } = await import('../bonus2/apply/daily');
      await runDailyBonus('open');
    } catch { report.errors.push('bonus2: не удалось сохранить снимки дня'); }
  }
  const days = await sql<DayRow[]>`
    select
      id,
      season_id,
      status,
      (extract(epoch from closes_at) * 1000)::bigint as closes_ms
    from matchdays
    where status <> 'closed'
      and resolved_at is null
    order by game_date asc
    limit 50
  `;

  for (const day of days) {
    report.checked += 1;

    const rows = await sql<DayMatchRow[]>`
      select
        m.status,
        (extract(epoch from m.kickoff_utc) * 1000)::bigint as kickoff_ms
      from matchday_matches mm
      join matches m on m.id = mm.match_id
      where mm.matchday_id = ${day.id}
        and mm.in_scope
    `;

    const matches: DayMatch[] = rows.map((row) => ({
      status: row.status,
      kickoffMs: Number(row.kickoff_ms),
    }));

    const next = nextMatchdayStatus({
      current: day.status,
      matches,
      nowMs,
      closesAtMs: Number(day.closes_ms ?? Number.NaN),
    });

    if (next !== day.status) {
      await sql`update matchdays set status = ${next} where id = ${day.id}`;
      report.changed += 1;
    }

    if (next !== 'resolving') continue;

    // Если есть не-финальные матчи — не блокируем, но void незакрытые вопросы.
    if (!allMatchesFinal(matches)) {
      await sql`
        update questions q
           set status = 'void', correct_option = null
          from matches m
         where q.match_id = m.id
           and q.matchday_id = ${day.id}
           and m.status not in ('FT', 'PST', 'CANC', 'ABD')
           and q.status <> 'void'
      `;
    }

    try {
      const [result] = await sql<{ result: { ok?: boolean; code?: string } }[]>`
        select public.rpc_resolve_matchday(${day.id}) as result
      `;
      if (result?.result?.ok) {
        report.resolved += 1;
        try {
          const grantResult = await grantPacksForResolvedMatchday(day.id, day.season_id, sql);
          if (
            grantResult.contour === 'ambiguous' ||
            (grantResult.contour === 'none' && grantResult.reason && grantResult.reason !== 'cards_disabled')
          ) {
            // Fail-safe (Stage 2 B): no auto-grant on ambiguous/unclassified matchday.
            console.info(
              `[advanceMatchdays] pack grant skipped for ${day.id}: contour=${grantResult.contour} reason=${grantResult.reason ?? 'n/a'}`,
            );
          }
        } catch (error) {
          report.errors.push(
            `${day.id}: pack grants failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        try {
          await evaluateCoachContractsForMatchday(day.id, sql, day.season_id);
        } catch (error) {
          report.errors.push(
            `${day.id}: coach contracts failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        try {
          await sql.begin(async (tx) => {
            await ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: day.id, now });
          });
          await markTriumphMatchdayIngestJobDone(sql, { matchdayId: day.id, now });
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          report.errors.push(
            `${day.id}: triumph achievement accounting failed: ${msg}`,
          );
          await markTriumphMatchdayIngestJobDone(sql, { matchdayId: day.id, now, error: msg });
        }
        try {
          await sql.begin(async (tx) => {
            await ingestNewYearMatchdayExactScores(tx, { matchdayId: day.id, now });
          });
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          report.errors.push(`${day.id}: new-year exact scores failed: ${msg}`);
        }
        try {
          if (serverEnv().achievementsEnabled) {
            await syncResolvedMatchdayAchievementMetrics(day.id, day.season_id, sql);
          }
        } catch (error) {
          // Resolve is already committed; keep visible so operators can retry/backfill award sync.
          report.errors.push(
            `${day.id}: achievement sync failed after committed resolve (award state may lag; retry sync/backfill needed): ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      } else {
        report.errors.push(`${day.id}: ${result?.result?.code ?? 'RESOLVE_FAILED'}`);
      }
    } catch (error) {
      report.ok = false;
      report.errors.push(`${day.id}: ${(error as Error).message}`);
    }
  }

  if (process.env.RENDER!=='true' && process.env.NODE_ENV!=='production' && process.env.BONUS2_ALLOW_BACKGROUND_JOBS === 'true') {
    try {
      const { runDailyBonus } = await import('../bonus2/apply/daily');
      await runDailyBonus('settle');
    } catch { report.errors.push('bonus2: компенсации не завершены'); }
    try {
      const { runFinishedCardBonuses } = await import('../bonus2/apply/automation');
      const b2 = await runFinishedCardBonuses();
      report.errors.push(...(b2.errors ?? []));
    } catch {
      report.errors.push('bonus2: автоматическая обработка не завершена');
    }
  }
  if (report.errors.length > 0) report.ok = false;
  return report;
}
