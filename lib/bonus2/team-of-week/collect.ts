import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { liveImpactEnabled } from '../live-flags';
import { db } from '@/lib/db';
import { SstatsClient } from '../client';
import { normalizeLineupPlayer } from '../performance/normalize';
import { validateLineupPayload } from '../performance/runtime_validation';
import { versionStats } from '../apply/stability';

type CollectResult = { matchId: string; flashId: string; status: 'ok' | 'skipped' | 'error'; reason?: string; players?: number; requests?: number };
type Lane = 'sync' | 'totw';

async function hasAttemptTable(sql: any) {
  try { await sql`select 1 from bonus2_totw_collect_attempts limit 1`; return true; } catch { return false; }
}

async function markAttempt(sql: any, enabled: boolean, matchId: string, status: string, reason: string, retrySec: number | null) {
  if (!enabled) return;
  try {
    await sql`insert into bonus2_totw_collect_attempts(match_id,attempts,last_attempt_at,next_attempt_at,last_reason,last_status)
      values (${matchId}::uuid,1,now(),${retrySec==null ? sql`'infinity'::timestamptz` : sql`now() + (${retrySec}::int * interval '1 second')`},${reason.slice(0,300)},${status})
      on conflict (match_id) do update set
        attempts=bonus2_totw_collect_attempts.attempts+1,
        last_attempt_at=now(),
        next_attempt_at=${retrySec==null ? sql`'infinity'::timestamptz` : sql`now() + (${retrySec}::int * interval '1 second')`},
        last_reason=excluded.last_reason,
        last_status=excluded.last_status`;
  } catch { /* rollout-safe: table may be missing */ }
}

