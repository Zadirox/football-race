import type {TransactionSql} from 'postgres';
import {AppError} from '@/lib/errors';

export async function insertSecretWishScore(tx:TransactionSql, seasonId:string, profileId:string, giftId:string, points:number){
 const [created]=await tx<{id:string}[]>`insert into public.score_events(season_id,profile_id,kind,points,ref_table,ref_id) values(${seasonId}::uuid,${profileId}::uuid,'secret_wish_reward',${points},'secret_wish_gifts',${giftId}::uuid) on conflict(season_id,profile_id,kind,ref_table,ref_id) do nothing returning id`;
 const [stored]=await tx<{id:string;points:number}[]>`select id,points from public.score_events where season_id=${seasonId}::uuid and profile_id=${profileId}::uuid and kind='secret_wish_reward' and ref_table='secret_wish_gifts' and ref_id=${giftId}::uuid`;
 if(!stored||stored.points!==points)throw new AppError('CONFLICT','Сохранённая квитанция подарка не совпадает.');
 if(created)await tx`insert into public.activity_log(season_id,profile_id,kind,message) values(${seasonId}::uuid,${profileId}::uuid,'reward',${`Новогоднее чудо 2027: +${points} очков.`})`;
 return stored.id;
}
