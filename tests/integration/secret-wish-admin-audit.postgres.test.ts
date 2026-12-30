import {test,expect} from 'vitest';
import postgres from 'postgres';
import {randomUUID} from 'node:crypto';
import {readSecretWishAdminAudit,readSecretWishAuditBody} from '@/lib/repo/secret-wish-admin-audit';
import {WISH_EVENT_ID} from '@/lib/secret-wish/model';
const connection=process.env.ART12_ADMIN_AUDIT_TEST_DB;
const rollback=new Error('QA rollback marker');
// Use a SEPARATE disposable database with all source migrations and an empty ART-12 roster.
test.skipIf(!connection)('ART-12 actual PostgreSQL: private admin audit, canonical collisions, counted pool and read-only state',async()=>{
  const url=new URL(connection!);expect(url.hostname).toBe('127.0.0.1');expect(url.pathname).toMatch(/^\/footballrace_regression_art12_admin(?:_|$)/);
  const sql=postgres(connection!,{max:1,onnotice:()=>{}});
  try {
    await expect(sql.begin(async tx=>{
      expect(await tx`select profile_id from public.secret_wish_participants where campaign_id=${WISH_EVENT_ID}`).toHaveLength(0);
      const a=randomUUID(),b=randomUUID(),c=randomUUID(),canonical=randomUUID(),main=randomUUID(),duplicate=randomUUID(),alt=randomUUID(),set1=randomUUID(),set2=randomUUID();
      for(const id of [a,b,c]){await tx`insert into auth.users(id) values(${id}::uuid)`;await tx`insert into public.profiles(id,nickname,role) values(${id}::uuid,${'QA-'+id.slice(0,8)},${id===c?'player':'admin'})`;}
      await tx`insert into public.card_sets(id,kind,title,is_active) values(${set1}::uuid,'club','QA Audit Set 1',true),(${set2}::uuid,'club','QA Audit Set 2',true)`;
      await tx`insert into public.players(id,name,name_normalized) values(${canonical}::uuid,'QA Audit Player',${'qa-'+canonical})`;
      await tx`insert into public.cards(id,set_id,player_name,position,overall,rating,rarity,role_group,player_id) values(${main}::uuid,${set1}::uuid,'QA Main','ST',90,90,'legend','FWD',${canonical}::uuid),(${duplicate}::uuid,${set2}::uuid,'QA Alternate Template','ST',89,89,'legend','FWD',${canonical}::uuid),(${alt}::uuid,${set1}::uuid,'QA Other Player','ST',91,91,'legend','FWD',null)`;
      await tx`update public.secret_wish_campaigns set enabled=true,roster_locked_at=clock_timestamp() where campaign_id=${WISH_EVENT_ID}`;
      await tx`insert into public.secret_wish_participants(campaign_id,profile_id,recipient_id) values(${WISH_EVENT_ID},${a}::uuid,${b}::uuid),(${WISH_EVENT_ID},${b}::uuid,${c}::uuid),(${WISH_EVENT_ID},${c}::uuid,${a}::uuid)`;
      await tx`insert into public.secret_wish_letters(campaign_id,profile_id,kind,category,body,player_card_id,submitted) values(${WISH_EVENT_ID},${a}::uuid,'other','icons','QA BODY 1',${duplicate}::uuid,true),(${WISH_EVENT_ID},${b}::uuid,'own','icons','QA BODY 2',${main}::uuid,true),(${WISH_EVENT_ID},${b}::uuid,'other','miracle','PRIVATE DRAFT',null,false),(${WISH_EVENT_ID},${c}::uuid,'other','gold','ADMIN SURPRISE',null,true)`;
      const before=await tx`select * from public.secret_wish_letters order by profile_id,kind`;
      const snapshot=await readSecretWishAdminAudit(tx,a,true);
      expect(snapshot).toMatchObject({submitted:3,expected:6,campaignEnabled:true,applicationEnabled:true});
      expect(snapshot.rows.find(r=>r.profileId===b)).toMatchObject({issues:['incoming_invalid_card','same_player'],sameRarityAlternates:expect.any(Number)});
      expect(snapshot.rows.find(r=>r.profileId===b)!.sameRarityAlternates).toBeGreaterThanOrEqual(1);
      expect(snapshot.rows.find(r=>r.profileId===a)?.incoming.status).toBe('hidden');
      expect(snapshot.rows.find(r=>r.profileId===c)?.incoming.status).toBe('draft');
      expect(JSON.stringify(snapshot)).not.toMatch(/PRIVATE DRAFT|ADMIN SURPRISE|QA BODY|canonical_key|recipient_id|sender_id/);
      await expect(readSecretWishAuditBody(tx,a,a,'incoming')).rejects.toMatchObject({code:'FORBIDDEN'});
      await expect(readSecretWishAuditBody(tx,a,c,'incoming')).rejects.toMatchObject({code:'NOT_FOUND'});
      expect(await readSecretWishAuditBody(tx,a,b,'incoming')).toBe('QA BODY 1');
      expect(await readSecretWishAuditBody(tx,a,b,'own')).toBe('QA BODY 2');
      expect(await tx`select * from public.secret_wish_letters order by profile_id,kind`).toEqual(before);
      await tx`insert into public.secret_wish_late_draw_audit(campaign_id,actor_id,locked_at,participants) values(${WISH_EVENT_ID},${a}::uuid,clock_timestamp(),3)`;
      const organizerRow=async()=> (await readSecretWishAdminAudit(tx,a,true)).rows.find(r=>r.profileId===a)!;
      expect((await organizerRow()).organizerIncoming).toEqual({category:'gold',potentialConflict:false});
      await tx`insert into public.secret_wish_letters(campaign_id,profile_id,kind,category,body,player_card_id,submitted)
        values(${WISH_EVENT_ID},${a}::uuid,'own','icons','QA Own',${main}::uuid,true)`;
      await tx`update public.secret_wish_letters set category='icons',player_card_id=${duplicate}::uuid
        where campaign_id=${WISH_EVENT_ID} and profile_id=${c}::uuid and kind='other'`;
      const collision=await organizerRow();
      expect(collision.organizerIncoming).toEqual({category:'icons',potentialConflict:true});
      expect(collision.incoming).toEqual({status:'hidden',category:null,collection:null,updatedAt:null,card:null});
      expect(collision.sameRarityAlternates).toBeNull();
      expect(JSON.stringify(collision)).not.toMatch(/ADMIN SURPRISE|QA Alternate Template/);
      expect(JSON.stringify(collision)).not.toContain(c);
      const otherAdmin=await readSecretWishAdminAudit(tx,b,true);
      expect(otherAdmin.rows.every(r=>r.organizerIncoming===undefined)).toBe(true);
      await expect(readSecretWishAuditBody(tx,a,a,'incoming')).rejects.toMatchObject({code:'FORBIDDEN'});
      await tx`update public.secret_wish_letters set submitted=false where campaign_id=${WISH_EVENT_ID} and profile_id=${c}::uuid and kind='other'`;
      expect((await organizerRow()).organizerIncoming).toBeUndefined();
      expect(await tx`select * from public.secret_wish_gifts where campaign_id=${WISH_EVENT_ID}`).toHaveLength(0);
      throw rollback;
    })).rejects.toBe(rollback);
  } finally {await sql.end();}
},60_000);
