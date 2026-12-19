'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { FutCard } from '@/components/cards/FutCard';
import type { TriumphChestReceiptView } from '@/lib/game/triumph-chests';
import { readPublicScoutDraft } from '@/lib/game/scout-draft-public-view';
import { readConfirmedScout } from '@/lib/game/scout-draft-receipt-view';
import { useScoutOfficeAudio } from './useScoutOfficeAudio';
import styles from './final-reward-draft.module.css';

const Stadium=dynamic(()=>import('./ScoutingStadiumStage').then(m=>m.ScoutingStadiumStage),{ssr:false});
const role={GK:'Вратарь',DEF:'Защитник',MID:'Полузащитник',FWD:'Нападающий'} as const;
const motionQuery='(prefers-reduced-motion: reduce)';
const readMotion=()=>matchMedia(motionQuery).matches;
const readServerMotion=()=>false;
function watchMotion(sync:()=>void){
 const media=matchMedia(motionQuery);
 media.addEventListener('change',sync);
 return ()=>media.removeEventListener('change',sync);
}
const useReducedMotion=()=>useSyncExternalStore(watchMotion,readMotion,readServerMotion);
const slotStyle=(index:number)=>({'--slot':index} as CSSProperties);
const fileNo=(i:number)=>String(i+1).padStart(2,'0');
export type ScoutPickInput={pickOptionKeys:string[]};

