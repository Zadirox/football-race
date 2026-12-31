'use client';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { ensureAndOpenPromotionTriumphChestAction, openMyTriumphChestAction, listMyTriumphChestOptionsAction, selectTriumphChestFamilyAction, getMyTriumphChestResultAction, confirmTriumphChestScoutDraftAction, resolveTriumphChestCaseCollectionAction } from '@/lib/actions/triumph-chests';
import { getMyWinterEquipmentAction, equipWinterEquipmentAction } from '@/lib/actions/winter-cosmetics';
import { promotionLevelForChapter, type TriumphChestFamily, type TriumphChestPublicView, type TriumphChestReceiptView } from '@/lib/game/triumph-chests';
import { scoutMutationNotice, type ScoutReadback } from '@/lib/game/scout-draft-recovery';
import type { WinterEquipmentIntent } from '@/lib/game/winter-equipment-contract';
import { RewardGallery, type RewardGalleryItem } from '@/components/winter-chests/RewardGallery';
import { RewardChoiceEmblems, REWARD_LABELS, REWARD_FAMILIES, type RewardChoice, type RewardCollection } from '@/components/winter-chests/RewardChoiceEmblems';
import { RewardJourneyDialog, RewardJourneyStage, preloadRewardCinema, tierArt, TIER_TITLE, type ChestTier } from '@/components/winter-chests/RewardJourneyStage';
import { parsePublicRewardDetails, publicRewardText, type RewardDetails } from './reward-public-details';
import { RewardDetailGroups } from './RewardDetailsDialog';
import { RewardIndividuality } from '@/components/winter-chests/RewardIndividuality';
import { SavedScoutPending, type ScoutPickInput } from '@/components/winter-promotions/SavedScoutPresentation';
import { OtherRewardReceipt, PendingMysteryCase } from '@/components/winter-promotions/OtherRewardReceipt';
import styles from '@/components/winter-chests/reward-journey.module.css';

export type PromotionJourneyInput={seasonId:string;chapter:number};
export type RewardJourneyHandle={openPromotion(input:PromotionJourneyInput):boolean};
export type RewardJourneyTransport={
 openPromotion?(input:PromotionJourneyInput):Promise<unknown>;
 open(input:{chestId:string}):Promise<unknown>; options(input:{chestId:string}):Promise<unknown>;
 select(input:{chestId:string;family:TriumphChestFamily;collection?:RewardCollection|null}):Promise<unknown>;
 result(input:{chestId:string}):Promise<unknown>;
 draft(input:{chestId:string}&ScoutPickInput):Promise<unknown>;
 resolveCase(input:{chestId:string;collection:RewardCollection}):Promise<unknown>;
 readEquipment():Promise<unknown>; equipEquipment(input:WinterEquipmentIntent):Promise<unknown>;
};
const LIVE:RewardJourneyTransport={openPromotion:ensureAndOpenPromotionTriumphChestAction,open:openMyTriumphChestAction,options:listMyTriumphChestOptionsAction,select:selectTriumphChestFamilyAction,
 result:getMyTriumphChestResultAction,draft:confirmTriumphChestScoutDraftAction,resolveCase:resolveTriumphChestCaseCollectionAction,
 readEquipment:getMyWinterEquipmentAction,equipEquipment:equipWinterEquipmentAction};
