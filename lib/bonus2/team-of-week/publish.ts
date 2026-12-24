import { db } from '@/lib/db';
import { loadSeasonPerformances } from '@/lib/repo/bonus2-analytics';
import { computeTeamOfWeekFromRows } from './compute';
import { buildTeamOfWeekSnapshot } from './snapshot';

type PublishResult = { seasonId: string; weekKey: string; action: 'published' | 'already_published' | 'invalidated' | 'skipped'; blockers?: string[] };

function evidencePayload(payload: ReturnType<typeof computeTeamOfWeekFromRows>, week: ReturnType<typeof computeTeamOfWeekFromRows>['weeks'][number], coverage: any, snapshotHash: string) {
  return {
    evidence: 'auto_totw_v1',
    source: 'automatic',
    criteriaVersion: payload.criteriaVersion,
    formation: week.formation,
    weekKey: week.weekKey,
    slots: week.slots,
    coverage: coverage ?? null,
    snapshotHash,
    generatedAt: payload.generatedAt,
  };
}

export async function refreshTeamOfWeekPublications(seasonId: string): Promise<PublishResult[]> {
  const sql = db();
  const { seasonRows, weekMatches, autoCoveredWeeks, coverageByWeek } = await loadSeasonPerformances(seasonId);
  const payload = computeTeamOfWeekFromRows(seasonRows as any, weekMatches as any, new Date().toISOString(), { approvedWeeks: autoCoveredWeeks as any });
  const results: PublishResult[] = [];

  for (const w of payload.weeks) {
    const cov = (coverageByWeek as any).get(w.weekKey);
    const snap = buildTeamOfWeekSnapshot(payload as any, w as any);
    if (!snap.publishAllowed) {
      // if previously auto-published but now invalid, record invalidation (no delete of history)
      const existing = await sql<Array<{ publication_source: string; snapshot_hash: string | null; approved_version: string }>>`
        select publication_source, snapshot_hash, approved_version from bonus2_week_publications
        where season_id=${seasonId} and week_start=${w.weekKey}::date limit 1`;
      if (existing[0]?.publication_source === 'automatic') {
        await sql`insert into bonus2_week_publication_history (season_id, week_start, action, publication_source, approved_version, snapshot_hash, payload_json, coverage_evidence)
          values (${seasonId}, ${w.weekKey}::date, 'invalidated', 'automatic', ${payload.criteriaVersion}, ${snap.snapshotHash}, ${sql.json({blockers:snap.publishBlockers, coverage: cov ?? null}) as any}, ${`invalidated:${snap.publishBlockers.join(',')}`})
          on conflict do nothing`;
        results.push({ seasonId, weekKey: w.weekKey, action: 'invalidated', blockers: snap.publishBlockers });
      } else {
        results.push({ seasonId, weekKey: w.weekKey, action: 'skipped', blockers: snap.publishBlockers });
      }
      continue;
    }

    const payloadJson = evidencePayload(payload, w as any, cov ?? null, snap.snapshotHash);
    const evidence = JSON.stringify(payloadJson);
    const existing = await sql<Array<{ approved_version: string; coverage_evidence: string | null; publication_source: string; snapshot_hash: string | null }>>`
      select approved_version, coverage_evidence, publication_source, snapshot_hash from bonus2_week_publications
      where season_id=${seasonId} and week_start=${w.weekKey}::date limit 1`;

    if (existing[0]?.publication_source === 'manual') {
      // Never overwrite a real manual publication.
      results.push({ seasonId, weekKey: w.weekKey, action: 'skipped', blockers: ['manual_publication_exists'] });
      continue;
    }

    if (existing[0]?.approved_version === payload.criteriaVersion && existing[0]?.snapshot_hash === snap.snapshotHash && existing[0]?.publication_source === 'automatic') {
      results.push({ seasonId, weekKey: w.weekKey, action: 'already_published' });
      continue;
    }

    const action = existing[0] ? 'republished' : 'published';
    await sql.begin(async (tx) => {
      await tx`
        insert into bonus2_week_publications (season_id, week_start, approved_version, coverage_evidence, approved_by, approved_at, publication_source, snapshot_hash, payload_json)
        values (${seasonId}, ${w.weekKey}::date, ${payload.criteriaVersion}, ${evidence}, null, now(), 'automatic', ${snap.snapshotHash}, ${tx.json(payloadJson) as any})
        on conflict (season_id, week_start) do update
          set approved_version=excluded.approved_version,
              coverage_evidence=excluded.coverage_evidence,
              approved_by=null,
              approved_at=now(),
              publication_source='automatic',
              snapshot_hash=excluded.snapshot_hash,
              payload_json=excluded.payload_json`;
      await tx`insert into bonus2_week_publication_history (season_id, week_start, action, publication_source, approved_version, snapshot_hash, payload_json, coverage_evidence)
        values (${seasonId}, ${w.weekKey}::date, ${action}, 'automatic', ${payload.criteriaVersion}, ${snap.snapshotHash}, ${tx.json(payloadJson) as any}, ${evidence})
        on conflict (season_id, week_start, action, publication_source, approved_version, coalesce(snapshot_hash, '')) do nothing`;
      await tx`update bonus2_week_review set covered=true where season_id=${seasonId} and week_start=${w.weekKey}::date`;
    });
    results.push({ seasonId, weekKey: w.weekKey, action: action as PublishResult['action'] });
  }
  return results;
}

export async function refreshAllTeamOfWeekPublications(): Promise<PublishResult[]> {
  const sql = db();
  const seasons = await sql<Array<{ season_id: string }>>`select distinct season_id::text as season_id from bonus2_week_review`;
  const out: PublishResult[] = [];
  for (const s of seasons) {
    try {
      out.push(...await refreshTeamOfWeekPublications(s.season_id));
    } catch (e: any) {
      out.push({ seasonId: s.season_id, weekKey: '*', action: 'skipped', blockers: [String(e?.message || e)] });
    }
  }
  return out;
}