function ScoutMast(){
 return <header className={styles.mast}>
  <span className={styles.crest} aria-hidden="true">FR</span>
  <span>ФУТБОЛЬНЫЙ ОТДЕЛ<br/><b>СЛУЖБА СКАУТИНГА</b></span>
 </header>;
}
export function SavedScoutPending({raw,level,onConfirm,onDone,onRetry,pending,error,animateEntry=true}:{
 raw:unknown;level:number;pending:boolean;error?:string;onConfirm(input:ScoutPickInput):void;onDone():void;onRetry?():void;animateEntry?:boolean;
}){
 const value=readPublicScoutDraft(raw,level);
 const [ids,setIds]=useState<string[]>([]),[intro,setIntro]=useState(animateEntry);
 const reduced=useReducedMotion();
 const showChoices=Boolean(value?.complete);
 const entering=showChoices&&intro&&!reduced;
 const phase=entering?'intro':'choice';
 const cue=useScoutOfficeAudio({active:true});
 const recovery=raw&&typeof raw==='object'&&'recovery' in raw?raw.recovery:undefined;
 const loading=!showChoices&&(pending||(!raw&&!error));
 const pendingMessage=loading?'Сверяем сохранённые досье с каталогом…':error??(
  recovery==='saved_offer_incomplete'||(!value&&recovery!=='catalogue_unavailable')
    ?'Не удалось восстановить исходный набор досье. Твоё право на награду сохранено; новая выдача не запускалась.'
    :value?'Сохранённые досье найдены, но не все подсказки готовы. Подтверждение пока недоступно.'
    :'Не все сохранённые досье совпали с каталогом. Мы не подменяем игроков и не выдаём новую награду при проверке.');
 // Only options in the currently validated server projection may be chosen
 // after readback. A changed offer never inherits inaccessible selections.
 const selected=ids.filter(key=>value?.options.some(option=>option.key===key));
 useEffect(()=>{
  if(reduced){setIntro(false);return;}
  if(!entering)return;
  const timers=[setTimeout(()=>cue('folder'),1310),setTimeout(()=>cue('paper'),3170),setTimeout(()=>setIntro(false),4300)];
  return ()=>timers.forEach(clearTimeout);
 },[entering,reduced,cue]);
 return <section className={`${styles.room} ${styles.liveDraft}`} aria-label="Скаутский драфт"
   data-draft-phase={phase} data-scout-recovery={!showChoices?(loading?'loading':'unavailable'):undefined}>
  <div className={styles.stadium} aria-hidden="true"/>
  <Stadium beat={phase} reduced={reduced} receiptLighting/>
  <div className={styles.shade} aria-hidden="true"/>
  <ScoutMast/>
  {!value?.complete?<div className={`${styles.desk} ${styles.recoveryDesk}`}>
    <p className={styles.caption}>СЛУЖБА СКАУТИНГА</p>
    <h2>{loading?'Открываем досье':'Досье пока недоступны'}</h2>
    <p role="status">{pendingMessage}</p>
    <div className={styles.actions}>
     {onRetry&&!loading&&<button className={styles.confirm} type="button" disabled={pending} onClick={onRetry}>Проверить ещё раз</button>}
     <button className={styles.quiet} type="button" disabled={pending} onClick={onDone}>К наградам</button>
    </div>
   </div>:entering?<div className={styles.entry}>
    <header className={styles.header}><p>ПОСЛЕ ФИНАЛЬНОГО СВИСТКА</p><h2>Последний свет<br/>на стадионе</h2></header>
    <div className={styles.sleeve} aria-hidden="true"><b>FR • 01—{fileNo(value.options.length-1)}</b><span>ЗАКРЫТЫЕ<br/>ДОСЬЕ</span><i>ВНУТРЕННИЙ АРХИВ</i></div>
    <button type="button" className={styles.quiet} onClick={()=>setIntro(false)}>Пропустить вступление</button>
   </div>:<div className={styles.desk}>
    <header className={styles.deskHeading}><p className={styles.caption}>ПОСЛЕДНИЙ СВЕТ НА СТАДИОНЕ · {value.collection==='club'?'КЛУБЫ':'СБОРНЫЕ'}</p><h2>{value.picks===1?'Выбери одно досье':'Выбери два досье'}</h2></header>
    <fieldset className={styles.options} disabled={pending}>
     <legend><span className={styles.pickProgress} aria-live="polite">Выбрано {selected.length} из {value.picks}</span>Имена откроются после подтверждения.</legend>
     <div className={styles.savedRow} data-dossiers={value.options.length}>
      {value.options.map(({key,clues},i)=>{
       const picked=selected.includes(key);
       const limit=value.picks>1&&selected.length>=value.picks&&!picked;
       return <label className={styles.folder} key={key} style={slotStyle(i)} data-scout-slot={i+1}>
        <input type={value.picks===1?'radio':'checkbox'} name="saved-draft" checked={picked} disabled={limit}
         onChange={()=>{
          cue('paper');
          setIds(picked?selected.filter(x=>x!==key):value.picks===1?[key]:[...selected,key]);
         }}/>
        <span className={styles.sealedFace}><span className={styles.index}>ДОСЬЕ {fileNo(i)}</span><span className={styles.seal} aria-hidden="true">FR</span>
        {clues&&<dl className={styles.draftClues}>
         {value.collection==='national'&&clues.country&&<div><dt>Сборная</dt><dd>{clues.country}</dd></div>}
         {value.collection==='club'&&<><div><dt>Клуб</dt><dd>{clues.club}</dd></div><div><dt>Лига</dt><dd>{clues.league}</dd></div></>}
         <div><dt>Амплуа</dt><dd>{role[clues.roleGroup]}</dd></div>
        </dl>}
        </span>
       </label>;
      })}
     </div>
    </fieldset>
    {error&&<p role="alert" className={styles.failure}>{error}</p>}
    <footer className={styles.actions}><button type="button" className={styles.confirm} disabled={selected.length!==value.picks||pending} onClick={()=>onConfirm({pickOptionKeys:selected})}>{pending?'Подтверждаем…':'Подтвердить состав'}</button>
     <button className={styles.quiet} type="button" disabled={pending} onClick={onDone}>К наградам</button></footer>
   </div>}
 </section>;
}
export function SavedScoutReveal({receipt,onDone}: {receipt:TriumphChestReceiptView;onDone():void}){
 const view=useMemo(()=>readConfirmedScout(receipt),[receipt]);
 if(!view)return null;
 return <ScoutExposure key={receipt.chestId} view={view} onDone={onDone}/>;
}

