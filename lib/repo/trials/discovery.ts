import type { Sql, TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { LARGE_SEASON_ROUTE, WINTER_CHAPTER } from '@/lib/game/season-route';
import type { WinterTrialId } from '@/lib/game/winter-trials';

type DiscoveryRow = { trial_id: WinterTrialId; discovered_at: Date };

/**
 * The map activation is the only way to discover a trial. It is idempotent:
 * replaying an unlocked easter egg never creates a second discovery and never
 * fails. The server still checks that the caller is a player who has entered
 * the winter chapter, so a forged action without map progress is rejected.
 */
export async function discoverWinterTrial(
  tx: TransactionSql,
  profileId: string,
  trialId: WinterTrialId,
): Promise<DiscoveryRow> {
  const [player] = await tx<{ id: string; role: string }[]>`
    select p.id, p.role
      from profiles p
     where p.id = ${profileId}
     for update of p
  `;
  if (!player || player.role === 'spectator') {
    throw new AppError('FORBIDDEN', 'Эта находка доступна только активному участнику сезона.');
  }

  const [season] = await tx<{ position: number; route_version: string }[]>`
    select coalesce(sp.position, 0) as position, s.route_version
      from season_players sp
      join seasons s on s.id = sp.season_id
     where sp.profile_id = ${profileId}
       and sp.is_active = true
       and s.status = 'active'
     limit 1
  `;
  if (!season || season.route_version !== LARGE_SEASON_ROUTE.version) {
    throw new AppError('FORBIDDEN', 'Эта находка доступна только активному участнику сезона.');
  }
  if (season.position < WINTER_CHAPTER.firstCell) {
    throw new AppError('CHAPTER_NOT_OPEN', 'Эта находка пока недоступна на твоём маршруте.');
  }

  const [inserted] = await tx<DiscoveryRow[]>`
    insert into winter_trial_discoveries (profile_id, trial_id)
    values (${profileId}, ${trialId})
    on conflict (profile_id, trial_id) do nothing
    returning trial_id, discovered_at
  `;
  if (inserted) return inserted;

  const [existing] = await tx<DiscoveryRow[]>`
    select trial_id, discovered_at
      from winter_trial_discoveries
     where profile_id = ${profileId} and trial_id = ${trialId}
  `;
  if (!existing) throw new AppError('CONFLICT');
  return existing;
}

export async function loadTrialDiscoveries(sql: Sql | TransactionSql, profileId: string) {
  const rows = await sql<{ trial_id: WinterTrialId }[]>`
    select trial_id from winter_trial_discoveries where profile_id = ${profileId}
  `;
  return rows.map((row) => row.trial_id);
}
