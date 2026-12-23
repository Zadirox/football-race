import { closeDb, db } from '@/lib/db';
import { ensureSecretHunterSantaReward, reconcileWinterTrialProgress } from '@/lib/repo/winter-trial-progress';

type Candidate = { profile_id: string; nickname: string | null; wins: number; has_foundation: boolean; has_chest: boolean };

async function main() {
  const apply = process.argv.includes('--apply');
  const sql = db();
  const candidates = await sql<Candidate[]>`
    with win_counts as (
      select profile_id, count(distinct trial_id)::int as wins
      from public.winter_trial_wins
      group by profile_id
      having count(distinct trial_id) >= 8
    ), santa as (
      select f.profile_id, true as has_foundation, (f.chest_id is not null) as has_chest
      from public.new_year_campaign_foundations f
      where f.campaign_id = 'ny2027' and f.foundation_key = 'secret_hunter'
    )
    select w.profile_id, p.nickname, w.wins,
           coalesce(s.has_foundation, false) as has_foundation,
           coalesce(s.has_chest, false) as has_chest
    from win_counts w
    left join public.profiles p on p.id = w.profile_id
    left join santa s on s.profile_id = w.profile_id
    where coalesce(s.has_chest, false) = false
    order by w.profile_id
  `;

  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', affected: candidates.length, candidates }, null, 2));
  if (!apply) {
    console.log('Dry run only. Re-run with --apply to perform idempotent recovery (requires owner permission).');
    return;
  }

  for (const c of candidates) {
    const result = await sql.begin(async (tx) => {
      await reconcileWinterTrialProgress(tx, c.profile_id);
      const [after] = await tx<{ chest_id: string | null }[]>`
        select chest_id from public.new_year_campaign_foundations
        where campaign_id='ny2027' and profile_id=${c.profile_id} and foundation_key='secret_hunter' limit 1`;
      return after ?? null;
    });
    console.log(JSON.stringify({ profile_id: c.profile_id, nickname: c.nickname, recovered: result }));
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => closeDb().catch(() => {}));
