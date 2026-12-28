import {test,expect,vi} from 'vitest';
import postgres from 'postgres';
const ctx=vi.hoisted(()=>({viewer:null as null|{profileId:string;role:string},sql:null as any}));
vi.mock('@/lib/auth/session',()=>({getViewer:async()=>ctx.viewer}));
vi.mock('@/lib/db',()=>({db:()=>ctx.sql}));
vi.mock('@/lib/env',()=>({hasDatabase:()=>true}));
import {getMySecretWishAction,saveMySecretWishLetterAction,claimMySecretWishGiftAction,revealMySecretWishSenderAction,prepareSecretWishDrawAction,prepareLateSecretWishDrawAction,secretWishDiagnosticsAction} from '@/lib/actions/secret-wish';
import {getMySecretWishMapStatusAction} from '@/lib/actions/secret-wish-map';
import {getMyNewYearShowStatusAction} from '@/lib/actions/new-year-show';
const connection=process.env.ART12_TEST_DB;
test.skipIf(!connection)('Server action boundary: authenticated profile, strict payload, spectator/admin, server clock, new-year audience',async()=>{
 const url=new URL(connection!);expect(url.hostname).toBe('127.0.0.1');expect(url.pathname).toMatch(/^\/footballrace_regression_art12/);const sql=postgres(connection!,{max:4,onnotice:()=>{}});ctx.sql=sql;
 const original=process.env.ART12_SECRET_WISH_ENABLED;
 const originalLate=process.env.ART12_SECRET_WISH_LATE_DRAW_ENABLED;
 try{
  const [participant]=await sql<{profile_id:string}[]>`select profile_id from public.secret_wish_participants limit 1`;
  const [outsider]=await sql<{id:string}[]>`select p.id from public.profiles p where p.id not in(select profile_id from public.secret_wish_participants) limit 1`;
  expect(participant).toBeTruthy();expect(outsider).toBeTruthy();const profileId=participant!.profile_id;
  process.env.ART12_SECRET_WISH_ENABLED='false';ctx.viewer={profileId,role:'player'};expect(await getMySecretWishAction()).toMatchObject({ok:false,code:'FORBIDDEN'});expect(await getMyNewYearShowStatusAction()).toEqual({ok:false});
  process.env.ART12_SECRET_WISH_ENABLED='true';ctx.viewer=null;expect(await getMySecretWishAction()).toMatchObject({ok:false,code:'AUTH_REQUIRED'});
  ctx.viewer={profileId,role:'spectator'};expect(await saveMySecretWishLetterAction({kind:'own',letter:{category:'gold',text:'QA',submitted:true}})).toMatchObject({ok:false,code:'FORBIDDEN'});expect(await getMySecretWishMapStatusAction()).toEqual({ok:false});expect(await getMyNewYearShowStatusAction()).toEqual({ok:false});
  ctx.viewer={profileId,role:'player'};const read=await getMySecretWishAction();expect(read.ok).toBe(true);if(read.ok)expect(read.data.profile.id).toBe(profileId);
  expect(await prepareSecretWishDrawAction({profileIds:[profileId,outsider!.id]})).toMatchObject({ok:false,code:'FORBIDDEN'});
  expect(await secretWishDiagnosticsAction()).toMatchObject({ok:false,code:'FORBIDDEN'});
  expect(await saveMySecretWishLetterAction({kind:'own',recipientId:outsider!.id,letter:{category:'gold',text:'QA',submitted:true}})).toMatchObject({ok:false,code:'INVALID_INPUT'});
  expect(await saveMySecretWishLetterAction({kind:'own',letter:{category:'gold',text:'x'.repeat(4001),submitted:true}})).toMatchObject({ok:false,code:'INVALID_INPUT'});
  expect(await saveMySecretWishLetterAction({kind:'own',letter:{category:'gold',text:'QA',submitted:true,points:999999}})).toMatchObject({ok:false,code:'INVALID_INPUT'});
  expect(await claimMySecretWishGiftAction({slot:'own',serverNow:9999999999999})).toMatchObject({ok:false,code:'INVALID_INPUT'});
  expect(await claimMySecretWishGiftAction({slot:'own',selection:{multiplier:3}})).toMatchObject({ok:false,code:'INVALID_INPUT'});
  expect(await revealMySecretWishSenderAction()).toMatchObject({ok:false});
  const map=await getMySecretWishMapStatusAction();expect(map.ok).toBe(true);const show=await getMyNewYearShowStatusAction();expect(show.ok).toBe(true);if(show.ok){expect(show.profileId).toBe(profileId);expect(Math.abs(show.serverNow-Date.now())).toBeLessThan(15000);}
  ctx.viewer={profileId:outsider!.id,role:'player'};expect(await getMySecretWishAction()).toMatchObject({ok:false,code:'FORBIDDEN'});expect(await getMySecretWishMapStatusAction()).toEqual({ok:false});expect(await getMyNewYearShowStatusAction()).toMatchObject({ok:true,profileId:outsider!.id});
  ctx.viewer={profileId,role:'admin'};
  process.env.ART12_SECRET_WISH_LATE_DRAW_ENABLED='false';
  expect(await prepareLateSecretWishDrawAction({profileIds:[profileId,outsider!.id]})).toMatchObject({ok:false,code:'FORBIDDEN'});
  const d=await secretWishDiagnosticsAction();expect(d.ok).toBe(true);if(d.ok){expect(d.data).toHaveProperty('participants');expect(d.data).not.toHaveProperty('recipient_id');}
 }finally{if(original===undefined)delete process.env.ART12_SECRET_WISH_ENABLED;else process.env.ART12_SECRET_WISH_ENABLED=original;if(originalLate===undefined)delete process.env.ART12_SECRET_WISH_LATE_DRAW_ENABLED;else process.env.ART12_SECRET_WISH_LATE_DRAW_ENABLED=originalLate;ctx.viewer=null;await sql.end();}
});
