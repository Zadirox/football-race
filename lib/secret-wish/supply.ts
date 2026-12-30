import { randomInt } from 'node:crypto';
import type { TransactionSql } from 'postgres';
import { AppError } from '@/lib/errors';
import { CLUB_RARITY_ODDS } from '@/lib/game/cards';
import { TACTICAL_ITEM_IDS, type TacticalItem } from '@/lib/game/tactical-inventory';
import { rollTacticalItem, TRIUMPH_CHEST_RULES_VERSION } from '@/lib/game/triumph-chests';
import { WINTER_ORDINARY_COSMETIC_CATALOG, getWinterOrdinaryCosmeticEntry } from '@/lib/game/winter-cosmetic-catalog';
import { getActiveClubPack } from '@/lib/repo/cards';
import { deliverOneTactical } from '@/lib/repo/triumph-chests';
import { grantWinterCosmeticItem } from '@/lib/repo/winter-cosmetics';
import type { WishDeliveryAdapter, WishPlanResolver } from '@/lib/repo/secret-wish';
import { JACKPOT_COUNTS, MIRACLE_COUNTS } from './domain';
import { activeTemplates, lockOwner, ownedTemplates, resolveSecretWishIcons } from './icons';
import { WISH_EVENT_ID, type WishRewardKind, type WishRewardLine } from './model';
import { insertSecretWishScore } from './score';

const dice=(n:number)=>randomInt(n);
const pending=()=>new AppError('DELIVERY_PENDING','Право на подарок сохранено. Выдача ожидает проверки.');

async function getCosmetics(tx:TransactionSql,profileId:string) {
  return tx<{item_id:string}[]>`select item_id from public.winter_cosmetic_grants where profile_id=${profileId}::uuid`;
}

export const resolveSecretWishPlan:WishPlanResolver=async(tx,input)=>{
  const {plan,profileId,prior,iconPolicy}=input;
  if (plan.category==='gold') return {...plan,resolvedSeasonId:await lockOwner(tx,profileId)};
  if (plan.category!=='jackpot'&&plan.category!=='miracle') return resolveSecretWishIcons(tx,input);
  const season=await lockOwner(tx,profileId);
  const pack=await getActiveClubPack(season,tx);
  if (!pack) throw pending();
  const catalog=await activeTemplates(tx);
  const excluded=new Set((await ownedTemplates(tx,profileId,season)).map(card=>card.canonical));
  for(const canonical of iconPolicy?.forbiddenBonusKeys??[]) excluded.add(canonical);
  for(const reward of prior?.rewards??[]) {
    const card=catalog.find(candidate=>candidate.id===reward.playerId);
    if (card) excluded.add(card.canonical);
  }
  const ordinaryExcluded=new Set((await getCosmetics(tx,profileId)).map(row=>row.item_id));
  for(const row of prior?.rewards??[]) if (row.kind==='cosmetic'&&row.itemId) ordinaryExcluded.add(row.itemId);
  const cosmetics=WINTER_ORDINARY_COSMETIC_CATALOG.filter(item=>!ordinaryExcluded.has(item.id));
  const rewards:WishRewardLine[]=[];
  for(const line of plan.rewards) {
    if (line.kind==='player') {
      for(let i=0;i<line.amount;i++) {
        const candidates=catalog.filter(card=>!excluded.has(card.canonical));
        if (!candidates.length) throw pending();
        const groups=Object.entries(CLUB_RARITY_ODDS).filter(([rarity])=>candidates.some(card=>card.rarity===rarity));
        let roll=dice(groups.reduce((sum,[,weight])=>sum+weight,0));
        const rarity=groups.find(([,weight])=>(roll-=weight)<0)?.[0];
        const available=candidates.filter(card=>card.rarity===rarity);
        const selected=available[dice(available.length)]!;
        excluded.add(selected.canonical);
        rewards.push({...line,amount:1,playerId:selected.id});
      }
    } else if (line.kind==='cosmetic') {
      if (cosmetics.length<line.amount) throw pending();
      for(let i=0;i<line.amount;i++) {
        const [item]=cosmetics.splice(dice(cosmetics.length),1);
        rewards.push({...line,amount:1,itemId:item!.id});
      }
    } else if (line.kind==='tactical') {
      for(let i=0;i<line.amount;i++) rewards.push({...line,amount:1,itemId:rollTacticalItem(()=>dice(10000)/10000)});
    } else rewards.push(line);
  }
  return {...plan,resolvedSeasonId:season,resolvedPackId:pack.id,rewards};
};