async function collectLane(opts: {
  sql: any;
  client: SstatsClient;
  maxMatches: number;
  maxExternalRequests: number;
  campaign: 'restore' | 'regular';
  attemptsEnabled: boolean;
}): Promise<{ results: CollectResult[]; stopReason: string; ok: number; skipped: number; errors: number }> {
  const { sql, client, maxMatches, maxExternalRequests, campaign, attemptsEnabled } = opts;
  // Regular mode: recent weeks only (never starved). Restore mode: full historical backlog.
  const minWeek = campaign === 'restore' ? '2000-01-01' : new Date(Date.now() - 21 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const missing = attemptsEnabled
    ? await sql<Array<{ match_id: string; flash_id: string }>>`
      select distinct m.id::text as match_id, l.game->>'flashId' as flash_id,
        w.week_start,m.kickoff_utc
      from bonus2_week_review w
      join matchdays md on md.season_id = w.season_id
      join matchday_matches mm on mm.matchday_id = md.id and mm.in_scope
      join matches m on m.id = mm.match_id
        and date_trunc('week', m.kickoff_utc at time zone 'Europe/Moscow')::date = w.week_start
      join bonus2_match_links l on l.match_id = m.id and l.revoked_at is null
      left join bonus2_totw_collect_attempts a on a.match_id = m.id
      where m.status = 'FT'
        and w.week_start >= ${minWeek}::date
        and l.game->>'flashId' is not null and l.game->>'flashId' <> ''
        and not exists (
          select 1 from player_match_stat_snapshots s
          where s.provider_match_id = l.game->>'flashId' and s.is_latest and s.validation_status = 'valid'
        )
        and (a.next_attempt_at is null or a.next_attempt_at <= now())
      order by ${campaign === 'restore' ? sql`w.week_start asc` : sql`w.week_start desc`}, m.kickoff_utc ${campaign === 'restore' ? sql`asc` : sql`desc`}, match_id
      limit ${maxMatches}`
    : await sql<Array<{ match_id: string; flash_id: string }>>`
      select distinct m.id::text as match_id, l.game->>'flashId' as flash_id,
        w.week_start,m.kickoff_utc
      from bonus2_week_review w
      join matchdays md on md.season_id = w.season_id
      join matchday_matches mm on mm.matchday_id = md.id and mm.in_scope
      join matches m on m.id = mm.match_id
        and date_trunc('week', m.kickoff_utc at time zone 'Europe/Moscow')::date = w.week_start
      join bonus2_match_links l on l.match_id = m.id and l.revoked_at is null
      where m.status = 'FT'
        and w.week_start >= ${minWeek}::date
        and l.game->>'flashId' is not null and l.game->>'flashId' <> ''
        and not exists (
          select 1 from player_match_stat_snapshots s
          where s.provider_match_id = l.game->>'flashId' and s.is_latest and s.validation_status = 'valid'
        )
      order by ${campaign === 'restore' ? sql`w.week_start asc` : sql`w.week_start desc`}, m.kickoff_utc ${campaign === 'restore' ? sql`asc` : sql`desc`}, match_id
      limit ${maxMatches}`;

  const results: CollectResult[] = [];
  let stopReason = 'completed';
  let ok = 0, skipped = 0, errors = 0;

  for (const row of missing) {
    if (client.stats.requests >= maxExternalRequests) { stopReason = 'max_external_requests'; break; }
    try {
      const r = await client.getJson<any>('/Ls/GameLineups', { id: row.flash_id }, { force: true });
      const payload = r.data;
      if (payload?.data?.isPartial === true || payload?.data?.isComplete === false || payload?.status !== 'OK') {
        // B22 item 4: do not request infinitely; back off unavailable payload.
        await markAttempt(sql, attemptsEnabled, row.match_id, 'not_ready', 'payload_not_ready', 6 * 3600);
        results.push({ matchId: row.match_id, flashId: row.flash_id, status: 'skipped', reason: 'payload_not_ready' });
        skipped++; continue;
      }
      const sides = payload?.data?.lineups;
      if (!Array.isArray(sides) || sides.length !== 2 || ![1, 2].every(n => sides.some((s: any) => s?.side === n))) {
        await markAttempt(sql, attemptsEnabled, row.match_id, 'invalid', 'invalid_lineups_shape', 12 * 3600);
        results.push({ matchId: row.match_id, flashId: row.flash_id, status: 'skipped', reason: 'invalid_lineups_shape' });
        skipped++; continue;
      }
      let playersStored = 0;
      for (const side of sides) {
        if (side?.gameId !== row.flash_id || !Array.isArray(side?.players) || !validateLineupPayload({ data: side.players }).ok) continue;
        for (const p of side.players) {
          const stats = normalizeLineupPlayer(p, {
            provider: 'sstats',
            providerMatchId: row.flash_id,
            teamId: side.teamId != null ? String(side.teamId) : null,
            teamName: side.teamName ?? null,
            rawRef: 'totw_collect',
          });
          if (!stats.providerPlayerId) continue;
          try {
            await sql.begin(async (tx: any) => {
              await versionStats(tx as any, { matchId: row.match_id } as any, stats);
            });
            playersStored++;
          } catch (e: any) {
            // per-player failures should not abort match
          }
        }
      }
      if (playersStored > 0) {
        await markAttempt(sql, attemptsEnabled, row.match_id, 'ok', 'stored', null);
        results.push({ matchId: row.match_id, flashId: row.flash_id, status: 'ok', players: playersStored });
        ok++;
      } else {
        // No usable player stats: back off to avoid infinite retries, but do not block queue.
        await markAttempt(sql, attemptsEnabled, row.match_id, 'empty', 'no_players_stored', 12 * 3600);
        results.push({ matchId: row.match_id, flashId: row.flash_id, status: 'skipped', reason: 'no_players_stored', players: playersStored });
        skipped++;
      }
    } catch (e: any) {
      errors++;
      const msg = String(e?.message || e);
      // budget exhaustion: stop this lane, don't mark as permanent failure.
      if (/429|local_quota|local_wait_limit|global_budget_exhausted/i.test(msg)) {
        await markAttempt(sql, attemptsEnabled, row.match_id, 'deferred', 'budget', 10 * 60);
        results.push({ matchId: row.match_id, flashId: row.flash_id, status: 'error', reason: msg });
        stopReason = 'budget_stopped';
        break;
      }
      await markAttempt(sql, attemptsEnabled, row.match_id, 'error', msg.slice(0, 300), 6 * 3600);
      results.push({ matchId: row.match_id, flashId: row.flash_id, status: 'error', reason: msg });
    }
  }

  return { results, stopReason, ok, skipped, errors };
}

export async function collectMissingTeamOfWeekSnapshots(opts?: { maxMatches?: number; maxExternalRequests?: number; campaign?: 'restore' | 'regular' | 'both' }): Promise<{ enabled: boolean; results: CollectResult[]; stopReason: string; totals: { ok: number; skipped: number; errors: number; requests: number }; passes?: Array<{ campaign: string; stopReason: string; ok: number; skipped: number; errors: number; requests: number }> }> {
  const enabled = process.env.BONUS2_TOTW_COLLECT_ENABLED === 'true';
  if (!enabled) return { enabled: false, results: [], stopReason: 'disabled', totals: { ok: 0, skipped: 0, errors: 0, requests: 0 } };

  const sql = db();
  // B22: bounded batches, larger safe defaults for full recovery (owner-authorized). Env can override.
  const maxMatches = Math.max(0, opts?.maxMatches ?? Number(process.env.BONUS2_TOTW_COLLECT_MAX_MATCHES ?? 25));
  const maxExternalRequests = Math.max(0, opts?.maxExternalRequests ?? Number(process.env.BONUS2_TOTW_COLLECT_MAX_REQUESTS ?? 40));
  const attemptsEnabled = await hasAttemptTable(sql);

  // B22 item 3: current weeks must never starve behind historical restore.
  // Default: run regular (recent) pass first, then restore pass if campaign enabled and budget remains.
  const restoreEnabled = process.env.BONUS2_TOTW_RESTORE_CAMPAIGN === 'true';
  const requested = opts?.campaign;
  const passes: Array<{ campaign: 'regular' | 'restore'; lane: Lane }> = [];
  if (requested === 'regular') passes.push({ campaign: 'regular', lane: 'sync' });
  else if (requested === 'restore') passes.push({ campaign: 'restore', lane: 'totw' });
  else {
    passes.push({ campaign: 'regular', lane: 'sync' });
    if (restoreEnabled || requested === 'both') passes.push({ campaign: 'restore', lane: 'totw' });
  }

  const results: CollectResult[] = [];
  const passStats: Array<{ campaign: string; stopReason: string; ok: number; skipped: number; errors: number; requests: number }> = [];
  let stopReason = 'completed';
  let totalOk = 0, totalSkipped = 0, totalErrors = 0;
  let requestsUsed = 0;

  for (const pass of passes) {
    const remainingReq = Math.max(0, maxExternalRequests - requestsUsed);
    const remainingMatches = Math.max(0, maxMatches - results.length);
    if (remainingReq <= 0 || remainingMatches <= 0) { stopReason = 'max_external_requests'; break; }
    const client = new SstatsClient({ cacheDir: join(tmpdir(), 'fr-b22-totw-' + pass.campaign), usePersonalKey: true, lane: (await liveImpactEnabled(sql)) && pass.lane==='sync'?'recovery':pass.lane, maxRetries: 2, timeoutMs: 20000 });
    const r = await collectLane({ sql, client, maxMatches: remainingMatches, maxExternalRequests: remainingReq, campaign: pass.campaign, attemptsEnabled });
    requestsUsed += client.stats.requests;
    totalOk += r.ok; totalSkipped += r.skipped; totalErrors += r.errors;
    results.push(...r.results);
    passStats.push({ campaign: pass.campaign, stopReason: r.stopReason, ok: r.ok, skipped: r.skipped, errors: r.errors, requests: client.stats.requests });
    if (r.stopReason === 'budget_stopped' || r.stopReason === 'max_external_requests') { stopReason = r.stopReason; break; }
  }

  return { enabled: true, results, stopReason, totals: { ok: totalOk, skipped: totalSkipped, errors: totalErrors, requests: requestsUsed }, passes: passStats };
}
