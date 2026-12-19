import type { Sql, TransactionSql } from 'postgres';
import { SECRET_HUNTER_ID } from '@/lib/game/winter-trials';
import { equipChristmasThiefAuraCompat } from '@/lib/repo/winter-cosmetics';

export async function loadChristmasThiefAura(sql: Sql | TransactionSql, profileId: string) {
  const [reward] = await sql<{ grant_id: string; equipped: boolean; reward_scene_pending: boolean }[]>`
    select g.id as grant_id,
           e.grant_id is not null as equipped,
           s.seen_at is null as reward_scene_pending
      from achievement_grants g
      left join winter_aura_equipment e on e.grant_id = g.id and e.profile_id = g.profile_id
      left join achievement_unlock_seen s on s.grant_id = g.id and s.profile_id = g.profile_id
     where g.profile_id = ${profileId} and g.achievement_id = ${SECRET_HUNTER_ID}
       and g.season_id is null and g.tier = 'diamond' and g.reward_kind = 'cosmetic'
       and g.reward_status = 'issued'
  `;
  return reward;
}

export async function setChristmasThiefAura(tx: TransactionSql, profileId: string, equipped: boolean) {
  await equipChristmasThiefAuraCompat(tx, profileId, equipped);
}

export async function listEquippedWinterAuras(sql: Sql, seasonId: string): Promise<string[]> {
  const rows = await sql<{ profile_id: string }[]>`
    select equip.profile_id
      from winter_aura_equipment equip
      join season_players p on p.profile_id = equip.profile_id and p.season_id = ${seasonId}
      join achievement_grants g on g.id = equip.grant_id and g.profile_id = equip.profile_id
     where p.is_active and g.reward_status = 'issued'
       and g.achievement_id = ${SECRET_HUNTER_ID} and g.tier = 'diamond' and g.reward_kind = 'cosmetic'
       and g.season_id is null
  `;
  return rows.map(({ profile_id }) => profile_id);
}