type Chest = Partial<TriumphChestPublicView>&Pick<TriumphChestPublicView,'id'|'status'>;
type SceneProps={base:ChestTier;final:ChestTier;context:AudioContext|null;replay?:boolean};
type Run={id:string; key:number; origin?:'map'; level:1|2|3|4|null; base:ChestTier; final:ChestTier; kind:'open'|'direct'|'resume'|'history'|'cinema'; directScout?:boolean; scene:SceneProps|null; phase:'opening'|'choice'|'result'; receipt?:TriumphChestReceiptView; pendingOffer?:Record<string,unknown>; casePresented?:boolean; lockedFamily?:TriumphChestFamily; choices?:RewardChoice[]; santaBonus?:RewardDetails; error?:string;};
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const familyOf=(x:unknown):TriumphChestFamily|undefined=>typeof x==='string'&&REWARD_FAMILIES.includes(x as TriumphChestFamily)?x as TriumphChestFamily:undefined;
const levelOf=(x:unknown):1|2|3|4|null=>x===1||x===2||x===3||x===4?x:null;
const isCollection=(x:unknown):x is RewardCollection=>x==='club'||x==='national';
function parseChest(data:unknown,id?:string):Chest|undefined {
 const raw=obj(data);if(typeof raw.id!=='string'||!raw.id||(id!==undefined&&raw.id!==id)||!['earned','available','pending_choice','completed','cancelled'].includes(String(raw.status)))return;
 return raw as Chest;
}
function receiptOf(value:unknown,id:string):TriumphChestReceiptView|undefined{
 const r=obj(value);if(r.chestId!==id||!familyOf(r.family)||!levelOf(r.level)||!r.details||typeof r.details!=='object'||Array.isArray(r.details))return;
 return r as TriumphChestReceiptView;
}
function projectDetails(value:unknown,family:TriumphChestFamily,level:Run['level']){
 const raw=obj(value);
 if(raw.version==='triumph-reward-details-v1'&&((raw.family!==undefined&&raw.family!==family)||(raw.level!==undefined&&raw.level!==level)))return;
 return parsePublicRewardDetails(value);
}
function asChoices(value:unknown,level:Run['level']):RewardChoice[] {
 if(!Array.isArray(value))return [];
 const map=new Map<TriumphChestFamily,RewardChoice>();
 for(const entry of value){
  const n=obj(entry),f=familyOf(n.family);
  if(!f||map.has(f)||typeof n.available!=='boolean')continue;
  const desc=publicRewardText(n.reason,420)??null;
  const summary=publicRewardText(n.publicContents);
  // A blocked option cannot promise a grant; a short draft pool must not promise a fixed size.
  const publicContents=n.available&&(f!=='scout_draft'||!summary||!(/из\s+\d+\s+досье/i.test(summary)))?summary:undefined;
  const details=projectDetails(n.publicDetails,f,level);
  const publicDetails=details&&!n.available?{...details,guaranteed:undefined}:details;
  map.set(f,{family:f,available:n.available,reason:desc,publicContents,publicDetails,requiresCollectionChoice:n.requiresCollectionChoice===true,allowedCollections:Array.isArray(n.allowedCollections)?n.allowedCollections.filter(isCollection):[]});
 }
 return [...map.values()];
}
const safeError=(r:Record<string,unknown>,fallback:string)=>typeof r.message==='string'&&/[а-яё]/i.test(r.message)?r.message:fallback;
function gal(c:Chest):RewardGalleryItem|null {
 if(c.status!=='available'&&c.status!=='pending_choice'&&c.status!=='completed')return null;
 const santa=c.sourceKind==='santa_gift';
 const scout=c.sourceKind==='secret_wish';
 const level=levelOf(c.status==='available'?(c.levelEarned??c.level):(c.levelFinal??c.level??c.levelEarned));
 const date=c.status==='completed'?c.completedAt:c.earnedAt;
 const validDate=typeof date==='string'&&Number.isFinite(Date.parse(date))?new Date(date):null;
 const source=c.sourceKind==='promotion'?'Повышение дивизиона':c.sourceKind==='achievement_threshold'?'Достижение':santa?'Сезонный подарок':scout?'Тайное желание':undefined;
 const reward=familyOf(c.selectedFamily);
 return {id:c.id,title:scout?'Набор скаута':santa?'Подарок Санты':level?TIER_TITLE[tierArt(level)]:'Сундук триумфа',kind:scout?'scout':santa?'santa':'triumph',tier:level,status:c.status,
  source,dateTime:validDate?.toISOString(),dateLabel:validDate?new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Moscow'}).format(validDate):undefined,
  rewardFamily:c.status==='completed'?reward:undefined,rewardLabel:c.status==='completed'&&reward?REWARD_LABELS[reward]:undefined};
}

