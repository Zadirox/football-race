import type { TransactionSql } from 'postgres';
import type { WishDeliveryAdapter } from '@/lib/repo/secret-wish';
import { WISH_EVENT_ID } from './model';
import { COLLECTIONS, MULTIPLIERS } from './domain';
import {issueSecretWishIconReceipt} from './icons';
import {issueSupplyReceipt} from './supply';
import {insertSecretWishScore} from './score';
import { AppError } from '@/lib/errors';

/** Gold delivery uses the game's active season ledger inside the locked claim transaction. */
export const issueSecretWishGoldReceipt:WishDeliveryAdapter=async(tx:TransactionSql,input)=>{
 const {profileId,giftId,sourceKey,plan}=input;
 if(plan.category!=='gold')throw new AppError('DELIVERY_PENDING','Право на подарок сохранено. Выдача ожидает проверки.');
 if(plan.id!==giftId||sourceKey!==`${WISH_EVENT_ID}:${profileId}:${plan.slot}`||!plan.opened||!plan.multiplier||!MULTIPLIERS.includes(plan.multiplier)||plan.rewards.length!==1||plan.rewards[0]?.kind!=='points'||plan.rewards[0].amount!==1000*plan.multiplier)throw new AppError('CONFLICT','Подключение этой категории наград ещё не подтверждено.');
 const points=1000*plan.multiplier;
 // Only the legitimate active season with this active participant. Do not
 // silently choose between candidate seasons if data is contradictory.
 const seasons=await tx<{season_id:string}[]>`select sp.season_id from public.season_players sp join public.seasons s on s.id=sp.season_id where sp.profile_id=${profileId}::uuid and sp.is_active and s.status='active' for update of sp`;
 if(seasons.length!==1)throw new AppError('CONFLICT','Не найден однозначный активный сезон для подарка.');
 const seasonId=seasons[0]!.season_id;
 if (plan.resolvedSeasonId&&plan.resolvedSeasonId!==seasonId) throw new AppError('DELIVERY_PENDING');
 return `score:${await insertSecretWishScore(tx,seasonId,profileId,giftId,points)}`;
};

/** The grant represents ownership of all four pieces of the approved collection. */
export const issueSecretWishReceipt:WishDeliveryAdapter=async(tx,input)=>{
 const {profileId,giftId,sourceKey,plan}=input;
 if (plan.category==='gold') return issueSecretWishGoldReceipt(tx,input);
 if (plan.category==='icons') return issueSecretWishIconReceipt(tx,input);
 if (plan.category==='jackpot'||plan.category==='miracle') return issueSupplyReceipt(tx,input);
 if (plan.category!=='collection') throw new AppError('DELIVERY_PENDING');
 const collection=plan.collection;
 if (!collection || !COLLECTIONS.includes(collection) || plan.id!==giftId || !plan.opened ||
     sourceKey!==`${WISH_EVENT_ID}:${profileId}:${plan.slot}` || plan.rewards.length!==1 ||
     plan.rewards[0]?.kind!=='collection' || plan.rewards[0].collection!==collection || plan.rewards[0].amount!==1) {
  throw new AppError('CONFLICT','Сохранённый план коллекции некорректен.');
 }
 const [grant]=await tx<{gift_id:string}[]>`
  insert into public.secret_wish_collection_grants(profile_id, collection_key, gift_id)
  values(${profileId}::uuid,${collection},${giftId}::uuid)
  on conflict (profile_id, collection_key) do nothing returning gift_id`;
 if (!grant) throw new AppError('DELIVERY_PENDING','Право на подарок сохранено. Выдача ожидает проверки коллекции.');
 return `collection:${grant.gift_id}`;
};