export const issueSupplyReceipt:WishDeliveryAdapter=async(tx,{profileId,giftId,sourceKey,plan})=>{
  const expected=plan.category==='jackpot'&&plan.level?JACKPOT_COUNTS[plan.level]:plan.category==='miracle'&&plan.miracle?MIRACLE_COUNTS[plan.miracle]:null;
  if (!expected || !plan.opened || plan.id!==giftId || sourceKey!==`${WISH_EVENT_ID}:${profileId}:${plan.slot}` || !plan.resolvedPackId) throw pending();
  const totals=new Map<WishRewardKind,number>();
  for(const row of plan.rewards) {
    if (!Number.isSafeInteger(row.amount)||row.amount<1) throw pending();
    totals.set(row.kind,(totals.get(row.kind)??0)+row.amount);
  }
  if (totals.size!==Object.keys(expected).length||Object.entries(expected).some(([kind,count])=>totals.get(kind as WishRewardKind)!==count)) throw pending();
  const season=await lockOwner(tx,profileId);
  if (season!==plan.resolvedSeasonId) throw pending();
  const [pack]=await tx`select p.id from public.packs p join public.card_sets s on s.id=p.set_id
    where p.id=${plan.resolvedPackId}::uuid and p.is_active and s.is_active and s.kind='club' for share of p,s`;
  if (!pack) throw pending();
  const catalog=await activeTemplates(tx);
  const owned=new Set((await ownedTemplates(tx,profileId,season)).map(row=>row.canonical));
  const cards=plan.rewards.filter(row=>row.kind==='player').map(row=>catalog.find(card=>card.id===row.playerId));
  const canonical=new Set(cards.map(card=>card?.canonical));
  if (cards.some(card=>!card||owned.has(card.canonical))||canonical.size!==totals.get('player')) throw pending();
  const cosmeticRows=plan.rewards.filter(row=>row.kind==='cosmetic');
  if (new Set(cosmeticRows.map(row=>row.itemId)).size!==totals.get('cosmetic')) throw pending();
  const resources:Record<string,string|string[]>={tactical:[],cosmetic:[]};
  const inst=await tx<{id:string}[]>`
    insert into public.card_instances ${tx(cards.map(card=>({card_id:card!.id,owner_id:profileId,season_id:season,obtained_from:'reward'})))}
    on conflict (owner_id,season_id,card_id) do nothing returning id`;
  if (inst.length!==cards.length) throw pending();
  resources.players=inst.map(row=>row.id);
  for(const row of cosmeticRows) {
    const cosmetic=getWinterOrdinaryCosmeticEntry(row.itemId??'');
    if (!cosmetic) throw pending();
    const receipt=await grantWinterCosmeticItem(tx,profileId,cosmetic.id,{kind:'secret_wish',id:sourceKey});
    if (!receipt.granted) throw pending();
    (resources.cosmetic as string[]).push(receipt.itemId);
  }
  const now=new Date();
  for(const row of plan.rewards.filter(line=>line.kind==='tactical')) {
    const item=TACTICAL_ITEM_IDS.find(id=>id===row.itemId) as TacticalItem|undefined;
    if (!item || row.amount!==1) throw pending();
    const placed=await deliverOneTactical(tx,{seasonId:season,profileId,item,now});
    if (placed.delivered) (resources.tactical as string[]).push(`slot:${placed.slot}:${item}`);
    else {
      const [queued]=await tx<{id:string}[]>`insert into public.season_tactical_pending(season_id,profile_id,item,source_kind,secret_wish_gift_id)
        values(${season}::uuid,${profileId}::uuid,${item},'secret_wish',${giftId}::uuid) returning id`;
      (resources.tactical as string[]).push(`pending:${queued!.id}`);
    }
  }
  const packs=await tx<{id:string}[]>`
    insert into public.pack_grants ${tx(Array.from({length:totals.get('pack')!},(_,i)=>({season_id:season,profile_id:profileId,pack_id:plan.resolvedPackId!,source:'secret_wish',secret_wish_gift_id:giftId,grant_index:i+1})))} returning id`;
  resources.packs=packs.map(row=>row.id);
  const scouts=await tx<{id:string}[]>`
    insert into public.triumph_chests ${tx(Array.from({length:totals.get('scout')!},(_,i)=>({season_id:season,profile_id:profileId,source_kind:'secret_wish',source_event_id:`${sourceKey}:${i+1}`,secret_wish_gift_id:giftId,level_earned:1,level_final:1,rules_version:TRIUMPH_CHEST_RULES_VERSION,status:'available',available_at:now})))} returning id`;
  resources.scouts=scouts.map(row=>row.id);
  const issuedDice=await tx<{id:string}[]>`
    insert into public.dice ${tx(Array.from({length:totals.get('dice')!},()=>({season_id:season,profile_id:profileId,tier:'gold',sides:6,source:'event'})))} returning id`;
  resources.dice=issuedDice.map(row=>row.id);
  resources.points=await insertSecretWishScore(tx,season,profileId,giftId,totals.get('points')!);
  return {receipt:`supplies:${giftId}`,resources};
};
