import type { Sql, TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { CHRISTMAS_SLOTS, type ChristmasEquipment, type ChristmasSlot } from '@/lib/secret-wish/identity';
import type { WishCollection } from '@/lib/secret-wish/model';

type Query=Sql|TransactionSql;
export async function readChristmasEquipment(sql:Query,ids:string[]) {
  const equipment=new Map<string,ChristmasEquipment>();
  if (!ids.length) return equipment;
  const rows=await sql<{profile_id:string;slot:ChristmasSlot;collection_key:WishCollection}[]>`
    select profile_id,slot,collection_key from public.secret_wish_collection_equipment where profile_id in ${sql(ids)}`;
  for(const row of rows) {
    const slots=equipment.get(row.profile_id)??{};
    slots[row.slot]=row.collection_key;
    equipment.set(row.profile_id,slots);
  }
  return equipment;
}

export async function readOwnChristmasEquipment(sql:Query,profileId:string) {
  const rows=await sql<{collection_key:WishCollection}[]>`
    select collection_key from public.secret_wish_collection_grants where profile_id=${profileId}::uuid order by collection_key`;
  const equipment=await readChristmasEquipment(sql,[profileId]);
  return {collections:rows.map(row=>row.collection_key),slots:equipment.get(profileId)??{}};
}

export async function changeChristmasEquipment(tx:TransactionSql,profileId:string,slot:ChristmasSlot|'all',collection:WishCollection|null) {
  const [profile]=await tx`select id from public.profiles where id=${profileId}::uuid and role<>'spectator' for update`;
  if (!profile) throw new AppError('FORBIDDEN');
  const slots=slot==='all'?CHRISTMAS_SLOTS:[slot];
  if (collection===null) {
    await tx`delete from public.secret_wish_collection_equipment where profile_id=${profileId}::uuid and slot in ${tx(slots)}`;
  } else {
    const [grant]=await tx`select collection_key from public.secret_wish_collection_grants
      where profile_id=${profileId}::uuid and collection_key=${collection}`;
    if (!grant) throw new AppError('FORBIDDEN','Эта коллекция ещё не получена.');
    await tx`insert into public.secret_wish_collection_equipment ${tx(slots.map(value=>({profile_id:profileId,slot:value,collection_key:collection})))}
      on conflict (profile_id,slot) do update set collection_key=excluded.collection_key`;
  }
  return readOwnChristmasEquipment(tx,profileId);
}
