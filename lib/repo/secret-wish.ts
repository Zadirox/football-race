import {randomUUID,randomInt} from 'node:crypto';
import {decorateConfirmedDreamTransferCard} from '@/lib/server/dream-transfer-secret/ready-auth';
import type {OwnedCardView} from '@/lib/types';
import type {Sql,TransactionSql} from 'postgres';
import {WISH_EVENT_ID,WISH_OPEN_AT,WISH_CLOSE_AT,WISH_MIDNIGHT_AT,wishPhase,type WishGift,type WishLetter,type WishLetterKind,type WishPlayer,type WishProfile,type WishSelection,type WishSlot,type WishView} from '@/lib/secret-wish/model';
import {assertMidnight,assertWriting,createWishDraw,formWishGift,sealedGift,validateWishLetter} from '@/lib/secret-wish/domain';
import {AppError,isAppError} from '@/lib/errors';
import { lockDreamTransferPackScope, readDreamTransferIdentityGroups, type GuardQuery } from '@/lib/repo/dream-transfer-pack-guard';
import {getWinterOrdinaryCosmeticEntry} from '@/lib/game/winter-cosmetic-catalog';
import {buildIconChoicePolicy,type IconChoicePolicy,type IconIdentity} from '@/lib/secret-wish/icon-conflict';

