import { randomInt } from 'node:crypto';
import type { TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import type { WishDeliveryAdapter, WishPlanResolver } from '@/lib/repo/secret-wish';
import type {CardRarity} from '@/lib/types';
import { WISH_EVENT_ID } from './model';
import { findOwnedDreamTransferInstance, readDreamTransferIdentityGroups, type GuardQuery } from '@/lib/repo/dream-transfer-pack-guard';
import { planUniqueIconBonusRows } from './icon-conflict';

type Template = { id: string; canonical: string; club_id: string | null; rarity: CardRarity };
const pending = () => new AppError('DELIVERY_PENDING', 'Выдача карточек ожидает проверки.');

export async function lockOwner(tx: TransactionSql, profileId: string) {
  // Ownership inserts take a foreign-key lock on this same profile.
  const [owner] = await tx`select id from public.profiles where id=${profileId}::uuid and role<>'spectator' for update`;
  if (!owner) throw new AppError('FORBIDDEN');
  const [season, other] = await tx<{ season_id: string }[]>`
    select sp.season_id from public.season_players sp join public.seasons s on s.id=sp.season_id
    where sp.profile_id=${profileId}::uuid and sp.is_active and s.status='active' order by sp.season_id`;
  if (!season || other) throw pending();
  return season.season_id;
}

export async function activeTemplates(tx: TransactionSql) {
  return tx<Template[]>`
    select distinct on (coalesce(c.player_id::text,c.id::text)) c.id, coalesce(c.player_id::text,c.id::text) as canonical, c.club_id, c.rarity
    from public.cards c join public.card_sets s on s.id=c.set_id
    where s.kind='club' and s.is_active order by coalesce(c.player_id::text,c.id::text), c.rating desc nulls last,c.id`;
}

export async function ownedTemplates(tx: TransactionSql, profileId: string, seasonId: string) {
  return tx<{id: string; card_id: string; canonical: string}[]>`
    select ci.id, ci.card_id, coalesce(c.player_id::text,c.id::text) as canonical from public.card_instances ci
    join public.cards c on c.id=ci.card_id where ci.owner_id=${profileId}::uuid and ci.season_id=${seasonId}::uuid
    order by ci.created_at, ci.id`;
}

export const resolveSecretWishIcons: WishPlanResolver = async (tx, {profileId,plan,prior,iconPolicy}) => {
  if (plan.category !== 'icons') return plan;
  const season = await lockOwner(tx,profileId);
  const catalog = await activeTemplates(tx);
  const main = catalog.find(card=>card.id===plan.playerId);
  if (!main) throw pending();
  const owned = await ownedTemplates(tx,profileId,season);
  const alreadyOwned=!!await findOwnedDreamTransferInstance(tx as unknown as GuardQuery,profileId,season,main.id);
  if (iconPolicy?.replacementRarity && alreadyOwned) {
    throw new AppError('CONFLICT_RETRY','Футболист уже появился в твоей коллекции. Обнови список и выбери другого той же редкости.');
  }
  const reserved = new Set(prior?.rewards.flatMap(row=>{
    const card=catalog.find(candidate=>candidate.id===row.playerId);
    return card?[card.canonical]:[];
  }));
  if (reserved.has(main.canonical)) throw new AppError('CONFLICT','Выбери другого доступного футболиста.');
  const identities=await readDreamTransferIdentityGroups(tx as unknown as GuardQuery);
  const identity=(card:Template)=>identities.get(card.id)??card.canonical;
  const priorIds=new Set(prior?.rewards.flatMap(row=>row.playerId?[identities.get(row.playerId)??row.playerId]:[]));
  const excluded = new Set([identity(main),...priorIds,...owned.map(card=>identities.get(card.card_id)??card.canonical)]);
  if (iconPolicy) {
    const bonus = planUniqueIconBonusRows({
      mainId:main.id,
      policy:{...iconPolicy,forbiddenBonusKeys:[...iconPolicy.forbiddenBonusKeys,...excluded]},
      players:catalog.map(card=>({id:card.id,club:card.club_id??'',rarity:card.rarity,name:'',position:'',rating:0})),
      identities:Object.fromEntries(catalog.map(card=>[card.id,identity(card)])),
      randomIndex:randomInt,
    });
    return {
      ...plan,resolvedSeasonId:season,alreadyOwned,
      rewards:[
        {...plan.rewards[0]!,label:alreadyOwned?'Оформление существующей карточки':'Карточка CHRISTMAS ICONS 2027'},
        ...bonus.map(row=>({...row,label:'Новый футболист'})),
      ],
    };
  }
  const clubs = new Map<string,Map<string,Template>>();
  for(const card of catalog) {
    if (!card.club_id || excluded.has(identity(card))) continue;
    const pool=clubs.get(card.club_id)??new Map<string,Template>();
    if (!pool.has(identity(card))) pool.set(identity(card),card);
    clubs.set(card.club_id,pool);
  }
  const pools=[...clubs.values()].filter(pool=>pool.size>=2);
  if (!pools.length) throw pending();
  const pool=[...pools[randomInt(pools.length)]!.values()];
  const [first]=pool.splice(randomInt(pool.length),1);
  const second=pool[randomInt(pool.length)]!;
  return {...plan,resolvedSeasonId:season,alreadyOwned,rewards:[
    {...plan.rewards[0]!,label:alreadyOwned?'Оформление существующей карточки':'Карточка CHRISTMAS ICONS 2027'},
    ...[first!,second].map(card=>({kind:'player' as const,label:'Новый футболист',amount:1,playerId:card.id})),
  ]};
};

export const issueSecretWishIconReceipt: WishDeliveryAdapter = async (tx,{profileId,giftId,sourceKey,plan})=>{
  if (plan.category!=='icons' || !plan.opened || plan.id!==giftId ||
      sourceKey!==`${WISH_EVENT_ID}:${profileId}:${plan.slot}` || plan.rewards.length!==3) throw pending();
  const [icon,first,second]=plan.rewards;
  if (icon?.kind!=='icon'||icon.playerId!==plan.playerId||first?.kind!=='player'||second?.kind!=='player'||
      plan.rewards.some(reward=>reward.amount!==1)) throw pending();
  const season=await lockOwner(tx,profileId);
  if (season!==plan.resolvedSeasonId) throw pending();
  const catalog=await activeTemplates(tx);
  const main=catalog.find(card=>card.id===icon.playerId);
  const one=catalog.find(card=>card.id===first.playerId);
  const two=catalog.find(card=>card.id===second.playerId);
  if (!main || !one?.club_id || !two || one.club_id!==two.club_id ||
      new Set([main.canonical,one.canonical,two.canonical]).size!==3) throw pending();
  const guard=tx as unknown as GuardQuery;
  const identities=await readDreamTransferIdentityGroups(guard);
  const identity=(id:string)=>identities.get(id)??id;
  if (new Set([main.id,one.id,two.id].map(identity)).size!==3) throw pending();
  const owned=await ownedTemplates(tx,profileId,season);
  const existing=await findOwnedDreamTransferInstance(guard,profileId,season,main.id);
  if ((plan.alreadyOwned && !existing) || owned.some(card=>[identity(one.id),identity(two.id)].includes(identity(card.card_id)))) throw pending();
  const additions=existing?[one,two]:[main,one,two];
  const inserted=await tx<{id:string;card_id:string}[]>`
    insert into public.card_instances ${tx(additions.map(card=>({card_id:card.id,owner_id:profileId,season_id:season,obtained_from:'reward'})))}
    on conflict (owner_id,season_id,card_id) do nothing returning id,card_id`;
  const instance=existing?.instance_id??inserted.find(card=>card.card_id===main.id)?.id;
  if (inserted.length!==additions.length || !instance) throw pending();
  const [grant]=await tx<{gift_id:string}[]>`
    insert into public.secret_wish_icon_grants(profile_id,canonical_key,card_instance_id,gift_id)
    values(${profileId}::uuid,${main.canonical},${instance}::uuid,${giftId}::uuid)
    on conflict (profile_id,canonical_key) do nothing returning gift_id`;
  if (!grant) throw pending();
  return {receipt:`icons:${grant.gift_id}`,resources:{iconInstanceId:instance,bonusInstanceIds:inserted.filter(card=>card.id!==instance).map(card=>card.id)}};
};
