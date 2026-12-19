import type { Sql } from 'postgres';
import type { TacticalItem } from '@/lib/game/tactical-inventory';

export async function loadTacticalInventories(sql: Sql, seasonId: string) {
  const rows = await sql<{ profile_id: string; item: TacticalItem }[]>`
    select i.profile_id, i.item
      from season_tactical_items i
      join seasons s on s.id = i.season_id
      join season_players p on p.season_id = i.season_id and p.profile_id = i.profile_id
     where i.season_id = ${seasonId} and s.status = 'active' and p.is_active
     order by i.profile_id, i.slot
  `;
  const inventories: Record<string, TacticalItem[]> = {};
  for (const { profile_id, item } of rows) {
    (inventories[profile_id] ??= []).push(item);
  }
  return inventories;
}