type Query=Sql|TransactionSql;
type PersonRow={profile_id:string;recipient_id:string;recipient_seen_at:Date|null;sender_revealed_at:Date|null};
type LetterRow={profile_id:string;kind:WishLetterKind;category:WishLetter['category'];body:string;player_card_id:string|null;collection_key:WishLetter['collection']|null;submitted:boolean};
type GiftRow={slot:WishSlot;gift_id:string;plan:WishGift;delivered_at:Date|null;delivery_receipt:string|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iconConflictEnabled=()=>process.env.ART12_SECRET_WISH_ICON_CONFLICT_POLICY==='true';
async function readIconIdentities(sql:Query):Promise<IconIdentity>{
 return Object.fromEntries(await readDreamTransferIdentityGroups(sql as unknown as GuardQuery));
}
/** Never uses client time. Optional test clock only on repo methods, not actions. */
async function serverNow(sql:Query,testNow?:number):Promise<number>{if(testNow!==undefined)return testNow;const [r]=await sql<{now:Date}[]>`select clock_timestamp() as now`;return r!.now.getTime();}
async function campaign(sql:Query){const [row]=await sql<{enabled:boolean;roster_locked_at:Date|null}[]>`select enabled,roster_locked_at from public.secret_wish_campaigns where campaign_id=${WISH_EVENT_ID}`;return row;}
async function assertEnabled(sql:Query){const c=await campaign(sql);if(!c?.enabled||!c.roster_locked_at)throw new AppError('FORBIDDEN','Волшебная почта ещё недоступна.');return c;}
async function account(sql:Query,profileId:string):Promise<PersonRow>{const [row]=await sql<PersonRow[]>`select p.profile_id,p.recipient_id,p.recipient_seen_at,p.sender_revealed_at from public.secret_wish_participants p join public.profiles a on a.id=p.profile_id where p.campaign_id=${WISH_EVENT_ID} and p.profile_id=${profileId}::uuid and a.role<>'spectator'`;if(!row)throw new AppError('FORBIDDEN','Ты не входишь в зафиксированный список участников события.');return row;}
async function lockAccount(tx:TransactionSql,profileId:string){await tx`select profile_id from public.secret_wish_participants where campaign_id=${WISH_EVENT_ID} and profile_id=${profileId}::uuid for update`;return account(tx,profileId);}
async function readProfile(sql:Query,id:string,privateData=false):Promise<WishProfile>{const [row]=await sql<{id:string;nickname:string;avatar_url:string|null;aura_item_id:string|null}[]>`select p.id,p.nickname,p.avatar_url,l.aura_item_id from public.profiles p left join public.winter_cosmetic_loadout l on l.profile_id=p.id where p.id=${id}::uuid`;if(!row)throw new AppError('NOT_FOUND');const p:WishProfile={id:row.id,nickname:row.nickname,avatar:row.avatar_url??undefined,aura:row.aura_item_id==='christmas-thief'?'Похититель Рождества':row.aura_item_id?getWinterOrdinaryCosmeticEntry(row.aura_item_id)?.nameRu:undefined};if(privateData){const owned=await sql<{card_id:string}[]>`select distinct card_id from public.card_instances where owner_id=${id}::uuid`;p.ownedPlayerIds=owned.map(a=>a.card_id);const ownedCollections=await sql<{collection_key:NonNullable<WishProfile['collections']>[number]}[]>`select collection_key from public.secret_wish_collection_grants where profile_id=${id}::uuid order by collection_key`;p.collections=ownedCollections.map(row=>row.collection_key);const [stats]=await sql<{players:number;scouting:number;cosmetics:number;catalog_size:number}[]>`select (select count(distinct ci.card_id)::int from public.card_instances ci join public.cards c on c.id=ci.card_id join public.card_sets s on s.id=c.set_id where ci.owner_id=${id}::uuid and s.kind='club' and s.is_active) players,(select count(*)::int from public.triumph_chests where profile_id=${id}::uuid and selected_family='scout_draft' and status='completed') scouting,(select count(distinct item_id)::int from public.winter_cosmetic_grants where profile_id=${id}::uuid) cosmetics,(select count(distinct coalesce(c.player_id::text,c.id::text))::int from public.cards c join public.card_sets s on s.id=c.set_id where s.kind='club' and s.is_active) catalog_size`;if(stats&&stats.catalog_size>0)p.stats={players:stats.players,scouting:stats.scouting,cosmetics:stats.cosmetics,catalogSize:stats.catalog_size};}return p;}
/** Active club templates only; canonical player_id dedup. Integration must approve ownership mapping across sets. */
async function readPlayers(sql:Query):Promise<WishPlayer[]>{const rows=await sql<{id:string;player_name:string;club_name:string|null;position:string|null;rating:number|null;overall:number|null;rarity:string;photo_url:string|null;role_group:string|null}[]>`select distinct on (coalesce(c.player_id::text,c.id::text)) c.id,c.player_name,c.club_name,c.position,c.rating,c.overall,c.rarity,c.photo_url,c.role_group from public.cards c join public.card_sets s on s.id=c.set_id where s.is_active and s.kind='club' order by coalesce(c.player_id::text,c.id::text),c.rating desc nulls last,c.id`;return rows.map(r=>({id:r.id,name:r.player_name,club:r.club_name??'',position:r.position??'',roleGroup:r.role_group??undefined,rating:r.rating??r.overall??0,rarity:r.rarity,portrait:r.photo_url?.startsWith('cards/')?`/${r.photo_url}`:r.photo_url??undefined}));}
function projectLetter(row?:LetterRow):WishLetter|undefined{return row?{category:row.category,text:row.body,submitted:row.submitted,...(row.player_card_id?{playerId:row.player_card_id}:{}),...(row.collection_key?{collection:row.collection_key}:{})}:undefined;}
async function letters(sql:Query,id:string){return sql<LetterRow[]>`select profile_id,kind,category,body,player_card_id,collection_key,submitted from public.secret_wish_letters where campaign_id=${WISH_EVENT_ID} and profile_id=${id}::uuid`;}
async function inboundLetter(sql:Query,id:string){const [row]=await sql<LetterRow[]>`select l.profile_id,l.kind,l.category,l.body,l.player_card_id,l.collection_key,l.submitted from public.secret_wish_participants p join public.secret_wish_letters l on l.campaign_id=p.campaign_id and l.profile_id=p.profile_id and l.kind='other' and l.submitted where p.campaign_id=${WISH_EVENT_ID} and p.recipient_id=${id}::uuid`;return row;}
async function savedGifts(sql:Query,id:string){return sql<GiftRow[]>`select slot,gift_id,plan,delivered_at,delivery_receipt from public.secret_wish_gifts where campaign_id=${WISH_EVENT_ID} and profile_id=${id}::uuid`;}
const safeReceipt=(r:GiftRow):WishGift=>{
 const {resolvedSeasonId:_season,resolvedPackId:_pack,resolutionBlocked:_blocked,...publicPlan}=r.plan;
 return {...publicPlan,id:r.gift_id,opened:true};
};
function assuredId(profileId:string,slot:WishSlot){return `${WISH_EVENT_ID}:${profileId}:${slot}`;}
/** Lock the campaign before checking eligibility, whether the draw is early or late. */
export async function prepareSecretWishDraw(
 tx:TransactionSql, ids:string[], testNow?:number, lateAdminId?:string,
){
 if (!Array.isArray(ids) || ids.length<2 || ids.length>500 || ids.some(id=>!uuid.test(id))) {
  throw new AppError('INVALID_INPUT','Нужны разные участники (от 2 до 500).');
 }
 const profiles=ids.map(id=>id.toLowerCase());
 if (new Set(profiles).size!==profiles.length) throw new AppError('INVALID_INPUT','Участники должны быть разными.');
 const [cfg]=await tx<{roster_locked_at:Date|null}[]>`
  select roster_locked_at from public.secret_wish_campaigns where campaign_id=${WISH_EVENT_ID} for update`;
 if (!cfg) throw new AppError('NOT_FOUND');
 if (cfg.roster_locked_at) throw new AppError('CONFLICT','Жеребьёвка уже зафиксирована.');
 const now=await serverNow(tx,testNow);
 if (lateAdminId) {
  if (now<WISH_OPEN_AT || now>=WISH_CLOSE_AT) throw new AppError('FORBIDDEN','Поздняя жеребьёвка разрешена только во время приёма писем.');
  const [admin]=await tx`select id from public.profiles where id=${lateAdminId}::uuid and role='admin' for share`;
  if (!admin) throw new AppError('FORBIDDEN');
 } else if (now>=WISH_OPEN_AT) {
  throw new AppError('FORBIDDEN','Жеребьёвка должна быть зафиксирована до открытия почты.');
 }
 const [prior]=await tx<{occupied:boolean}[]>`
  select exists (select from public.secret_wish_participants where campaign_id=${WISH_EVENT_ID})
      or exists (select from public.secret_wish_letters where campaign_id=${WISH_EVENT_ID})
      or exists (select from public.secret_wish_gifts where campaign_id=${WISH_EVENT_ID}) as occupied`;
 if (prior?.occupied) throw new AppError('CONFLICT','В кампании уже есть записи. Жеребьёвка остановлена.');
 const rows=await tx`select id from public.profiles where id in ${tx(profiles)} and role<>'spectator' order by id for share`;
 if (rows.length!==profiles.length) throw new AppError('INVALID_INPUT','Список включает недопустимый профиль.');
 const draw=createWishDraw(profiles,()=>randomInt(0,0x100000000)/0x100000000);
 await tx`insert into public.secret_wish_participants ${tx(profiles.map(profile_id=>({campaign_id:WISH_EVENT_ID,profile_id,recipient_id:draw[profile_id]!})))}`;
 const lockedAt=await serverNow(tx,testNow);
 if (lockedAt >= (lateAdminId ? WISH_CLOSE_AT : WISH_OPEN_AT)) throw new AppError('FORBIDDEN','Окно жеребьёвки закрылось.');
 const timestamp=new Date(lockedAt).toISOString();
 await tx`update public.secret_wish_campaigns set roster_locked_at=${timestamp}::timestamptz where campaign_id=${WISH_EVENT_ID}`;
 if (lateAdminId) {
  await tx`insert into public.secret_wish_late_draw_audit(campaign_id,actor_id,locked_at,participants)
   values(${WISH_EVENT_ID},${lateAdminId}::uuid,${timestamp}::timestamptz,${profiles.length})`;
 }
 return {participants:profiles.length,lockedAt};
}
export async function readSecretWish(sql:Query,profileId:string,testNow?:number):Promise<WishView>{
 await assertEnabled(sql);const p=await account(sql,profileId);const now=await serverNow(sql,testNow),phase=wishPhase(now);
 const [profile,players,ls,progressRows]=await Promise.all([readProfile(sql,profileId,true),readPlayers(sql),letters(sql,profileId),sql<{total:number;sent:number}[]>`select (select count(*)::int*2 from public.secret_wish_participants where campaign_id=${WISH_EVENT_ID}) as total,(select count(*)::int from public.secret_wish_letters where campaign_id=${WISH_EVENT_ID} and submitted) as sent`]);
 const own=projectLetter(ls.find(x=>x.kind==='own'))??null,other=projectLetter(ls.find(x=>x.kind==='other'))??null;
 const recipient=p.recipient_seen_at&&phase!=='closed'?await readProfile(sql,p.recipient_id):null;
 let gifts:WishGift[]=[],receivedLetter:string|undefined,sender:WishProfile|undefined;
 if(phase==='midnight'){
  const [incoming,receipts]=await Promise.all([inboundLetter(sql,profileId),savedGifts(sql,profileId)]);const input=projectLetter(incoming);
  const identities=iconConflictEnabled()&&(own?.category==='icons'||input?.category==='icons')?await readIconIdentities(sql):undefined;
  for(const slot of ['own','incoming'] as const){
   const l=slot==='own'?(own?.submitted?own:undefined):input;const existing=receipts.find(x=>x.slot===slot),prior=receipts.find(x=>x.slot!==slot)?.plan;
   if(slot==='own'&&!l&&!existing)continue;
   if(existing?.delivered_at){
    const receipt=safeReceipt(existing);
    if(receipt.category==='icons'&&existing.delivery_receipt===`icons:${existing.gift_id}`){
     const [icon]=await sql<{instance_id:string}[]>`
      select ci.id as instance_id from public.secret_wish_icon_grants i
      join public.card_instances ci on ci.id=i.card_instance_id and ci.owner_id=i.profile_id
      where i.gift_id=${existing.gift_id}::uuid and i.profile_id=${profileId}::uuid`;
     const player=players.find(candidate=>candidate.id===receipt.playerId);
     if(icon&&player){
      const decorated=await decorateConfirmedDreamTransferCard(profileId,{
       id:player.id,instanceId:icon.instance_id,playerName:player.name,clubName:player.club,
       rating:player.rating,rarity:player.rarity as OwnedCardView['rarity'],position:player.position,
       setKind:'club',christmasIcon:{ownerLabel:profile.nickname,date:'01.01.2027'},
      },sql);
      receipt.confirmedIcon={instanceId:icon.instance_id,...(decorated.christmasIcon?.dreamTransferArt?{dreamTransferArt:decorated.christmasIcon.dreamTransferArt}:{})};
     }
    }
    gifts.push(receipt);continue;
   }
   const iconPolicy=!existing&&identities&&l?.category==='icons'?buildIconChoicePolicy({slot,own,incoming:input,players,ownedIds:profile.ownedPlayerIds??[],prior,identities}):undefined;
   gifts.push({...sealedGift({id:existing?.gift_id??assuredId(profileId,slot),slot,letter:l,fallback:slot==='incoming'&&!l,players,profile,prior,iconPolicy}),...(existing?{deliveryPending:true,...(existing.plan.category==='icons'?{playerId:existing.plan.playerId,needsPlayer:false}:{}),...(existing.plan.category==='collection'?{collection:existing.plan.collection,needsCollection:false}:{})}:{})});
  }
  const delivered=receipts.find(x=>x.slot==='incoming'&&x.delivered_at);
  if(delivered&&p.sender_revealed_at){if(incoming&&!delivered.plan.fallback)receivedLetter=incoming.body;sender=delivered.plan.fallback?{id:'santa',nickname:'Дед Мороз'}:incoming?await readProfile(sql,incoming.profile_id):undefined;}
 }
 return {now,phase,profile,recipient,letters:{own,other},progress:progressRows[0]??{sent:0,total:0},gifts,receivedLetter,sender,senderRevealed:!!sender,players,enabled:true,demo:false};
}
export async function revealSecretWishRecipient(tx:TransactionSql,profileId:string,testNow?:number){await assertEnabled(tx);await lockAccount(tx,profileId);const now=await serverNow(tx,testNow);if(now<WISH_OPEN_AT)throw new AppError('FORBIDDEN','Почта ещё закрыта.');await tx`update public.secret_wish_participants set recipient_seen_at=coalesce(recipient_seen_at,${new Date(now).toISOString()}::timestamptz) where campaign_id=${WISH_EVENT_ID} and profile_id=${profileId}::uuid`;return readSecretWish(tx,profileId,now);}
export async function saveSecretWishLetter(tx:TransactionSql,profileId:string,kind:WishLetterKind,raw:WishLetter,testNow?:number){await assertEnabled(tx);const p=await lockAccount(tx,profileId);const now=await serverNow(tx,testNow);assertWriting(now);if(kind!=='own'&&kind!=='other')throw new AppError('INVALID_INPUT');if(kind==='other'&&!p.recipient_seen_at)throw new AppError('FORBIDDEN','Сначала узнай тайного адресата.');const l=validateWishLetter(raw,await readPlayers(tx));
 const previous=(await letters(tx,profileId)).find(x=>x.kind===kind);if(previous?.submitted&&!l.submitted)throw new AppError('CONFLICT','Отправленное письмо остаётся в силе. Изменения нужно подтвердить повторной отправкой.');
 await tx`insert into public.secret_wish_letters(campaign_id,profile_id,kind,category,body,player_card_id,collection_key,submitted,updated_at) values (${WISH_EVENT_ID},${profileId}::uuid,${kind},${l.category},${l.text},${l.playerId??null},${l.collection??null},${l.submitted},${new Date(now).toISOString()}::timestamptz) on conflict(campaign_id,profile_id,kind) do update set category=excluded.category,body=excluded.body,player_card_id=excluded.player_card_id,collection_key=excluded.collection_key,submitted=excluded.submitted,updated_at=excluded.updated_at`;
 return readSecretWish(tx,profileId,now);
}
/** Real adapter must write actual resources and return durable unique receipt in SAME tx. No adapter currently approved. */
export type WishDeliveryAdapter=(tx:TransactionSql,input:{profileId:string;giftId:string;sourceKey:string;plan:WishGift})=>Promise<string|{receipt:string;resources:Record<string,string|string[]>}>;
export type WishPlanResolver=(tx:TransactionSql,input:{profileId:string;plan:WishGift;prior?:WishGift;iconPolicy?:IconChoicePolicy})=>Promise<WishGift>;
export async function claimSecretWish(tx:TransactionSql,profileId:string,slot:WishSlot,selection:WishSelection={},delivery?:WishDeliveryAdapter,testNow?:number,resolvePlan?:WishPlanResolver):Promise<{pending:boolean;view:WishView}>{
 await lockDreamTransferPackScope(tx as unknown as GuardQuery,profileId);
 await assertEnabled(tx);await lockAccount(tx,profileId);const now=await serverNow(tx,testNow);assertMidnight(now);if(slot!=='own'&&slot!=='incoming')throw new AppError('INVALID_INPUT');
 const receipts=await savedGifts(tx,profileId);let existing=receipts.find(r=>r.slot===slot);const hadCommittedPlan=!!existing;
 if(existing?.delivered_at)return {pending:false,view:await readSecretWish(tx,profileId,now)};
 if(!existing){
  const policyEnabled=iconConflictEnabled();
  const [mine,inbound]=await Promise.all([
   slot==='own'||policyEnabled?letters(tx,profileId):[],
   slot==='incoming'||policyEnabled?inboundLetter(tx,profileId):undefined,
  ]);
  const own=projectLetter(mine.find(row=>row.kind==='own'&&row.submitted)),incoming=projectLetter(inbound);
  const l=slot==='own'?own:incoming;
  if(slot==='own'&&!l)throw new AppError('FORBIDDEN','Собственное письмо не было отправлено.');
  const profile=await readProfile(tx,profileId,true),players=await readPlayers(tx),giftId=randomUUID();
  const prior=receipts.find(x=>x.slot!==slot)?.plan;
  const identities=policyEnabled&&(own?.category==='icons'||incoming?.category==='icons')?await readIconIdentities(tx):undefined;
  const iconPolicy=identities?buildIconChoicePolicy({slot,own,incoming,players,ownedIds:profile.ownedPlayerIds??[],prior,identities}):undefined;
  const draft=formWishGift({id:giftId,slot,letter:l,fallback:slot==='incoming'&&!l,profile,players,prior,selection,iconPolicy,random:()=>randomInt(0,10000)/10000});
  let plan=draft;
  try { if (resolvePlan) plan=await resolvePlan(tx,{profileId,plan:draft,prior,iconPolicy}); }
  catch(error) {
   if (!isAppError(error)||error.code!=='DELIVERY_PENDING') throw error;
   // Freeze the rolled tier even when the exact inventory cannot be selected.
   plan={...draft,resolutionBlocked:true};
  }
  const [row]=await tx<GiftRow[]>`insert into public.secret_wish_gifts(campaign_id,profile_id,slot,gift_id,plan,created_at) values(${WISH_EVENT_ID},${profileId}::uuid,${slot},${giftId}::uuid,${tx.json(plan as never)},${new Date(now).toISOString()}::timestamptz) returning slot,gift_id,plan,delivered_at,delivery_receipt`;existing=row!;
 }
 // The first transaction must commit the selected plan, even when a caller
 // already owns a delivery adapter. A failure during a first-ever delivery
 // must not roll back the RNG and permit a different result on retry.
 if(!delivery||!hadCommittedPlan||existing.plan.resolutionBlocked)return {pending:true,view:await readSecretWish(tx,profileId,now)};
 // Only a plan from an earlier committed transaction can reach the ledger.
 const result=await delivery(tx,{profileId,giftId:existing.gift_id,sourceKey:assuredId(profileId,slot),plan:existing.plan});
 const receipt=typeof result==='string'?result:result.receipt;
 const resources=typeof result==='string'?null:tx.json(result.resources);
 if (!receipt.trim()) throw new Error('Empty reward receipt');
 await tx`update public.secret_wish_gifts set delivered_at=${new Date(now).toISOString()}::timestamptz,delivery_receipt=${receipt},delivery_resources=${resources} where campaign_id=${WISH_EVENT_ID} and profile_id=${profileId}::uuid and slot=${slot} and delivered_at is null`;
 return {pending:false,view:await readSecretWish(tx,profileId,now)};
}
/**
 * OpenCode: use this orchestration when wiring approved delivery. Transaction 1
 * persists the immutable plan; transaction 2 applies the receipt atomically.
 * The old tx-level function still accepts retries of already committed plans.
 */
export async function claimSecretWishWithDelivery(sql:Sql,profileId:string,slot:WishSlot,selection:WishSelection={},delivery:WishDeliveryAdapter,testNow?:number,resolvePlan?:WishPlanResolver){
 const prepared=await sql.begin(tx=>claimSecretWish(tx,profileId,slot,selection,undefined,testNow,resolvePlan));
 if(!prepared.pending)return prepared;
 return sql.begin(tx=>claimSecretWish(tx,profileId,slot,{},delivery,testNow));
}
export async function revealSecretWishSender(tx:TransactionSql,profileId:string,testNow?:number){await assertEnabled(tx);await lockAccount(tx,profileId);const now=await serverNow(tx,testNow);assertMidnight(now);const delivered=(await savedGifts(tx,profileId)).some(r=>r.slot==='incoming'&&r.delivered_at);if(!delivered)throw new AppError('FORBIDDEN','Сначала открой чужой подарок.');await tx`update public.secret_wish_participants set sender_revealed_at=coalesce(sender_revealed_at,${new Date(now).toISOString()}::timestamptz) where campaign_id=${WISH_EVENT_ID} and profile_id=${profileId}::uuid`;return readSecretWish(tx,profileId,now);}
export async function secretWishDiagnostics(sql:Query){const c=await campaign(sql);const [row]=await sql<{participants:number;letters:number;submitted:number;pending:number;delivered:number}[]>`select (select count(*)::int from public.secret_wish_participants where campaign_id=${WISH_EVENT_ID}) participants,(select count(*)::int from public.secret_wish_letters where campaign_id=${WISH_EVENT_ID}) letters,(select count(*)::int from public.secret_wish_letters where campaign_id=${WISH_EVENT_ID} and submitted) submitted,(select count(*)::int from public.secret_wish_gifts where campaign_id=${WISH_EVENT_ID} and delivered_at is null) pending,(select count(*)::int from public.secret_wish_gifts where campaign_id=${WISH_EVENT_ID} and delivered_at is not null) delivered`;return {enabled:c?.enabled??false,rosterLockedAt:c?.roster_locked_at?.toISOString()??null,...(row??{participants:0,letters:0,submitted:0,pending:0,delivered:0})};}
