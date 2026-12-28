'use client';

import {useEffect,useRef,useState,type CSSProperties} from 'react';
import type {WishCollection} from '../../lib/secret-wish/model';
import {COLLECTIONS,SECRET_WISH_ART} from './RewardPreviews';
import styles from './collection-ceremony.module.css';

// A ceremony is a purely visual projection of a confirmed collection. It has
// no ownership, equipment or grant actions. Timings refer to visible playback.
const TIMELINES:Record<WishCollection,readonly [number,number,number,number,number]>={
 divinity:[200,1350,2650,3900,5600],
 singularity:[280,1580,2950,4300,6050],
 rebirth:[180,1220,2360,3600,5300]
};
const CHAPTERS:Record<WishCollection,readonly [string,string,string,string,string]>={
 divinity:['Предчувствие света','Свет обретает форму','Небесная корона','Врата божественного мира','Сияние бессмертия'],
 singularity:['За гранью тьмы','Гравитационная волна','Контур пространства','Открытие новой галактики','Знак бесконечности'],
 rebirth:['Последняя искра','Пламя просыпается','Крылья обретают форму','Новый рассвет','Легенда феникса']
};
const PARTS=[['Аура','aura'],['Рамка','frame'],['Фон','profile'],['Эмблема','emblem']] as const;
export type CollectionCeremonyProps={
 collection:WishCollection;nickname?:string;avatar?:string;reducedMotion?:boolean;onReady?:()=>void;
};
export function collectionCeremonyFrame(collection:WishCollection,elapsed:number):number {
 return TIMELINES[collection].filter(beat=>elapsed>=beat).length;
}
export function CollectionCeremony({collection,nickname='Твой профиль',avatar,reducedMotion=false,onReady}:CollectionCeremonyProps){
 // The key resets the visual clock only if the confirmed collection changes.
 return <Ceremony key={collection} collection={collection} nickname={nickname} avatar={avatar} reducedMotion={reducedMotion} onReady={onReady}/>;
}
function Ceremony({collection,nickname='Твой профиль',avatar,reducedMotion=false,onReady}:CollectionCeremonyProps){
 const meta=COLLECTIONS[collection];
 const [mediaReduced,setMediaReduced]=useState(false);
 useEffect(()=>{const media=window.matchMedia('(prefers-reduced-motion: reduce)');const sync=()=>setMediaReduced(media.matches);sync();media.addEventListener('change',sync);return()=>media.removeEventListener('change',sync)},[]);
 const reduced=reducedMotion||mediaReduced;
 const [phase,setPhase]=useState(reduced?5:0);
 const [avatarFailed,setAvatarFailed]=useState(false);
 useEffect(()=>setAvatarFailed(false),[avatar]);
 const ready=useRef(false),callback=useRef(onReady);
 callback.current=onReady;
 useEffect(()=>{
  if(ready.current)return;
  if(reduced){setPhase(5);ready.current=true;callback.current?.();return;}
  let cancelled=false,timer:number|undefined,last=0,elapsed=0,started=false;
  const beats=TIMELINES[collection];
  const stop=()=>{if(timer!==undefined){window.clearTimeout(timer);timer=undefined;}};
  const tick=()=>{
   stop();if(cancelled||document.hidden||ready.current)return;
   const now=performance.now();if(started)elapsed+=Math.max(0,now-last);last=now;started=true;
   const step=collectionCeremonyFrame(collection,elapsed);
   setPhase(step);
   if(step===5){ready.current=true;callback.current?.();return;}
   timer=window.setTimeout(tick,Math.max(0,beats[step]!-elapsed));
  };
  const sync=()=>{if(document.hidden){if(started)elapsed+=Math.max(0,performance.now()-last);started=false;stop();}else tick();};
  // Images are requested before the first beat; bound the start gate so a
  // failed decode or a slow device cannot trap the reward interface.
  const sources=PARTS.map(([,kind])=>`${SECRET_WISH_ART}/${collection}-${kind}.webp`);
  if(!reduced)sources.push(`${SECRET_WISH_ART}/${collection}-aura-animated.webp`);
  if(avatar)sources.push(avatar);
  let preloadTimer:number|undefined;
  const preload=sources.map(src=>new Promise<void>(resolve=>{const img=new Image();img.onload=()=>resolve();img.onerror=()=>resolve();img.src=src;if(img.complete)resolve();}));
  const begin=()=>{if(cancelled)return;document.addEventListener('visibilitychange',sync);tick();};
  void Promise.race([Promise.all(preload),new Promise<void>(resolve=>{preloadTimer=window.setTimeout(resolve,750)})]).then(()=>{if(preloadTimer!==undefined)window.clearTimeout(preloadTimer);begin();});
  return()=>{cancelled=true;stop();if(preloadTimer!==undefined)window.clearTimeout(preloadTimer);document.removeEventListener('visibilitychange',sync)};
 },[collection,reduced,avatar]);
 const complete=phase===5;
 return <section className={styles.ceremony} data-testid="collection-ceremony" data-collection={collection} data-phase={phase} data-reduced={reduced?'true':'false'} style={{'--ceremony-accent':meta.color,'--ceremony-secondary':meta.secondary} as CSSProperties} aria-label={`Презентация ${meta.name}`}>
  <div className={styles.stage}>
   <div className={styles.background} data-layer="profile" data-show={phase>=3} aria-hidden="true"><img src={`${SECRET_WISH_ART}/${collection}-profile.webp`} alt="" decoding="async"/><span/></div>
   <div className={styles.atmosphere} aria-hidden="true"/>
   <div className={styles.lightPass} data-pulse={phase===3} aria-hidden="true"/>
   <div className={styles.title}><span>EXCLUSIVE COLLECTION · 2027</span><strong>{meta.name}</strong></div>
   <div className={styles.pedestal} aria-hidden="true"/>
   <div className={styles.hero}>
    <div className={styles.halo} data-show={phase>=1} aria-hidden="true"/>
    <div className={styles.avatarAnchor} data-avatar-scene>
     <div className={styles.avatarDisc} data-avatar-disc aria-label={`Аватар ${nickname}`}>
      {avatar&&!avatarFailed?<img src={avatar} alt="" decoding="async" onError={()=>setAvatarFailed(true)}/>:<span aria-hidden="true">{nickname.slice(0,2).toLocaleUpperCase('ru')}</span>}
     </div>
     <div className={styles.aura} data-layer="aura" data-show={phase>=1} aria-hidden="true">
      {phase>=1&&!reduced?<picture><source media="(prefers-reduced-motion: no-preference)" srcSet={`${SECRET_WISH_ART}/${collection}-aura-animated.webp`}/><img src={`${SECRET_WISH_ART}/${collection}-aura.webp`} alt="" decoding="async"/></picture>:<img src={`${SECRET_WISH_ART}/${collection}-aura.webp`} alt="" decoding="async"/>}
     </div>
     <img className={styles.frame} data-layer="frame" data-show={phase>=2} src={`${SECRET_WISH_ART}/${collection}-frame.webp`} alt="" decoding="async" aria-hidden="true"/>
    </div>
    <div className={styles.emblem} data-layer="emblem" data-show={phase>=4} aria-hidden="true"><img src={`${SECRET_WISH_ART}/${collection}-emblem.webp`} alt="" decoding="async"/><span>ЭКСКЛЮЗИВ · 2027</span></div>
   </div>
   <div className={styles.identity}><strong title={nickname}>{nickname}</strong><span>{meta.caption}</span></div>
   <div className={styles.caption} aria-live="polite" aria-atomic="true">{complete?'Коллекция раскрыта':CHAPTERS[collection][Math.min(phase,4)]}</div>
   {Array.from({length:10},(_,i)=><i key={i} className={styles.spark} data-show={phase>=1&&phase<5} style={{'--x':`${8+(i*29)%84}%`,'--y':`${15+(i*43)%60}%`,'--delay':`${i*58}ms`,'--lift':`${28+(i*13)%70}px`} as CSSProperties} aria-hidden="true"/>)}
  </div>
  <ol className={styles.parts} aria-label="Элементы коллекции">{PARTS.map(([label,kind],index)=><li key={kind} data-part={kind} data-unlocked={phase>=index+1} aria-current={phase===index+1?'step':undefined}><span>{phase>=index+1?<img src={`${SECRET_WISH_ART}/${collection}-${kind}.webp`} alt="" decoding="async"/>:<small>{String(index+1).padStart(2,'0')}</small>}</span><b>{label}</b></li>)}</ol>
 </section>;
}