// The receipt is already committed. These cues change presentation only.
const FIRST_FILE_MS=1360;
const FILE_GAP_MS=380;
const SETTLE_MS=510;
function ScoutExposure({view,onDone}:{view:NonNullable<ReturnType<typeof readConfirmedScout>>;onDone():void}){
 const [run,setRun]=useState(0),[shown,setShown]=useState(0),[done,setDone]=useState(false);
 const heading=useRef<HTMLHeadingElement>(null);
 const reduced=useReducedMotion();
 const confirmed=reduced||done;
 const cue=useScoutOfficeAudio({active:!confirmed});
 const disclosed=confirmed?view.cards.length:shown;
 useEffect(()=>{heading.current?.focus({preventScroll:true});},[run,confirmed]);
 useEffect(()=>{
  if(reduced){setDone(true);return;}
  if(confirmed)return;
  // Images arrive from the validated receipt, never from the closed dossier.
  for(const card of view.cards){
   if(card.photoUrl){ const portrait=new Image();portrait.src=card.photoUrl; }
  }
  const cueTimers=[setTimeout(()=>cue('draft'),0),setTimeout(()=>cue('stamp'),440),setTimeout(()=>cue('crowd'),980)];
  return ()=>cueTimers.forEach(clearTimeout);
 },[confirmed,cue,reduced,run,view]);
 useEffect(()=>{
  if(confirmed)return;
  // Schedule the next disclosure only after the previous commit. A burst of
  // overdue timers under a slow renderer must not collapse multiple files.
  const final=shown>=view.cards.length;
  const timer=setTimeout(()=>{
   if(final)setDone(true);
   else{setShown(shown+1);cue('paper');}
  },final?SETTLE_MS:shown===0?FIRST_FILE_MS:FILE_GAP_MS);
  return ()=>clearTimeout(timer);
 },[confirmed,cue,run,shown,view.cards.length]);
 const playAgain=()=>{setShown(0);setDone(false);setRun(value=>value+1);};
 return <section className={`${styles.room} ${styles.liveDraft}`} aria-label="Подтверждённый итог драфта"
   data-draft-phase={confirmed?'confirmed':'exposure'} data-scout-revealed={disclosed}>
  <div className={styles.stadium} aria-hidden="true"/>
  <Stadium beat={confirmed?'confirmed':'exposure'} reduced={reduced} receiptLighting replay={run}/>
  <div className={styles.shade} aria-hidden="true"/>
  <div key={run} className={styles.beam} aria-hidden="true"/>
  <ScoutMast/>
  <div className={styles.lineup} key={run}>
   <header className={styles.deskHeading}>
    <p className={styles.caption}>ПОДТВЕРЖДЁННЫЙ СОСТАВ</p>
    <h2 ref={heading} tabIndex={-1}>{confirmed?'Досье раскрыты':'Раскрываем все досье'}</h2>
    <p className={styles.receiptCaption}>{view.picks.length===1?'Только выбранный игрок добавлен в коллекцию.':'Только выбранные игроки добавлены в коллекцию.'}</p>
   </header>
   <div className={styles.savedRow} data-dossiers={view.cards.length} aria-label="Карточки драфта">
    {view.cards.map((card,i)=>{
      const chosen=view.picks.includes(card.id),revealed=i<disclosed;
      return <div key={card.id} className={styles.player} data-chosen={revealed?chosen:undefined} data-scout-file={revealed?'revealed':'sealed'}>
       {revealed?<><p className={styles.cardStatus}>{chosen?'Выбран в команду':'Не выбран'}</p>
        <FutCard interactive={false} size="sm" palette="lux" className={styles.fut} card={{...card,instanceId:'presentation-'+card.id,obtainedAt:''}}/>
       </>:<div className={styles.unopened} aria-hidden="true"><small>ДОСЬЕ {fileNo(i)}</small><span className={styles.seal}>FR</span></div>}
      </div>;
    })}
   </div>
   <div className={styles.actions}>
    {confirmed?<><button className={styles.confirm} type="button" onClick={onDone}>К наградам</button>
     {!reduced&&<button className={styles.quiet} type="button" onClick={playAgain}>Повторить раскрытие</button>}</>:
     <button type="button" className={styles.quiet} onClick={()=>setDone(true)}>К результату</button>}
   </div>
  </div>
 </section>;
}
