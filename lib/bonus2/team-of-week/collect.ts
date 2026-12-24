import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { db } from '@/lib/db';
import { SstatsClient } from '../client';
import { normalizeLineupPlayer } from '../performance/normalize';
import { validateLineupPayload } from '../performance/runtime_validation';
import { versionStats } from '../apply/stability';

type CollectResult = { matchId: string; flashId: string; status: 'ok' | 'skipped' | 'error'; reason?: string; players?: number; requests?: number };

export async function collectMissingTeamOfWeekSnapshots(opts?: { maxMatches?: number; maxExternalRequests?: number; campaign?: 'restore' | 'regular' }): Promise<{ enabled: boolean; results: CollectResult[]; stopReason: string; totals: { ok: number; skipped: number; errors: number; requests: number } }> {
  const enabled = process.env.BONUS2_TOTW_COLLECT_ENABLED === 'true';
  if (!enabled) return { enabled: false, results: [], stopReason: 'disabled', totals: { ok: 0, skipped: 0, errors: 0, requests: 0 } };

  const sql = db();
  // Render Free safety: small batches / bounded time by default.
  const maxMatches = Math.max(0, opts?.maxMatches ?? Number(process.env.BONUS2_TOTW_COLLECT_MAX_MATCHES ?? 5));
  const maxExternalRequests = Math.max(0, opts?.maxExternalRequests ?? Number(process.env.BONUS2_TOTW_COLLECT_MAX_REQUESTS ?? 10));
  // Historical restoration uses separate TOTW campaign cap (totw_limit/totw_reserved).
  // Regular future-week processing uses normal sync lane (global daily_limit) so exhausting
  // historical campaign never disables future weeks.
  const campaign = opts?.campaign ?? (process.env.BONUS2_TOTW_RESTORE_CAMPAIGN === 'true' ? 'restore' : 'regular');
  const lane = campaign === 'restore' ? 'totw' : 'sync';

  // Only matches that are in-scope ToW pool, finished, linked, but missing any latest valid snapshot.
  // Regular mode: recent weeks only (future weeks automation). Restore mode: full historical backlog.
  const minWeek = campaign === 'restore' ? '2000-01-01' : new Date(Date.now() - 21 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const missing = await sql<Array<{ match_id: string; flash_id: string }>>`
    select distinct m.id::text as match_id, l.game->>'flashId' as flash_id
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
    order by w.week_start asc, m.kickoff_utc asc, m.id
    limit ${maxMatches}`;

  // lane=totw (restore campaign): separate totw_reserved/totw_limit counter, does NOT touch b16_reserved.
  // lane=sync (regular future): normal global budget, no historical campaign cap.
  const client = new SstatsClient({ cacheDir: join(tmpdir(), 'fr-b21-totw'), usePersonalKey: true, lane, maxRetries: 2, timeoutMs: 20000 });
  const results: CollectResult[] = [];
  let stopReason = 'completed';
  let ok = 0, skipped = 0, errors = 0;

  for (const row of missing) {
    if (client.stats.requests >= maxExternalRequests) { stopReason = 'max_external_requests'; break; }
    try {
      const r = await client.getJson<any>('/Ls/GameLineups', { id: row.flash_id }, { force: true });
      const payload = r.data;
      if (payload?.data?.isPartial === true || payload?.data?.isComplete === false || payload?.status !== 'OK') {
        results.push({ matchId: row.match_id, flashId: row.flash_id, status: 'skipped', reason: 'payload_not_ready' });
        skipped++; continue;
      }
      const sides = payload?.data?.lineups;
      if (!Array.isArray(sides) || sides.length !== 2 || ![1, 2].every(n => sides.some((s: any) => s?.side === n))) {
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
            await sql.begin(async (tx) => {
              await versionStats(tx as any, { matchId: row.match_id } as any, stats);
            });
            playersStored++;
          } catch (e: any) {
            // per-player failures should not abort match; log as reason
            // common case: team mismatch/lock - skip
          }
        }
      }
      results.push({ matchId: row.match_id, flashId: row.flash_id, status: playersStored > 0 ? 'ok' : 'skipped', reason: playersStored > 0 ? undefined : 'no_players_stored', players: playersStored });
      if (playersStored > 0) ok++; else skipped++;
    } catch (e: any) {
      errors++;
      results.push({ matchId: row.match_id, flashId: row.flash_id, status: 'error', reason: String(e?.message || e) });
      // budget exhaustion from coordinator surfaces as status 429/local_quota; stop on it
      const msg = String(e?.message || e);
      if (/429|local_quota|local_wait_limit|global_budget_exhausted/i.test(msg)) { stopReason = 'budget_stopped'; break; }
    }
  }

  return { enabled: true, results, stopReason, totals: { ok, skipped, errors, requests: client.stats.requests } };
}
