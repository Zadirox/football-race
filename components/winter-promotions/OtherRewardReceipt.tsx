'use client';
import dynamic from 'next/dynamic';
import { useEffect,useRef,useState, type ReactNode } from 'react';
import { isMuted } from '@/lib/audio';
import { scoutDraftShape } from '@/lib/game/scout-draft-public-shape';
import type { DiceTier } from '@/lib/game/dice';
import { winterPromotionPackArt } from '@/lib/game/winter-approved-art';
import type { TriumphChestReceiptView } from '@/lib/game/triumph-chests';
import { DivisionRewardPlayback } from './ConfirmedWinterReward';
import { DivisionCinematicStage } from './DivisionCinematicStage';
import { masterRewardCue, masterRewardGain, rewardModelPath, type RewardDivision } from './reward-assets';
import { SavedScoutReveal } from './SavedScoutPresentation';
import { readConfirmedScout } from '@/lib/game/scout-draft-receipt-view';
import { showRacerRewardScene } from './RacerRewardScene';
import styles from './confirmed-reward.module.css';
import { FinalPrizeSet, RewardFinalPrizes } from './RewardFinalPrizes';
import { caseFinalPrizes, finalDicePrize, finalTacticalPrize, packData, tactics, id, tier, count, record } from './reward-final-prize-view';

