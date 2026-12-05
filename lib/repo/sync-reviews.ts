import { db } from '@/lib/db';
import { hasDatabase } from '@/lib/env';
import { generateMatchQuestions } from '@/lib/data/questions';
import { canonicalMatchKey } from '@/lib/data/match-identity';

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

export type SyncMatchReviewRow = {
  id: string;
  season_id: string;
  matchday_id: string | null;
  provider: string;
  external_id: string;
  league_code: string | null;
  home_name: string;
  away_name: string;
  kickoff_utc: string | null;
  canonical_key_candidate: string | null;
  reason: string;
  payload: unknown;
  status: 'pending' | 'resolved' | 'ignored';
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
};

export async function listSyncMatchReviews(limit = 50): Promise<SyncMatchReviewRow[]> {
  if (!hasDatabase()) return [];
  const sql = db();
  try {
    const rows = await sql<SyncMatchReviewRow[]>`
      select id, season_id, matchday_id, provider, external_id, league_code,
             home_name, away_name, kickoff_utc::text as kickoff_utc,
             canonical_key_candidate, reason, payload, status,
             resolution_note, resolved_at::text as resolved_at, created_at::text as created_at
      from sync_match_reviews
      order by (status = 'pending') desc, created_at desc
      limit ${limit}
    `;
    return rows;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('sync_match_reviews') || msg.includes('does not exist')) return [];
    throw error;
  }
}

export async function resolveSyncMatchReview(input: {
  id: string;
  status: 'resolved' | 'ignored';
  note?: string | null;
  actorId?: string | null;
}): Promise<{ ok: boolean; reason?: string }> {
  if (!hasDatabase()) return { ok: false, reason: 'CONFIG_MISSING' };
  const sql = db();
  try {
    const rows = await sql<{ id: string }[]>`
      update sync_match_reviews
         set status = ${input.status},
             resolution_note = ${input.note ?? null},
             resolved_at = now(),
             resolved_by = ${input.actorId ?? null}::uuid,
             updated_at = now()
       where id = ${input.id}::uuid
         and status = 'pending'
      returning id
    `;
    if (!rows[0]) return { ok: false, reason: 'NOT_FOUND_OR_ALREADY_RESOLVED' };
    return { ok: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('sync_match_reviews') || msg.includes('does not exist')) return { ok: false, reason: 'TABLE_MISSING' };
    throw error;
  }
}

export async function attachSyncMatchReview(input: {
  id: string;
  actorId?: string | null;
}): Promise<{ ok: boolean; reason?: string; createdQuestions?: number; matchdayId?: string }> {
  if (!hasDatabase()) return { ok: false, reason: 'CONFIG_MISSING' };
  const sql = db();
  try {
    return await sql.begin(async (tx) => {
      const [review] = await tx<any[]>`
        select id, matchday_id, provider, external_id, status
        from sync_match_reviews
        where id = ${input.id}::uuid
        limit 1
        for update
      `;
      if (!review) return { ok: false, reason: 'NOT_FOUND' };
      if (review.status !== 'pending') return { ok: false, reason: 'ALREADY_RESOLVED' };
      if (!review.matchday_id) return { ok: false, reason: 'NO_MATCHDAY' };

      const [match] = await tx<any[]>`
        select id, provider, external_id, home_name, away_name, kickoff_utc::text as kickoff_utc
        from matches
        where provider = ${review.provider} and external_id = ${review.external_id}
        limit 1
      `;
      if (!match) return { ok: false, reason: 'MATCH_NOT_FOUND' };

      const keyRes = canonicalMatchKey({ homeName: match.home_name, awayName: match.away_name });
      const key = keyRes.key ?? null;

      await tx`
        insert into matchday_matches (matchday_id, match_id, in_scope)
        values (${review.matchday_id}, ${match.id}, true)
        on conflict (matchday_id, match_id) do update set in_scope = true
      `;
      if (key) {
        await tx`
          update matchday_matches
             set canonical_key = ${key}
           where matchday_id = ${review.matchday_id} and match_id = ${match.id}
        `;
      }

      let createdQuestions = 0;
      const existing = await tx<any[]>`
        select id from questions where matchday_id = ${review.matchday_id} and match_id = ${match.id} limit 1
      `;
      if (existing.length === 0) {
        const seed = Math.abs(hashString(`${match.provider}:${match.external_id}`));
        const generated = generateMatchQuestions({ homeName: match.home_name, awayName: match.away_name }, seed, 4);
        for (const question of generated) {
          await tx`
            insert into questions (matchday_id, match_id, kind, template, prompt, options, rule, locks_at, is_bonus, status, source)
            values (${review.matchday_id}, ${match.id}, ${question.kind}, ${(question.rule as any).type}, ${question.prompt}, ${tx.json(question.options as any)}, ${tx.json(question.rule as any)}, ${match.kickoff_utc}, ${question.isBonus}, 'open', 'auto')
          `;
          createdQuestions += 1;
        }
      }

      const totals = await tx<any[]>`
        select count(*)::int as total
        from questions q
        join matchday_matches mm on mm.match_id = q.match_id and mm.matchday_id = q.matchday_id
        where q.matchday_id = ${review.matchday_id} and q.is_bonus = false and mm.in_scope
      `;
      await tx`update matchdays set q_total = ${totals[0]?.total ?? 0} where id = ${review.matchday_id}`;

      await tx`
        update sync_match_reviews
           set status = 'resolved',
               resolution_note = ${`attached_to_matchday:${review.matchday_id}`},
               resolved_at = now(),
               resolved_by = ${input.actorId ?? null}::uuid,
               updated_at = now()
         where id = ${review.id}::uuid
      `;

      return { ok: true, createdQuestions, matchdayId: review.matchday_id as string };
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('sync_match_reviews') || msg.includes('does not exist')) return { ok: false, reason: 'TABLE_MISSING' };
    throw error;
  }
}