export function RewardJourney({chests,triumphEnabled,localReview,mapRef,onPromotionCompleted}: {
 chests?:Chest[];triumphEnabled:boolean;localReview?:RewardJourneyTransport;mapRef?:Ref<RewardJourneyHandle>;onPromotionCompleted?:()=>void;
}) {
 const qa=Boolean(localReview), api=localReview??LIVE;
 const [items,setItems]=useState(chests??[]),[run,setRun]=useState<Run|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const current=useRef<Run|null>(null),seq=useRef(0),working=useRef<number|null>(null),audio=useRef<AudioContext|null>(null);
 useEffect(()=>()=>{const ctx=audio.current;if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{});current.current=null;},[]);
 const gallery=useMemo(()=>items.map(gal).filter((x):x is RewardGalleryItem=>x!==null),[items]);
 function change(key:number,patch:Partial<Run>){if(current.current?.key!==key)return;const next={...current.current,...patch};current.current=next;setRun(next);}
 function upsert(chest:Chest){setItems(prev=>prev.some(x=>x.id===chest.id)?prev.map(x=>x.id===chest.id?{...x,...chest}:x):[chest,...prev]);}
 function dismiss(){
  const completed=current.current;
  if(completed?.origin==='map'&&completed.receipt)onPromotionCompleted?.();
  current.current=null;setRun(null);working.current=null;setBusy(false);
  const a=audio.current;audio.current=null;if(a&&a.state!=='closed')void a.close().catch(()=>{});
 }
 function start(c:Chest,kind:Run['kind'],origin?:Run['origin']){
  if(current.current)return;
  setNotice('');
  if(kind==='open'||kind==='cinema'){
   if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)void preloadRewardCinema().catch(()=>{});
   try{audio.current=new AudioContext();void audio.current.resume().catch(()=>{});}catch{audio.current=null;}
  }
  const base=tierArt(c.levelEarned??c.level,c.sourceKind==='santa_gift');
  const final=kind==='open'?base:tierArt(c.levelFinal??c.level??c.levelEarned,c.sourceKind==='santa_gift');
  const key=++seq.current;
  const r:Run={id:c.id,key,base,final,kind,origin,level:levelOf(kind==='open'?(c.levelEarned??c.level):(c.levelFinal??c.level??c.levelEarned)),scene:kind==='cinema'?{base,final,replay:true,context:audio.current}:null,
   directScout:c.sourceKind==='secret_wish',phase:kind==='resume'||kind==='direct'?'choice':kind==='history'?'result':'opening',lockedFamily:kind==='resume'?familyOf(c.selectedFamily):undefined};
  current.current=r;setRun(r);return r;
 }
 async function loadChoices(r:Run){
  const next=obj(await api.options({chestId:r.id}));
  if(current.current?.key!==r.key)return;
  if(next.ok!==true){change(r.key,{choices:[],error:safeError(next,'Не удалось загрузить варианты наград.')});return;}
  const c=parseChest(next.chest,r.id);
  if(c){
   upsert(c);
   if(c.status==='completed') { change(r.key,{kind:'history',phase:'result'});await readResult(r);return; }
   if(c.status==='cancelled'||c.status==='earned'){
    change(r.key,{phase:'result',lockedFamily:undefined,pendingOffer:undefined,error:'Этот сундук сейчас недоступен.'});
    return;
   }
  }
  const level=levelOf(c?.levelFinal??c?.level)??r.level;
  const choices=asChoices(next.options,level);
  const lockedFamily=c?.status==='pending_choice'?familyOf(c.selectedFamily):undefined;
  change(r.key,{choices,level,santaBonus:(c?.sourceKind==='santa_gift'||current.current?.final==='santa')?parsePublicRewardDetails(next.publicSantaBonus)??current.current?.santaBonus:undefined,lockedFamily:c?lockedFamily:current.current?.lockedFamily,pendingOffer:lockedFamily?(next.pending?obj(next.pending):current.current?.pendingOffer):undefined,error:choices.length||lockedFamily==='scout_draft'?undefined:'Список наград пока недоступен.'});
  if(lockedFamily&&!next.pending&&!current.current?.pendingOffer)await reconcile(r);
 }
 async function readResult(r:Run){
  const next=obj(await api.result({chestId:r.id}));if(current.current?.key!==r.key)return;
  const chest=parseChest(next.chest,r.id);
  if(next.ok===true&&chest)upsert(chest);
  const receipt=next.ok===true && chest?.status==='completed'?receiptOf(next.receipt,r.id):undefined;
  change(r.key,{phase:'result',receipt,santaBonus:chest?.sourceKind==='santa_gift'?parsePublicRewardDetails(next.publicSantaBonus):undefined,error:receipt?undefined:safeError(next,'Не удалось прочитать сохранённую награду.')});
 }
 async function acceptOpened(r:Run,reply:unknown,expectedId?:string,promotion?:PromotionJourneyInput){
  const next=obj(reply);
  if(current.current?.key!==r.key)return;
  const ch=parseChest(next.chest,expectedId);
  if(next.ok!==true||!ch||(promotion&&(ch.sourceKind!=='promotion'||ch.seasonId!==promotion.seasonId))||
    !['available','pending_choice','completed'].includes(ch.status)){
   openingError(r,safeError(next,'Не удалось открыть сундук. Попробуй ещё раз.'));
   return;
  }
  upsert(ch);
  const level=levelOf(ch.levelFinal??ch.level??ch.levelEarned);
  const final=tierArt(level,ch.sourceKind==='santa_gift');
  change(r.key,{id:ch.id,final,level,santaBonus:final==='santa'?parsePublicRewardDetails(next.publicSantaBonus):undefined});
  const accepted={...r,id:ch.id,final,level};
  if(ch.status==='completed'){
   change(r.key,{kind:'history',phase:'result'});
   const receipt=receiptOf(next.receipt,ch.id);
   if(receipt){change(r.key,{receipt});return;}
   await readResult(accepted);return;
  }
  // Existing real pending represents a saved family. A fixture can likewise expose
  // a just-opened chest with no locked family and explicit first-open options.
  const lockedFamily=familyOf(ch.selectedFamily);
  if(ch.status==='pending_choice'&&(promotion||lockedFamily)){
   change(r.key,{phase:'choice',kind:'resume',lockedFamily,pendingOffer:next.pending?obj(next.pending):undefined});
  }else{
   change(r.key,{scene:{base:r.base,final,context:audio.current}});
  }
  const opts=asChoices(next.options,level);
  if(opts.length&&(!lockedFamily||next.pending))change(r.key,{choices:opts,santaBonus:final==='santa'?parsePublicRewardDetails(next.publicSantaBonus):undefined});
  else await loadChoices(accepted).catch(()=>change(r.key,{choices:[],error:'Не удалось загрузить варианты наград.'}));
 }
 function openingError(r:Run,message:string){
  if(current.current?.key!==r.key)return;
  if(r.origin==='map'){change(r.key,{phase:'result',error:message});return;}
  dismiss();setNotice(message);
 }
 async function open(id:string){
  const c=items.find(x=>x.id===id&&x.status==='available');if(!c||!triumphEnabled)return;
  const r=start(c,c.sourceKind==='secret_wish'?'direct':'open');if(!r)return;
  if(r.directScout){
   await loadChoices(r).catch(()=>change(r.key,{choices:[],error:'Не удалось загрузить варианты драфта.'}));
   return;
  }
  try{await acceptOpened(r,await api.open({chestId:id}),id);}
  catch{openingError(r,'Не удалось загрузить открытие. Попробуй ещё раз.');}
 }
 useImperativeHandle(mapRef,()=>({
  openPromotion(input){
   const level=promotionLevelForChapter(input.chapter);
   if(!triumphEnabled||!api.openPromotion||!level)return false;
   // No client-generated chest ID: only the returned authoritative ID may reach read/select.
   const r=start({id:'',status:'available',levelEarned:level,sourceKind:'promotion'},'open','map');
   if(!r)return false;
   void api.openPromotion(input).then(reply=>acceptOpened(r,reply,undefined,input))
    .catch(()=>openingError(r,'Не удалось загрузить открытие. Попробуй ещё раз.'));
   return true;
  },
 }));
 function resume(id:string){
  const c=items.find(x=>x.id===id&&x.status==='pending_choice');if(!c||!triumphEnabled)return;
  const r=start(c,'resume');if(r)void loadChoices(r).catch(()=>change(r.key,{choices:[],error:'Не удалось загрузить варианты наград.'}));
 }
 function history(id:string){
  const c=items.find(x=>x.id===id&&x.status==='completed');if(!c)return;
  const r=start(c,'history');if(r)void readResult(r).catch(()=>change(r.key,{error:'Не удалось загрузить сохранённую награду.'}));
 }
 function replayCinema(id:string){const c=items.find(x=>x.id===id&&x.status==='completed');if(c)start(c,'cinema');}
 // One read after an interrupted response. Only this chest ID may recover the screen.
 async function reconcile(r:Run):Promise<ScoutReadback>{
  const next=obj(await api.result({chestId:r.id}));
  if(current.current?.key!==r.key||next.ok!==true)return 'unreadable';
  const c=parseChest(next.chest,r.id);
  if(!c)return 'unreadable';
  upsert(c);
  const level=levelOf(c.levelFinal??c.level??c.levelEarned)??r.level;
  const final=tierArt(level,c.sourceKind==='santa_gift');
  if(c.status==='completed'){
   const receipt=receiptOf(next.receipt,r.id);
   change(r.key,{kind:'history',phase:'result',level,final,receipt,lockedFamily:undefined,pendingOffer:undefined,
    santaBonus:c.sourceKind==='santa_gift'?parsePublicRewardDetails(next.publicSantaBonus)??r.santaBonus:undefined,
    error:receipt?undefined:'Сундук уже завершён. Подробности награды пока недоступны.'});
   return 'completed';
  }
  const family=c.status==='pending_choice'?familyOf(c.selectedFamily):undefined;
  if(family){
   change(r.key,{kind:'resume',phase:'choice',level,final,lockedFamily:family,pendingOffer:next.pending?obj(next.pending):undefined,
    error:next.pending?undefined:'Сундук ожидает выбора, но содержание досье пока не загрузилось.'});
   return 'pending';
  }
  if(c.status==='available'){
   change(r.key,{phase:'choice',level,final,lockedFamily:undefined,pendingOffer:undefined});
   return 'available';
  }
  change(r.key,{phase:'result',level,final,lockedFamily:undefined,pendingOffer:undefined,receipt:undefined,
   error:'Этот сундук сейчас недоступен. Вернись к наградам.'});
  return 'unavailable';
 }
 async function recoverScout(r:Run,code:unknown,disconnected=false){
  const readback=await reconcile(r).catch(()=>'unreadable' as const);
  if(current.current?.key!==r.key)return;
  // Refresh availability once for an exhausted collection. No automatic mutation or read loop.
  if(readback==='available'&&(code==='DRAFT_POOL_UNAVAILABLE'||code==='DRAFT_RIGHT_UNAVAILABLE')){
   await loadChoices(current.current).catch(()=>{});
  }
  const message=scoutMutationNotice(code,readback,disconnected);
  if(message)change(r.key,{error:message});
 }
 async function retryScout(r:Run){
  if(current.current?.key!==r.key||working.current!==null)return;
  working.current=r.key;setBusy(true);change(r.key,{error:undefined});
  try {
   await recoverScout(r,undefined);
  }catch{change(r.key,{error:'Не удалось сверить досье. Выдачу не повторяли.'});}
  finally{if(working.current===r.key){working.current=null;setBusy(false);}}
 }
 async function submit(r:Run,action:()=>Promise<unknown>,fallbackFamily?:TriumphChestFamily){
  if(current.current?.key!==r.key||working.current!==null)return;
  working.current=r.key;setBusy(true);change(r.key,{error:undefined});
  try{
   const reply=obj(await action());if(current.current?.key!==r.key)return;
   const ch=parseChest(reply.chest,r.id);
   if(reply.ok!==true||!ch){
    if(fallbackFamily==='scout_draft') await recoverScout(r,reply.code);
    else change(r.key,{error:safeError(reply,'Не удалось подтвердить выбор. Проверь состояние сундука и попробуй снова.')});
    return;
   }
   upsert(ch);
   if(reply.state==='completed'||ch.status==='completed'){
    const receipt=receiptOf(reply.receipt,r.id);
    change(r.key,{phase:'result',receipt,casePresented:r.lockedFamily==='mystery_case'&&Boolean(r.pendingOffer?.case),error:receipt?undefined:'Получение зафиксировано, но формат результата не подходит для показа.'});
    return;
   }
   if(fallbackFamily==='scout_draft'&&ch.status!=='pending_choice'){
    await recoverScout(r,'DRAFT_STATE_STALE');
    return;
   }
   const confirmedFamily=familyOf(ch.selectedFamily)??fallbackFamily;
   const level=levelOf(ch.levelFinal??ch.level??ch.levelEarned)??r.level;
   change(r.key,{level,lockedFamily:confirmedFamily,pendingOffer:reply.pending?obj(reply.pending):undefined});
   if(!reply.pending)await reconcile(r);
  }catch{
   if(fallbackFamily==='scout_draft')await recoverScout(r,undefined,true);
   else {
    const restored=await reconcile(r).catch(()=>'unreadable' as const);
    if(restored==='unreadable'||restored==='available')change(r.key,{error:'Связь прервалась. Не удалось проверить сохранённый результат. Открой награду через Коллекцию, чтобы сверить её состояние.'});
   }
  }
  finally{if(working.current===r.key){working.current=null;setBusy(false);}}
 }

 return <>
  {chests&&<RewardGallery items={gallery} enabled={triumphEnabled} onOpen={id=>void open(id)} onResume={resume} onReplay={history} onReplayCinema={replayCinema}/>}
  {notice&&<p role="status">{notice}</p>}
  {run&&<RewardJourneyDialog key={run.key} onDismiss={()=>{if(!busy)dismiss();}} label={run.phase==='result'?'Полученная награда':run.directScout?'Скаутский драфт':'Сундук триумфа'} qa={qa}>
   {run.phase==='choice'&&run.lockedFamily?
    <div className={styles.receipt}>
    {run.lockedFamily==='scout_draft'?
      <SavedScoutPending raw={run.pendingOffer} animateEntry={run.kind!=='resume'} level={run.level??0}
        onConfirm={pick=>void submit(run,()=>api.draft({chestId:run.id,...pick}),'scout_draft')} onDone={()=>{if(!busy)dismiss();}} onRetry={()=>void retryScout(run)} pending={busy} error={run.error}/>:
     run.lockedFamily==='mystery_case'&&run.pendingOffer?.pendingPromotionPack?
      <PendingMysteryCase chestId={run.id} division={tierArt(run.level) as Exclude<ChestTier,'santa'>} raw={run.pendingOffer}>
        <div className={styles.nestedActions}><p>Выбери коллекцию для закрытого пака из чемодана.</p>
         {(['club','national'] as const).map(collection=>{
          const available=!Array.isArray(run.pendingOffer?.allowedCollections)||run.pendingOffer.allowedCollections.includes(collection);
          return <button type="button" className={styles.gold} key={collection} disabled={busy||!available}
            onClick={()=>void submit(run,()=>api.resolveCase({chestId:run.id,collection}))}>{collection==='club'?'Клубы':'Сборные'}</button>;
         })}
         {Array.isArray(run.pendingOffer.allowedCollections)&&run.pendingOffer.allowedCollections.length===0&&
          <p role="status">Пока ни в одной коллекции нет достаточно новых карт. Чемодан и выбор сохранены.</p>}
         {run.error&&<p role="alert">{run.error}</p>}
        </div>
      </PendingMysteryCase>:
      <div className={styles.nested}><h3>{REWARD_LABELS[run.lockedFamily]}</h3>
       <p>Выбор сохранён. Продолжение требует сохранённых данных награды, которых здесь пока нет.</p>
       <button className={styles.ghost} type="button" onClick={dismiss}>{run.origin==='map'?'К карте':'Вернуться к наградам'}</button>
       {run.error&&<p role="alert">{run.error}</p>}
      </div>}
    </div>:
    run.phase==='choice'&&run.directScout?
      <div className={styles.receipt}>
       {run.choices===undefined?<p role="status">Готовим варианты драфта…</p>:
        <RewardChoiceEmblems scoutOnly choices={run.choices} tier={run.final} pending={busy} message={run.error}
         onConfirm={(family,collection)=>void submit(run,()=>api.select({chestId:run.id,family,collection:collection??null}),family)}/>}
      </div>:
    run.phase!=='result'?
      <RewardJourneyStage base={run.base} reveal={run.final} readyScene={run.scene} settled={run.phase==='choice'} openedArt={run.kind==='resume'}
        onChoice={()=>change(run.key,{phase:'choice'})} onReplayEnd={dismiss}>
        {run.choices===undefined?<p role="status" className={styles.nested}>Готовим варианты наград…</p>:
         <RewardChoiceEmblems choices={run.choices} tier={run.final} santaBonus={run.santaBonus} pending={busy} message={run.error}
          onConfirm={(family,collection)=>void submit(run,()=>api.select({chestId:run.id,family,collection:collection??null}),family)}/>}
      </RewardJourneyStage>:
    run.receipt?
     <>{run.kind==='history'&&run.santaBonus&&<details className={styles.historyBonus}><summary>Бонус первого подарка</summary><RewardDetailGroups tier="santa" details={run.santaBonus}/></details>}
     {run.receipt.family==='individuality_set'?
     <RewardIndividuality chestId={run.id} receipt={run.receipt} replay={run.kind==='history'} qa={qa}
        readEquipment={api.readEquipment} equipEquipment={api.equipEquipment} onDone={dismiss}/>:
     <div className={styles.receipt}><OtherRewardReceipt receipt={run.receipt} expectedChestId={run.id} replay={run.kind==='history'} caseAlreadyShown={run.casePresented} onDone={dismiss}/></div>}</>:
     <section className={`${styles.receipt} ${styles.receiptMessage}`}><div><h2>{run.error?'Показ награды недоступен':'Открываем историю'}</h2><p role="status">{run.error??'Читаем сохранённый результат…'}</p><button type="button" className={styles.ghost} onClick={dismiss}>{run.origin==='map'?'К карте':'К наградам'}</button></div></section>
   }
  </RewardJourneyDialog>}
 </>;
}