const Stage=dynamic(()=>import('./RewardAssetStage').then(m=>m.RewardAssetStage),{ssr:false});
const Tactical=dynamic(()=>import('./TacticalSetCinema').then(m=>m.TacticalSetCinema),{ssr:false});
const divisions=['professional','master','elite','legend'] as const;
function Racer({dice,replay,onDone}:{dice:{tier:DiceTier;count:number}[];replay:boolean;onDone():void}){
 const button=useRef<HTMLButtonElement>(null),stop=useRef<(()=>void)|undefined>(undefined);
 const [active,setActive]=useState(false);
 const play=()=>{
  if(stop.current)return;
  stop.current=showRacerRewardScene(dice,null,{returnFocus:button.current,onDone:()=>{stop.current=undefined;setActive(false)}});
  if(stop.current)setActive(true);
 };
 const start=useRef(play);start.current=play;
 useEffect(()=>{const frame=replay?0:requestAnimationFrame(()=>start.current());return()=>{if(frame)cancelAnimationFrame(frame);stop.current?.();};},[replay]);
 return <FinalPrizeSet variant="finish">
  <h2>Набор гонщика</h2>
  <RewardFinalPrizes prizes={dice.map(x=>finalDicePrize(x.tier,x.count))}/>
  <div className={styles.finalControls}>
   <button ref={button} type="button" aria-disabled={active||undefined} onClick={play}>Повторить сцену</button>
   <button type="button" onClick={onDone}>К наградам</button>
  </div>
 </FinalPrizeSet>;
}
export function PendingMysteryCase({chestId,division,raw,children}:{chestId:string;division:RewardDivision;raw:unknown;children:ReactNode}){
 const offer=record(raw),pending=record(offer.pendingPromotionPack);
 const details=record(offer.case);
 const result=count(pending.level)&&pending.level<=4?caseFinalPrizes(details,true):null;
 if(offer.family!=='mystery_case'||!count(pending.level)||pending.level>4)return <p role="status">Сохранённые данные чемодана пока недоступны.</p>;
 if(!result?.rows.some(row=>row.key==='inside'))return <section className={styles.panel}><h2>Таинственный чемодан</h2><p>Полное содержимое чемодана пока недоступно.</p>{children}</section>;
 return <DivisionRewardPlayback receipt={{source:'server-confirmed',receiptId:chestId,kind:'briefcase',division,rows:result.rows}} autoStart resultActions={children} casePrizes={result.prizes}/>;
}
function ClosedPromotionPack({division,pack,replay,finish}:{division:RewardDivision;pack:NonNullable<ReturnType<typeof packData>>;replay:boolean;finish:ReactNode}){
 const path=rewardModelPath('promotion',division,'shield'),poster=winterPromotionPackArt(division);
 const sound=useRef<HTMLAudioElement>(null);
 useEffect(()=>{
  const player=sound.current;
  if(!player||replay||isMuted()||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  player.volume=masterRewardGain*.72;
  void player.play().catch(()=>{});
  return ()=>player.pause();
 },[replay]);
 return <section className={styles.closedPackResult} data-closed-pack-receipt={replay?'history':'new'}><FinalPrizeSet>
  <audio ref={sound} src={masterRewardCue('promotion')} preload="none"/>
  <h2>Пак повышения</h2>
  <div className={`${styles.stage} ${styles.closedArrival}`}>
   <DivisionCinematicStage kind="promotion" division={division} phase={replay?undefined:'intro'}>
    {path?<Stage path={path} playback={null} poster={poster}/>:<img src={poster} alt="Закрытый пак повышения"/>}
   </DivisionCinematicStage>
  </div>
  <div className={styles.packNote}><strong>{pack.name}</strong><span>Карт в закрытом паке: {pack.cards}</span></div>
  <p>{replay?'Пак был отправлен в Коллекцию.':'Пак ждёт в Коллекции. Откроешь его, когда захочешь.'}</p>{finish}
 </FinalPrizeSet></section>;
}
export function OtherRewardReceipt({receipt,expectedChestId,replay,caseAlreadyShown=false,onDone}: {receipt:TriumphChestReceiptView;expectedChestId:string;replay:boolean;caseAlreadyShown?:boolean;onDone():void}){
 const finish=<div className={styles.controls}><button type="button" onClick={onDone}>К наградам</button></div>;
 const lost=<section className={styles.panel}><h2>Показ награды недоступен</h2><p>Точный результат не удалось прочитать. Никакой повторной выдачи не будет.</p>{finish}</section>;
 if(receipt.chestId!==expectedChestId||receipt.level<1||receipt.level>4)return lost;
 const division=divisions[receipt.level-1];if(!division)return lost;
 const d=record(receipt.details),auth={source:'server-confirmed' as const,receiptId:receipt.chestId};
 switch(receipt.family){
  case 'racer_pack': {
   const dice=Object.entries(record(d.dice)).flatMap(([key,n])=>tier(key)&&count(n)?[{tier:key,count:n}]:[]);
   if(!dice.length)return lost;
   return <Racer dice={dice} replay={replay} onDone={onDone}/>;
  }
  case 'tactical_set': {
   const rows=tactics(d.items);if(!rows?.length)return lost;
   const immediate=tactics(d.deliveredNow),queued=tactics(d.queued);
   const known=immediate&&queued&&rows.every(row=>(immediate.find(x=>x.item===row.item)?.count??0)+(queued.find(x=>x.item===row.item)?.count??0)===row.count);
   return <><Tactical view={{...auth,kind:'tactical',items:rows}} autoStart={!replay}/>
    <FinalPrizeSet>
     <section className={styles.tacticalPrizes} aria-label="Доставка предметов">
      <h2>Доставка предметов</h2>
      <RewardFinalPrizes prizes={rows.map(row=>{
       const a=immediate?.find(x=>x.item===row.item)?.count??0,b=queued?.find(x=>x.item===row.item)?.count??0;
       return finalTacticalPrize(row.item,row.count,known?`Доставлено: ${a} · В очереди: ${b}`:undefined);
      })}/>
      {!known&&<p>Точный статус доставки не передан.</p>}
     </section>{finish}
    </FinalPrizeSet></>;
  }
  case 'mystery_case': {
   const result=caseFinalPrizes(d);if(!result)return lost;
   return <DivisionRewardPlayback receipt={{...auth,kind:'briefcase',division,rows:result.rows}} onDone={onDone}
     autoStart={!replay&&!caseAlreadyShown} casePrizes={result.prizes} caseEmpty={result.empty} initialCaseResult={replay||caseAlreadyShown}/>;
  }
  case 'promotion_pack': {
   const pack=packData(d.pack);
   if(!pack||pack.level!==receipt.level||d.collection!==record(d.pack).collection)return lost;
   return <ClosedPromotionPack division={division} pack={pack} replay={replay} finish={finish}/>;
  }
  case 'scout_draft': {
   if(readConfirmedScout(receipt))return <SavedScoutReveal receipt={receipt} onDone={onDone}/>;
   const picks=d.picks,options=d.options;
   const shape=Array.isArray(options)?scoutDraftShape(receipt.level,options.length):null;
   if(!shape||!Array.isArray(picks)||!picks.every(id)||picks.length!==shape.picks||new Set(picks).size!==picks.length||!Array.isArray(options)||!options.every(id)||new Set(options).size!==options.length||!picks.every(x=>options.includes(x)))return lost;
   return <section className={styles.panel}><h2>Скаутский драфт завершён</h2><p>Карты сохранены в Коллекции. Подтверждено: {picks.length}.</p><p>Полные досье не переданы для показа.</p>{finish}</section>;
  }
  default:return lost;
 }
}
