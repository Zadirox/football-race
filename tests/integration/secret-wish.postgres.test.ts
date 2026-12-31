import {formWishGift,JACKPOT_COUNTS,MIRACLE_COUNTS} from '@/lib/secret-wish/domain';
import {resolveSecretWishPlan} from '@/lib/secret-wish/supply';
import {applyTacticalPendingDelivery,confirmTriumphChestScoutDraft,getOwnTriumphChestResult,listOwnTriumphChests,listTriumphChestFamilyOptions,selectTriumphChestFamily} from '@/lib/repo/triumph-chests';
import {changeChristmasEquipment} from '@/lib/repo/secret-wish-equipment';
import {expect,test} from 'vitest';
import {issueSecretWishGoldReceipt,issueSecretWishReceipt} from '@/lib/secret-wish/grants';
import {resolveSecretWishIcons} from '@/lib/secret-wish/icons';
import {winterEquipmentSlot} from '@/lib/game/winter-equipment-contract';
import {applyWinterEquipmentIntent,loadWinterCosmeticSnapshot} from '@/lib/repo/winter-cosmetics';
import {listCollection,listUnopenedPacks,openPackGrant} from '@/lib/repo/cards';
import postgres from 'postgres';
import {randomUUID} from 'node:crypto';
import {WISH_EVENT_ID,WISH_OPEN_AT,WISH_CLOSE_AT,WISH_MIDNIGHT_AT,type WishLetter} from '@/lib/secret-wish/model';
import {prepareSecretWishDraw,readSecretWish,saveSecretWishLetter,revealSecretWishRecipient,revealSecretWishSender,claimSecretWish,claimSecretWishWithDelivery,secretWishDiagnostics,type WishDeliveryAdapter} from '@/lib/repo/secret-wish';
const connection=process.env.ART12_TEST_DB;
const letter=(category:WishLetter['category'],extras:Partial<WishLetter>={}):WishLetter=>({category,text:'Пусть мечты сбываются!',submitted:true,...extras});
// Dedicated disposable PostgreSQL; never shares developer or production state.
test.skipIf(!connection)('ART-12 real PostgreSQL: frozen assignment, gates, anonymous letters, durable plans, atomic receipts, duplicate protection and economy isolation',async()=>{
 const u=new URL(connection!);expect(u.hostname).toBe('127.0.0.1');expect(u.pathname).toMatch(/^\/footballrace_regression_art12/);
 const sql=postgres(connection!,{max:8,onnotice:()=>{}});const ids=Array.from({length:17},()=>randomUUID());const [a,b,c,d,outsider]=ids as [string,string,string,string,string];
 const roster=ids.filter(id=>id!==outsider);
 try{
  await sql`create table public.art12_test_delivery (source_key text primary key, gift_id uuid unique not null, profile_id uuid not null)`;
  for(const id of ids){await sql`insert into auth.users(id) values(${id}::uuid)`;await sql`insert into public.profiles(id,nickname,role) values(${id}::uuid,${'QA-'+id.slice(0,8)},${id===outsider?'admin':'player'}::user_role)`;}
  const before=await secretWishDiagnostics(sql);expect(before.enabled).toBe(false);expect(before.participants).toBe(0);
  await expect(sql.begin(tx=>prepareSecretWishDraw(tx,roster,WISH_OPEN_AT))).rejects.toThrow();
  await expect(sql.begin(tx=>prepareSecretWishDraw(tx,roster,WISH_OPEN_AT,b))).rejects.toThrow();
  await expect(sql.begin(tx=>prepareSecretWishDraw(tx,roster,WISH_CLOSE_AT,outsider))).rejects.toThrow();
  const late=()=>sql.begin(tx=>prepareSecretWishDraw(tx,roster,WISH_OPEN_AT,outsider));
  const attempts=await Promise.allSettled([late(),late()]);
  expect(attempts.filter(result=>result.status==='fulfilled')).toEqual([{status:'fulfilled',value:{participants:16,lockedAt:WISH_OPEN_AT}}]);
  expect(await sql`select actor_id,participants,locked_at from public.secret_wish_late_draw_audit`).toEqual([{actor_id:outsider,participants:16,locked_at:new Date(WISH_OPEN_AT)}]);
  await expect(sql.begin(tx=>prepareSecretWishDraw(tx,roster,WISH_OPEN_AT-1))).rejects.toThrow();
  const map=await sql<{profile_id:string;recipient_id:string}[]>`select profile_id,recipient_id from public.secret_wish_participants where campaign_id=${WISH_EVENT_ID}`;
  expect(new Set(map.map(x=>x.recipient_id)).size).toBe(16);expect(map.every(x=>x.profile_id!==x.recipient_id)).toBe(true);
  await expect(readSecretWish(sql,a,WISH_OPEN_AT)).rejects.toThrow();
  await sql`update public.secret_wish_campaigns set enabled=true where campaign_id=${WISH_EVENT_ID}`;
  await expect(readSecretWish(sql,outsider,WISH_OPEN_AT)).rejects.toThrow();
  expect((await readSecretWish(sql,a,WISH_OPEN_AT-1)).phase).toBe('closed');
  await expect(sql.begin(tx=>saveSecretWishLetter(tx,a,'own',letter('gold'),WISH_OPEN_AT-1))).rejects.toThrow();
  await expect(sql.begin(tx=>revealSecretWishRecipient(tx,a,WISH_OPEN_AT-1))).rejects.toThrow();
  const recipient=map.find(x=>x.profile_id===a)!.recipient_id,sender=map.find(x=>x.recipient_id===a)!.profile_id;
  const fallbackPlayer=ids.slice(0,4).find(x=>x!==a)!; const goldPlayer=ids.slice(0,4).find(x=>x!==a&&x!==fallbackPlayer)!; const unsupportedPlayer=ids.slice(0,4).find(x=>x!==a&&x!==fallbackPlayer&&x!==goldPlayer)!;
  await sql.begin(tx=>saveSecretWishLetter(tx,fallbackPlayer,'own',letter('gold',{submitted:false}),WISH_CLOSE_AT-1));
  await sql.begin(tx=>saveSecretWishLetter(tx,goldPlayer,'own',letter('gold'),WISH_CLOSE_AT-1));
  const card1=randomUUID(),card2=randomUUID(),clubSet='00000000-0000-0000-0000-00000000c002';
  await sql`insert into public.cards(id,set_id,player_name,position,overall,rating,rarity,role_group) values(${card1}::uuid,${clubSet}::uuid,'QA Card 1','ST',85,85,'rare','FWD'),(${card2}::uuid,${clubSet}::uuid,'QA Card 2','ST',86,86,'rare','FWD')`;
  const iconSender=map.find(x=>x.recipient_id===unsupportedPlayer)!.profile_id;
  await sql.begin(tx=>saveSecretWishLetter(tx,unsupportedPlayer,'own',letter('icons',{playerId:card1}),WISH_CLOSE_AT-1));
  await sql.begin(tx=>revealSecretWishRecipient(tx,iconSender,WISH_OPEN_AT));
  await sql.begin(tx=>saveSecretWishLetter(tx,iconSender,'other',letter('icons',{playerId:card1}),WISH_CLOSE_AT-1));
  expect((await readSecretWish(sql,a,WISH_OPEN_AT)).recipient).toBeNull();
  await expect(sql.begin(tx=>saveSecretWishLetter(tx,a,'other',letter('gold'),WISH_OPEN_AT))).rejects.toThrow();
  const r1=await sql.begin(tx=>revealSecretWishRecipient(tx,a,WISH_OPEN_AT));expect(r1.recipient?.id).toBe(recipient);expect(r1.sender).toBeUndefined();
  const r2=await sql.begin(tx=>revealSecretWishRecipient(tx,a,WISH_OPEN_AT+1));expect(r2.recipient?.id).toBe(recipient);
  await expect(sql.begin(tx=>saveSecretWishLetter(tx,a,'own',letter('icons'),WISH_OPEN_AT))).rejects.toThrow();
  const saveDraft=await sql.begin(tx=>saveSecretWishLetter(tx,a,'own',letter('gold',{submitted:false,text:'Черновик'}),WISH_OPEN_AT));expect(saveDraft.letters.own?.submitted).toBe(false);
  await sql.begin(tx=>saveSecretWishLetter(tx,a,'own',letter('gold'),WISH_CLOSE_AT-1));await expect(sql.begin(tx=>saveSecretWishLetter(tx,a,'own',letter('miracle',{submitted:false}),WISH_CLOSE_AT-1))).rejects.toThrow();expect((await readSecretWish(sql,a,WISH_CLOSE_AT-1)).letters.own?.submitted).toBe(true);
  await sql.begin(tx=>revealSecretWishRecipient(tx,sender,WISH_OPEN_AT));await sql.begin(tx=>saveSecretWishLetter(tx,sender,'other',letter('jackpot',{text:'Секретное письмо для теста'}),WISH_CLOSE_AT-1));
  await expect(sql.begin(tx=>saveSecretWishLetter(tx,a,'own',letter('miracle'),WISH_CLOSE_AT))).rejects.toThrow();
  const waiting=await readSecretWish(sql,a,WISH_MIDNIGHT_AT-1);expect(waiting.gifts).toEqual([]);expect(waiting.sender).toBeUndefined();expect(waiting.receivedLetter).toBeUndefined();
  await expect(sql.begin(tx=>claimSecretWish(tx,a,'own',{},undefined,WISH_MIDNIGHT_AT-1))).rejects.toThrow();
  const eligible=await readSecretWish(sql,a,WISH_MIDNIGHT_AT);expect(eligible.gifts).toHaveLength(2);expect(eligible.gifts.every(g=>!g.opened&&g.rewards.length===0)).toBe(true);
  const pending=await sql.begin(tx=>claimSecretWish(tx,a,'own',{},undefined,WISH_MIDNIGHT_AT));expect(pending.pending).toBe(true);expect(pending.view.gifts[0]?.rewards).toEqual([]);expect(pending.view.gifts[0]?.deliveryPending).toBe(true);
  const firstPlan=await sql<{gift_id:string;plan:unknown}[]>`select gift_id,plan from public.secret_wish_gifts where profile_id=${a}::uuid and slot='own'`;
  await sql.begin(tx=>claimSecretWish(tx,a,'own',{},undefined,WISH_MIDNIGHT_AT+500));expect(await sql`select gift_id,plan from public.secret_wish_gifts where profile_id=${a}::uuid and slot='own'`).toEqual(firstPlan);
  const write:WishDeliveryAdapter=async(tx,{sourceKey,giftId,profileId})=>{await tx`insert into public.art12_test_delivery(source_key,gift_id,profile_id) values(${sourceKey},${giftId}::uuid,${profileId}::uuid)`;return 'test:'+giftId;};
  // Tx rolls back an adapter failure, preserving entitlement without partial/double delivery.
  const fail:WishDeliveryAdapter=async(tx,input)=>{await write(tx,input);throw Error('QA rollback');};
  await expect(sql.begin(tx=>claimSecretWish(tx,a,'own',{},fail,WISH_MIDNIGHT_AT+1))).rejects.toThrow('QA rollback');expect(await sql`select * from public.art12_test_delivery`).toHaveLength(0);
  // Concurrent retries under the same profile lock; callback executes only once.
  const [x,y]=await Promise.all([sql.begin(tx=>claimSecretWish(tx,a,'own',{},write,WISH_MIDNIGHT_AT+2)),sql.begin(tx=>claimSecretWish(tx,a,'own',{},write,WISH_MIDNIGHT_AT+3))]);expect(x.pending).toBe(false);expect(y.pending).toBe(false);expect(x.view.gifts[0]).toEqual(y.view.gifts[0]);expect(await sql`select * from public.art12_test_delivery`).toHaveLength(1);
  await expect(sql.begin(tx=>revealSecretWishSender(tx,a,WISH_MIDNIGHT_AT+1))).rejects.toThrow();
  const gift=await claimSecretWishWithDelivery(sql,a,'incoming',{},write,WISH_MIDNIGHT_AT+10);expect(gift.view.receivedLetter).toBeUndefined();expect(gift.view.sender).toBeUndefined();expect(gift.view.senderRevealed).toBe(false);
  expect((await sql.begin(tx=>revealSecretWishSender(tx,a,WISH_MIDNIGHT_AT+20))).sender?.id).toBe(sender);
  const reload=await readSecretWish(sql,a,WISH_MIDNIGHT_AT+60*86400000);expect(reload.gifts.every(g=>g.opened)).toBe(true);expect(reload.sender?.id).toBe(sender);expect(reload.receivedLetter).toBe('Секретное письмо для теста');
  // Choose anyone not targeted by a submitted letter: fallback only, no own draft award.

  const f=await readSecretWish(sql,fallbackPlayer,WISH_MIDNIGHT_AT);expect(f.gifts.map(g=>g.slot)).toEqual(['incoming']);expect(f.gifts[0]?.fallback).toBe(true);
  const ff=await claimSecretWishWithDelivery(sql,fallbackPlayer,'incoming',{},write,WISH_MIDNIGHT_AT);expect(ff.view.receivedLetter).toBeUndefined();expect(ff.view.sender).toBeUndefined();expect((await sql.begin(tx=>revealSecretWishSender(tx,fallbackPlayer,WISH_MIDNIGHT_AT))).sender?.nickname).toBe('Дед Мороз');
  // No real inventory/score/pack grant created, and no direct browser access.
  expect(await sql`select * from public.card_instances where owner_id in ${sql(ids)}`).toHaveLength(0);
  expect(await sql`select * from public.pack_grants where profile_id in ${sql(ids)}`).toHaveLength(0);
  expect(await sql`select * from public.score_events where profile_id in ${sql(ids)}`).toHaveLength(0);
  expect(await sql`select * from public.winter_cosmetic_grants where profile_id in ${sql(ids)}`).toHaveLength(0);
  await expect(sql.begin(async tx=>{await tx`set local role authenticated`;await tx`select * from public.secret_wish_letters`;})).rejects.toThrow();
  const end=await secretWishDiagnostics(sql);expect(end.delivered).toBe(3);expect(end.pending).toBe(0);
  // Native GOLD RUSH ledger, with failure after planning and concurrent retries.
  const season=randomUUID();await sql`insert into public.seasons (id,slug,title,starts_on,ends_on,board_seed,route_version,status) values(${season}::uuid,${'art12-'+season},'QA ART12',current_date,current_date,1,'large-season-v1','active')`;
  await sql`insert into public.season_players(season_id,profile_id,position,is_active) values(${season}::uuid,${goldPlayer}::uuid,1,true)`;
  // First-ever delivery failure leaves the chosen plan committed, never a reroll.
  const deliveriesBefore=await sql`select * from public.art12_test_delivery`;
  await expect(claimSecretWishWithDelivery(sql,goldPlayer,'own',{},fail,WISH_MIDNIGHT_AT)).rejects.toThrow('QA rollback');
  const frozen=await sql`select gift_id,plan,delivered_at from public.secret_wish_gifts where profile_id=${goldPlayer}::uuid and slot='own'`;
  expect(frozen).toHaveLength(1);expect(frozen[0]!.delivered_at).toBeNull();expect(await sql`select * from public.art12_test_delivery`).toEqual(deliveriesBefore);
  const [ga,gb]=await Promise.all([claimSecretWishWithDelivery(sql,goldPlayer,'own',{},issueSecretWishGoldReceipt,WISH_MIDNIGHT_AT),claimSecretWishWithDelivery(sql,goldPlayer,'own',{},issueSecretWishGoldReceipt,WISH_MIDNIGHT_AT)]);
  expect((await sql`select gift_id,plan from public.secret_wish_gifts where profile_id=${goldPlayer}::uuid and slot='own'`)[0]).toEqual({gift_id:frozen[0]!.gift_id,plan:frozen[0]!.plan});
  expect(ga.pending).toBe(false);expect(gb.view.gifts[0]).toEqual(ga.view.gifts[0]);const goldGift=ga.view.gifts.find(g=>g.slot==='own')!;const points=1000*goldGift.multiplier!;
  expect(await sql<{points:number}[]>`select points from public.score_events where profile_id=${goldPlayer}::uuid and kind='secret_wish_reward'`).toEqual([{points}]);
  expect(await sql`select * from public.activity_log where profile_id=${goldPlayer}::uuid and kind='reward'`).toHaveLength(1);
  // Direct database entitlement/selection path; actual cosmetic ownership write remains blocked pending contract.
  await sql`insert into public.season_players(season_id,profile_id,position,is_active) values(${season}::uuid,${unsupportedPlayer}::uuid,1,true)`;
  await sql`insert into public.card_instances(card_id,owner_id,season_id) values(${card1}::uuid,${unsupportedPlayer}::uuid,${season}::uuid)`;
  const club=randomUUID(),bonus1=randomUUID(),bonus2=randomUUID(),bonus3=randomUUID(),bonus4=randomUUID();
  await sql`insert into public.clubs(id,name,slug) values(${club}::uuid,'QA Club','qa-tech12-club')`;
  for(const [index,id] of [bonus1,bonus2,bonus3,bonus4].entries()) {
   await sql`insert into public.cards(id,set_id,player_name,position,overall,rating,rarity,role_group,club_id) values
    (${id}::uuid,${clubSet}::uuid,${'QA Bonus '+index},'ST',81,81,'rare','FWD',${club}::uuid)`;
  }
  await expect(claimSecretWishWithDelivery(sql,unsupportedPlayer,'own',{},fail,WISH_MIDNIGHT_AT,resolveSecretWishIcons)).rejects.toThrow('QA rollback');
  const [preIcon]=await sql`select plan from public.secret_wish_gifts where profile_id=${unsupportedPlayer}::uuid and slot='own'`;
  expect(preIcon?.plan.rewards).toHaveLength(3);
  expect(await sql`select * from public.score_events where profile_id in ${sql(ids)}`).toHaveLength(1);
  const ownIcon=await claimSecretWishWithDelivery(sql,unsupportedPlayer,'own',{},issueSecretWishReceipt,WISH_MIDNIGHT_AT,resolveSecretWishIcons);
  expect(ownIcon.view.gifts[0]?.alreadyOwned).toBe(true);
  expect(ownIcon.view.gifts[0]?.rewards).toEqual(preIcon?.plan.rewards);
  expect(ownIcon.view.gifts[0]).not.toHaveProperty('resolvedSeasonId');
  expect(ownIcon.view.gifts[1]?.needsPlayer).toBe(true);
  const [iconReceipt]=await sql`select delivery_resources from public.secret_wish_gifts where profile_id=${unsupportedPlayer}::uuid and slot='own'`;
  expect(iconReceipt?.delivery_resources.bonusInstanceIds).toHaveLength(2);
  await expect(claimSecretWishWithDelivery(sql,unsupportedPlayer,'incoming',{playerId:card1},issueSecretWishReceipt,WISH_MIDNIGHT_AT,resolveSecretWishIcons)).rejects.toThrow();
  const secondIcon=await claimSecretWishWithDelivery(sql,unsupportedPlayer,'incoming',{playerId:card2},issueSecretWishReceipt,WISH_MIDNIGHT_AT,resolveSecretWishIcons);
  expect(secondIcon.view.gifts.find(g=>g.slot==='incoming')?.playerId).toBe(card2);
  expect(secondIcon.view.gifts.find(g=>g.slot==='incoming')?.alreadyOwned).toBe(false);
  const feature=process.env.ART12_SECRET_WISH_ENABLED;
  try {
   process.env.ART12_SECRET_WISH_ENABLED='true';
   const cards=await listCollection(unsupportedPlayer,season,sql);
   expect(cards).toHaveLength(6);
   expect(cards.filter(card=>card.christmasIcon).map(card=>card.id).sort()).toEqual([card1,card2].sort());
  } finally {
   if(feature===undefined)delete process.env.ART12_SECRET_WISH_ENABLED;
   else process.env.ART12_SECRET_WISH_ENABLED=feature;
  }

  // Native collection repeats return one grant and preserve durable ownership.
  await sql.begin(tx=>saveSecretWishLetter(tx,fallbackPlayer,'own',letter('collection',{collection:'divinity'}),WISH_CLOSE_AT-1));
  const claimCollection=()=>claimSecretWishWithDelivery(sql,fallbackPlayer,'own',{},issueSecretWishReceipt,WISH_MIDNIGHT_AT,resolveSecretWishIcons);
  const [col1,col2]=await Promise.all([claimCollection(),claimCollection()]);
  expect(col1.view.gifts).toEqual(col2.view.gifts);
  expect(col2.view.profile.collections).toEqual(['divinity']);
  expect(await sql`select collection_key from public.secret_wish_collection_grants where profile_id=${fallbackPlayer}::uuid`).toEqual([{collection_key:'divinity'}]);


  await expect(sql.begin(tx=>changeChristmasEquipment(tx,fallbackPlayer,'frame','rebirth'))).rejects.toThrow();
  const all=await sql.begin(tx=>changeChristmasEquipment(tx,fallbackPlayer,'all','divinity'));
  expect(all.slots).toEqual({aura:'divinity',frame:'divinity',background:'divinity',emblem:'divinity'});
  const removed=await sql.begin(tx=>changeChristmasEquipment(tx,fallbackPlayer,'frame',null));
  expect(removed).toEqual({collections:['divinity'],slots:{aura:'divinity',background:'divinity',emblem:'divinity'}});

  // The actual scout projection requires a club with a registered competition.
  await sql`update public.clubs set slug='arsenal',name='Arsenal' where id=${club}::uuid`;
  await sql`update public.cards set club_id=${club}::uuid where id in (${card1}::uuid,${card2}::uuid)`;
  for(let index=0;index<4;index++){
   await sql`insert into public.cards(set_id,player_name,position,overall,rating,rarity,role_group,club_id) values
    (${clubSet}::uuid,${'QA Draft Extra '+index},'ST',76,76,'common','FWD',${club}::uuid)`;
  }
  const variants=['premium','elite','jackpot','collector','manager','aesthete'] as const;
  const pack=randomUUID();
  await sql`insert into public.packs(id,set_id,title,odds) values(${pack}::uuid,${clubSet}::uuid,'QA Club Pack','{}'::jsonb)`;
  for(const [index,variant] of variants.entries()) {
   const profileId=ids[index+5]!;
   await sql`insert into public.season_players(season_id,profile_id,position,is_active) values(${season}::uuid,${profileId}::uuid,1,true)`;
   const jackpot=variant==='premium'||variant==='elite'||variant==='jackpot';
   const category=jackpot?'jackpot':'miracle';
   const expected=jackpot?JACKPOT_COUNTS[variant]:MIRACLE_COUNTS[variant];
   await sql.begin(tx=>saveSecretWishLetter(tx,profileId,'own',letter(category),WISH_CLOSE_AT-1));
   const resolver:import('@/lib/repo/secret-wish').WishPlanResolver=(tx,input)=>resolveSecretWishPlan(tx,{...input,plan:formWishGift({
    id:input.plan.id,slot:'own',profile:{id:profileId,nickname:'QA'},players:[],random:()=>0,
    forced:jackpot?{category:'jackpot',level:variant}:{category:'miracle',miracle:variant},
   })});
   if (index===0) {
    await sql`insert into public.season_tactical_items (season_id,profile_id,slot,item,copy) values
     (${season}::uuid,${profileId}::uuid,1,'shield',1),(${season}::uuid,${profileId}::uuid,2,'shield',2),
     (${season}::uuid,${profileId}::uuid,3,'cleanse',1),(${season}::uuid,${profileId}::uuid,4,'cleanse',2),
     (${season}::uuid,${profileId}::uuid,5,'trip',1)`;
    await expect(claimSecretWishWithDelivery(sql,profileId,'own',{},async(tx,input)=>{
     await issueSecretWishReceipt(tx,input);throw Error('QA rollback supply');
    },WISH_MIDNIGHT_AT,resolver)).rejects.toThrow('QA rollback supply');
    expect(await sql`select id from public.pack_grants where profile_id=${profileId}::uuid`).toHaveLength(0);
    expect(await sql`select id from public.dice where profile_id=${profileId}::uuid`).toHaveLength(0);
   }
   const claim=()=>claimSecretWishWithDelivery(sql,profileId,'own',{},issueSecretWishReceipt,WISH_MIDNIGHT_AT,resolver);
   const [first,again]=await Promise.all([claim(),claim()]);
   expect(again.view.gifts).toEqual(first.view.gifts);
   const delivered=first.view.gifts.find(g=>g.slot==='own')!;
   expect(delivered.opened).toBe(true);
   expect(await sql`select points from public.score_events where ref_id=${delivered.id}::uuid`).toEqual([{points:expected.points}]);
   expect(await sql`select id from public.pack_grants where secret_wish_gift_id=${delivered.id}::uuid`).toHaveLength(expected.pack!);
   expect(await sql`select id from public.dice where profile_id=${profileId}::uuid and tier='gold' and sides=6 and consumed_at is null`).toHaveLength(expected.dice!);
   expect(await sql`select id from public.card_instances where owner_id=${profileId}::uuid`).toHaveLength(expected.player!);
   expect(await sql`select item_id from public.winter_cosmetic_grants where profile_id=${profileId}::uuid and source_kind='secret_wish'`).toHaveLength(expected.cosmetic!);
   const scouts=await sql<{id:string;level_final:number}[]>`select id,level_final from public.triumph_chests where secret_wish_gift_id=${delivered.id}::uuid`;
   expect(scouts).toHaveLength(expected.scout!);
   expect(scouts.every(row=>row.level_final===1)).toBe(true);
   if(index===0) {
    const queued=await sql<{item:string;created_at:Date}[]>`select item,created_at from public.season_tactical_pending where secret_wish_gift_id=${delivered.id}::uuid`;
    expect(queued).toHaveLength(1);
    const now=new Date(queued[0]!.created_at.getTime()+1_000);
    const deliver=()=>sql.begin(tx=>applyTacticalPendingDelivery(tx,{profileId,seasonId:season,now}));
    expect((await deliver()).delivered).toHaveLength(0);
    // Model a slot freed by play, including the per-item cap.
    await sql`delete from public.season_tactical_items where season_id=${season} and profile_id=${profileId}
     and slot=(select slot from public.season_tactical_items where season_id=${season} and profile_id=${profileId} order by (item::text=${queued[0]!.item}) desc,slot limit 1)`;
    expect((await deliver()).delivered).toMatchObject([{item:queued[0]!.item,mode:'slot'}]);
    expect((await deliver()).delivered).toHaveLength(0);
    const cosmetics=await loadWinterCosmeticSnapshot(sql,profileId);
    expect(cosmetics.ownedIds).toHaveLength(expected.cosmetic!);
    const itemId=cosmetics.ownedIds[0]!;
    const slot=winterEquipmentSlot(itemId);
    expect((await sql.begin(tx=>applyWinterEquipmentIntent(tx,profileId,{revision:cosmetics.revision,slot,op:'equip',itemId}))).active[slot]).toBe(itemId);
    const [availablePack]=await listUnopenedPacks(profileId,season,sql);
    expect(availablePack?.source).toBe('secret_wish');
    const opened=await openPackGrant({grantId:availablePack!.id,profileId,seasonId:season,random:()=>0},sql);
    expect(opened.cards.length).toBeGreaterThan(0);
    expect(await openPackGrant({grantId:availablePack!.id,profileId,seasonId:season},sql)).toEqual(opened);
   }
   if(index===0||index===2) {
    // Same calls as the standalone Collection entry, with no chest-open step.
    const all=(await listOwnTriumphChests(sql,profileId)).filter(chest=>chest.sourceKind==='secret_wish');
    expect(all).toHaveLength(index===0?1:3);
    const before=(await listCollection(profileId,season,sql)).length;
    for(const {id:chestId} of scouts){
     const options=await sql.begin(tx=>listTriumphChestFamilyOptions(tx,{chestId,profileId}));
     expect(options.options.map(option=>option.family)).toEqual(['scout_draft']);
     await expect(sql.begin(tx=>selectTriumphChestFamily(tx,{chestId,profileId,family:'tactical_set'}))).rejects.toMatchObject({code:'FORBIDDEN'});
     expect(await getOwnTriumphChestResult(sql,outsider,chestId)).toBeNull();
     const start=()=>sql.begin(tx=>selectTriumphChestFamily(tx,{chestId,profileId,family:'scout_draft',collection:'club'}));
     const [first,otherTab]=await Promise.all([start(),start()]);
     expect(first.state).toBe('pending_choice');
     expect(otherTab.pending).toEqual(first.pending);
     const saved=await getOwnTriumphChestResult(sql,profileId,chestId);
     expect(saved?.pending).toEqual(first.pending);
     const keys=(saved?.pending?.options as {optionKey:string}[]).map(option=>option.optionKey);
     expect(keys).toHaveLength(3);
     const confirm=(key:string)=>sql.begin(tx=>confirmTriumphChestScoutDraft(tx,{chestId,profileId,pickOptionKeys:[key]}));
     const results=await Promise.allSettled([confirm(keys[0]!),confirm(keys[1]!)]);
     expect(results.filter(result=>result.status==='fulfilled')).toHaveLength(1);
     expect(results.find(result=>result.status==='rejected')).toMatchObject({reason:{code:'DRAFT_STATE_STALE'}});
     const recovered=await getOwnTriumphChestResult(sql,profileId,chestId);
     expect(recovered?.chest.status).toBe('completed');
     const winningIndex=results.findIndex(result=>result.status==='fulfilled');
     expect((await confirm(keys[winningIndex]!)).receipt?.details.picks).toEqual(recovered?.receipt?.details.picks);
    }
    const after=(await listCollection(profileId,season,sql)).length;
    expect(after-before).toBe(scouts.length);
   }
  }

  for(const [index,multiplier] of ([1,1.5,2,3] as const).entries()) {
   const profileId=ids[11+index]!;
   await sql`insert into public.season_players(season_id,profile_id,position,is_active) values(${season}::uuid,${profileId}::uuid,1,true)`;
   await sql.begin(tx=>saveSecretWishLetter(tx,profileId,'own',letter('gold'),WISH_CLOSE_AT-1));
   const result=await claimSecretWishWithDelivery(sql,profileId,'own',{},issueSecretWishReceipt,WISH_MIDNIGHT_AT,async(_tx,input)=>
    formWishGift({id:input.plan.id,slot:'own',profile:{id:profileId,nickname:'QA'},players:[],random:()=>0,forced:{category:'gold',multiplier}}));
   expect(result.view.gifts.find(g=>g.slot==='own')?.multiplier).toBe(multiplier);
   expect(await sql`select points from public.score_events where profile_id=${profileId}::uuid`).toEqual([{points:1000*multiplier}]);
  }
  for(const [index,collection] of (['singularity','rebirth'] as const).entries()) {
   const profileId=ids[15+index]!;
   await sql.begin(tx=>saveSecretWishLetter(tx,profileId,'own',letter('collection',{collection}),WISH_CLOSE_AT-1));
   const result=await claimSecretWishWithDelivery(sql,profileId,'own',{},issueSecretWishReceipt,WISH_MIDNIGHT_AT,resolveSecretWishPlan);
   expect(result.view.profile.collections).toEqual([collection]);
  }
  // Server-verifiable slot mixing does not alter ownership of either collection.
  const [colGift]=await sql<{gift_id:string}[]>`select gift_id from public.secret_wish_gifts where profile_id=${ids[16]!}::uuid and slot='own'`;
  expect(colGift).toBeTruthy();
  const incomingSender=map.find(row=>row.recipient_id===ids[16]!)!.profile_id;
  const send=await sql.begin(tx=>revealSecretWishRecipient(tx,incomingSender,WISH_OPEN_AT));
  expect(send.recipient?.id).toBe(ids[16]);
  await sql.begin(tx=>saveSecretWishLetter(tx,incomingSender,'other',letter('collection',{collection:'divinity'}),WISH_CLOSE_AT-1));
  const mixed=await claimSecretWishWithDelivery(sql,ids[16]!,'incoming',{},issueSecretWishReceipt,WISH_MIDNIGHT_AT,resolveSecretWishPlan);
  expect(mixed.view.profile.collections).toEqual(['divinity','rebirth']);
  await sql.begin(tx=>changeChristmasEquipment(tx,ids[16]!,'all','rebirth'));
  const equipped=await sql.begin(tx=>changeChristmasEquipment(tx,ids[16]!,'emblem','divinity'));
  expect(equipped).toEqual({collections:['divinity','rebirth'],slots:{aura:'rebirth',frame:'rebirth',background:'rebirth',emblem:'divinity'}});

 }finally{await sql.end();}
},60_000);
