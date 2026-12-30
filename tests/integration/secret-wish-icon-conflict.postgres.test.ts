import {test,expect} from 'vitest';
import postgres from 'postgres';
import {randomUUID} from 'node:crypto';
import {WISH_EVENT_ID,WISH_OPEN_AT,WISH_CLOSE_AT,WISH_MIDNIGHT_AT,type WishLetter} from '@/lib/secret-wish/model';
import {prepareSecretWishDraw,readSecretWish,saveSecretWishLetter,revealSecretWishRecipient,claimSecretWishWithDelivery,claimSecretWish} from '@/lib/repo/secret-wish';
import {issueSecretWishReceipt} from '@/lib/secret-wish/grants';
import {resolveSecretWishPlan} from '@/lib/secret-wish/supply';
const connection=process.env.ART12_ICON_TEST_DB;
// Only a disposable isolated test DB with empty roster. No production economy writes.
test.skipIf(!connection)('PostgreSQL: own priority, both orders, concurrent claims, validated rarity and exact immutable bonus plan',async()=>{
 const url=new URL(connection!);expect(url.hostname).toBe('127.0.0.1');expect(url.pathname).toMatch(/^\/footballrace_regression_art12_icon(?:_|$)/);
 const sql=postgres(connection!,{max:8,onnotice:()=>{}});const ids=Array.from({length:3},()=>randomUUID());const [a,b,c]=ids as [string,string,string];
 const priorFlag=process.env.ART12_SECRET_WISH_ICON_CONFLICT_POLICY;
 process.env.ART12_SECRET_WISH_ICON_CONFLICT_POLICY='true';
 try{
  expect(await sql`select profile_id from public.secret_wish_participants where campaign_id=${WISH_EVENT_ID}`).toHaveLength(0);
  for(const id of ids){await sql`insert into auth.users(id) values(${id}::uuid)`;await sql`insert into public.profiles(id,nickname) values(${id}::uuid,${'QA-'+id.slice(0,8)})`;}
  const season=randomUUID(),clubOne=randomUUID(),clubTwo=randomUUID();
  await sql`insert into public.seasons (id,slug,title,starts_on,ends_on,board_seed,route_version,status) values(${season}::uuid,${'mail-'+season},'QA ART12',current_date,current_date,1,'large-season-v1','active')`;
  await sql`insert into public.season_players ${sql(ids.map(profile_id=>({season_id:season,profile_id,position:1,is_active:true})))}`;
  await sql`insert into public.clubs(id,name,slug) values(${clubOne}::uuid,'QA First','mail-first'),(${clubTwo}::uuid,'QA Second','mail-second')`;
  const setId=randomUUID();await sql`insert into public.card_sets(id,kind,title,is_active) values(${setId}::uuid,'club','QA ICONS',true)`;
  const cards=Array.from({length:9},()=>randomUUID());const main=cards[0]!,alt=cards[1]!,wrong=cards[8]!;
  for(let i=0;i<cards.length;i++)await sql`insert into public.cards(id,set_id,player_name,position,rarity,rating,overall,role_group,club_name,club_id) values(${cards[i]!}::uuid,${setId}::uuid,${'QA Player '+i},'ST',${i<3?'legend':'epic'},${i<3?90:86},${i<3?90:86},'FWD',${i<3?'QA First':'QA Second'},${i<3?clubOne:clubTwo}::uuid)`;
  await sql.begin(tx=>prepareSecretWishDraw(tx,ids,WISH_OPEN_AT-1));await sql`update public.secret_wish_campaigns set enabled=true where campaign_id=${WISH_EVENT_ID}`;
  const wish:WishLetter={category:'icons',playerId:main,text:'QA wish',submitted:true};
  for(const id of ids){await sql.begin(tx=>revealSecretWishRecipient(tx,id,WISH_OPEN_AT));await sql.begin(tx=>saveSecretWishLetter(tx,id,'own',wish,WISH_CLOSE_AT-1));await sql.begin(tx=>saveSecretWishLetter(tx,id,'other',wish,WISH_CLOSE_AT-1));}
  expect((await readSecretWish(sql,a,WISH_MIDNIGHT_AT-1)).gifts).toEqual([]);
  const sealed=await readSecretWish(sql,a,WISH_MIDNIGHT_AT);expect(sealed.gifts[0]?.playerId).toBe(main);expect(sealed.gifts[1]).toMatchObject({needsPlayer:true,replacementRarity:'legend',rewards:[]});expect(sealed.gifts[1]?.eligiblePlayerIds).toContain(alt);
  await expect(sql.begin(tx=>claimSecretWish(tx,a,'incoming',{playerId:main},undefined,WISH_MIDNIGHT_AT))).rejects.toThrow();
  await expect(sql.begin(tx=>claimSecretWish(tx,a,'incoming',{playerId:wrong},undefined,WISH_MIDNIGHT_AT))).rejects.toThrow();
  expect(await sql`select * from public.secret_wish_gifts where profile_id=${a}::uuid`).toHaveLength(0);
  const claim=(id:string,slot:'own'|'incoming',playerId?:string)=>claimSecretWishWithDelivery(sql,id,slot,playerId?{playerId}:{},issueSecretWishReceipt,WISH_MIDNIGHT_AT+10,resolveSecretWishPlan);
  await claim(a,'incoming',alt);await claim(a,'own'); // incoming first
  await claim(b,'own');const bAlt=(await readSecretWish(sql,b,WISH_MIDNIGHT_AT+20)).gifts.find(g=>g.slot==='incoming')?.eligiblePlayerIds?.[0];expect(bAlt).toBeTruthy();await claim(b,'incoming',bAlt); // own first
  await Promise.all([claim(c,'own'),claim(c,'incoming',alt)]); // both tabs simultaneously
  for(const id of ids){const v=await readSecretWish(sql,id,WISH_MIDNIGHT_AT+100);expect(v.gifts).toHaveLength(2);expect(v.gifts.every(g=>g.opened)).toBe(true);expect(v.gifts.find(g=>g.slot==='own')?.playerId).toBe(main);expect(v.gifts.find(g=>g.slot==='incoming')?.playerId).not.toBe(main);const all=v.gifts.flatMap(g=>g.rewards);expect(all).toHaveLength(6);expect(new Set(all.map(r=>r.playerId)).size).toBe(6);expect(v.sender).toBeUndefined();expect(v.receivedLetter).toBeUndefined();}
  const frozen=await sql`select * from public.secret_wish_gifts order by profile_id,slot`;
  await Promise.all([claim(a,'incoming',wrong),claim(a,'incoming',main),claim(a,'own')]);
  expect(await sql`select * from public.secret_wish_gifts order by profile_id,slot`).toEqual(frozen);
  expect(await sql`select * from public.secret_wish_icon_grants`).toHaveLength(6);
  expect(await sql`select * from public.card_instances`).toHaveLength(18);
 }finally{if(priorFlag===undefined)delete process.env.ART12_SECRET_WISH_ICON_CONFLICT_POLICY;else process.env.ART12_SECRET_WISH_ICON_CONFLICT_POLICY=priorFlag;await sql.end();}
},60_000);
