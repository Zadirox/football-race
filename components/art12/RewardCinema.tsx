'use client';

import {Component,lazy,Suspense,useCallback,useEffect,useRef,useState,Fragment,type ReactNode} from 'react';
import type {WishCategory,WishCollection,WishGift,WishPlayer,WishJackpot,WishMultiplier,WishMiracle} from '../../lib/secret-wish/model';
import {jackpotMusicCue,type SecretWishCue} from './secret-wish-audio';
import {WINTER_ORDINARY_COSMETIC_CATALOG} from '../../lib/game/winter-cosmetic-catalog';
import {CosmeticRewardPreview,preloadCosmeticReward} from './CosmeticRewardPreview';
import {getCosmeticRewardAsset} from './cosmetic-reward-assets';
import {FutCard} from '../cards/FutCard';
import type {OwnedCardView} from '../../lib/types';
import {ChristmasIconCard,CollectionPreview,COLLECTIONS,SECRET_WISH_ART,type ChristmasPlayer} from './RewardPreviews';
import styles from './reward-cinema.module.css';
import {CollectionCeremony} from './CollectionCeremony';
export {ChristmasIconCard,CollectionPreview} from './RewardPreviews';

const GiftModelCanvas=lazy(()=>import('./GiftModelCanvas'));

export type RewardCinemaItem={kind:string;label:string;quantity:number;icon?:string;club?:string;itemId?:string;playerId?:string;rarity?:string;rating?:number;player?:WishPlayer;}
export type RewardCinemaView={
  category:WishCategory;title?:string;items:RewardCinemaItem[];player?:ChristmasPlayer;tier?:WishJackpot;multiplier?:WishMultiplier;collection?:WishCollection;miracle?:WishMiracle;nickname?:string;avatar?:string;fallback?:boolean;
};
type Props={gift:RewardCinemaView|WishGift;players?:WishPlayer[];nickname?:string;avatar?:string;onComplete:()=>void;onCue?:(cue:SecretWishCue)=>void|Promise<boolean>;onCancelCue?:(cue:SecretWishCue)=>void;readCueTime?:(cue:SecretWishCue)=>number|null;reducedMotion?:boolean;replay?:boolean;};
const CATEGORIES:Record<WishCategory,{name:string;subtitle:string;description:string;next:string;reveal:string;accent:string;}> = {
  icons:{name:'Трансфер мечты',subtitle:'CHRISTMAS ICONS 2027',description:'Этой зимней ночью стадион ждёт только одного футболиста.',next:'Включить прожекторы',reveal:'Трансфер совершён',accent:'#ffd78e'},
  jackpot:{name:'Загадочный подарок',subtitle:'CHRISTMAS JACKPOT',description:'Сегодня даже Дед Мороз не спешит раскрывать свои секреты.',next:'Развязать ленту',reveal:'Подарок открыт',accent:'#ffe0a2'},
  gold:{name:'Новогодний капитал',subtitle:'GOLD RUSH',description:'Механизм курантов хранит твой праздничный множитель.',next:'Запустить механизм',reveal:'Сокровищница открыта',accent:'#ffc66f'},
  collection:{name:'Единственный в своём роде',subtitle:'EXCLUSIVE COLLECTION',description:'Награда, которую невозможно будет получить после праздника.',next:'Раскрыть коллекцию',reveal:'Коллекция пробудилась',accent:'#e3c9ff'},
  miracle:{name:'Довериться Деду Морозу',subtitle:'CHRISTMAS MIRACLE',description:'В этом письме спрятано чудо, созданное специально для тебя.',next:'Прочитать ответ',reveal:'Письмо из Великого Устюга',accent:'#f2cfa0'},
};
const JACKPOT_NAMES:Record<WishJackpot,string>={premium:'Премиум',elite:'Элитный',jackpot:'Джекпот'};
const MIRACLE_NAMES:Record<WishMiracle,string>={collector:'Коллекционер',manager:'Менеджер',aesthete:'Эстет'};
const ICONS:Record<string,string>={
 player:'/art/secret-wish/jackpot-player.webp',points:'/art/secret-wish/jackpot-points.webp',scout:'/art/reward/emblems/scout-dossier.webp',pack:'/packs/club-pack.png',dice:'/art/reward/details/dice-gold.webp',tactical:'/art/reward/tactical-niche/shield.webp',cosmetic:'/art/reward/individuality-exhibits/aura.webp'
};
function asView(gift:Props['gift'],players:WishPlayer[]|undefined,nickname:string|undefined,avatar:string|undefined):RewardCinemaView{
 if('items' in gift)return {...gift,nickname:gift.nickname??nickname,avatar:gift.avatar??avatar};
 const player=players?.find(p=>p.id===gift.playerId);
 return {category:gift.category,items:gift.rewards.map(r=>{const footballer=r.playerId?players?.find(p=>p.id===r.playerId):undefined;const cosmetic=r.kind==='cosmetic'&&r.itemId?WINTER_ORDINARY_COSMETIC_CATALOG.find(c=>c.id===r.itemId):undefined;return {kind:r.kind,label:r.label,quantity:r.amount,icon:footballer?.portrait,club:r.kind==='player'?footballer?.club:undefined,itemId:r.itemId,playerId:r.playerId,rarity:footballer?.rarity??cosmetic?.rarity,rating:footballer?.rating,player:r.kind==='player'?footballer:undefined}}),player:player&&{...player,alreadyOwned:gift.alreadyOwned,confirmedIcon:gift.confirmedIcon},tier:gift.level,multiplier:gift.multiplier,collection:gift.collection,miracle:gift.miracle,nickname,avatar,fallback:gift.fallback};
}
/** A visual-only stable ranking. Receipt, IDs, quantities and the final approved
 * gallery order are unchanged; absent metadata is not invented. */
const JACKPOT_ORDER:Record<string,number>={cosmetic:0,dice:1,tactical:2,points:3,pack:4,scout:5,player:6};
const RARITY_ORDER:Record<string,number>={common:0,rare:1,epic:2,legend:3,legendary:3,mythic:4};
export function jackpotPresentationOrder(items:readonly RewardCinemaItem[]):RewardCinemaItem[]{
 return items.map((item,index)=>({item,index})).sort((a,b)=>{
  const left=a.item,right=b.item;
  const category=(JACKPOT_ORDER[left.kind]??-1)-(JACKPOT_ORDER[right.kind]??-1);
  if(category)return category;
  if(left.kind==='cosmetic'||left.kind==='player'){
   const rarity=(RARITY_ORDER[left.rarity??'']??-1)-(RARITY_ORDER[right.rarity??'']??-1);
   if(rarity)return rarity;
   if(left.kind==='player'){const rating=(left.rating??-1)-(right.rating??-1);if(rating)return rating;}
  }
  return a.index-b.index;
 }).map(row=>row.item);
}
function useReducedMotion(explicit:boolean|undefined){
 const [pref,setPref]=useState(false);
 useEffect(()=>{const q=window.matchMedia('(prefers-reduced-motion: reduce)');const sync=()=>setPref(q.matches);sync();q.addEventListener?.('change',sync);return()=>q.removeEventListener?.('change',sync);},[]);
 return explicit||pref;
}
function RewardGlyph({kind}:{kind:string}){
 const common={fill:'none',stroke:'currentColor',strokeWidth:'2.2',strokeLinecap:'round' as const,strokeLinejoin:'round' as const};
 if(kind==='points')return <svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="33" rx="22" ry="25" fill="#ad753322" stroke="#f6d794" strokeWidth="2"/><ellipse cx="32" cy="30" rx="18" ry="22" fill="#f3be6618" stroke="#d6aa57"/><path d="M37 18h-14l-2 12h9c6 0 8 4 5 9-2 4-8 7-14 3M32 13v36" {...common}/></svg>;
 if(kind==='player'||kind==='icon')return <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M14 6H50L56 12V52L50 58H14L8 52V12Z" {...common} fill="#a8d7e111"/><circle cx="32" cy="24" r="8" {...common}/><path d="M18 45Q20 34 32 34T46 45" {...common}/></svg>;
 if(kind==='collection'||kind==='cosmetic')return <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4l9 17 19 11-19 10-9 18-10-18L4 32l18-11Z" {...common} fill="#c6a9ff18"/><circle cx="32" cy="32" r="11" {...common}/></svg>;
 return <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M13 21H51V56H13ZM8 12H56V22H8ZM32 9V56M13 21L51 56M51 21L13 56" {...common}/></svg>;
}
/** Existing catalog template projected into the regular FutCard presentation.
 * No generated player, new stored instance, changed stats or Christmas edition. */
function ordinaryCardView(p:WishPlayer|undefined):OwnedCardView|null{
 if(!p?.id||!Number.isFinite(p.rating)||!['common','rare','epic','legend'].includes(p.rarity)||!p.roleGroup||!['GK','DEF','MID','FWD'].includes(p.roleGroup))return null;
 return {id:p.id,instanceId:'art12-visual:'+p.id,obtainedAt:'2027-01-01T00:00:00+03:00',playerName:p.name,nationalTeam:p.club,clubName:p.club,setId:'art12-visual',setKind:'club',roleGroup:p.roleGroup as OwnedCardView['roleGroup'],position:p.position,rating:p.rating,photoUrl:p.portrait??null,rarity:p.rarity as OwnedCardView['rarity']};
}
function ItemIcon({item,mode='thumbnail'}:{item:RewardCinemaItem;mode?:'hero'|'thumbnail'}){
 const src=item.icon||ICONS[item.kind];const [failed,setFailed]=useState(false);
 if((item.kind==='cosmetic'||item.kind==='tactical')&&item.itemId&&getCosmeticRewardAsset(item.itemId))return <span className={styles.itemArt}><CosmeticRewardPreview itemId={item.itemId} mode={mode}/></span>;
 const p=item.player;
 const card=mode==='hero'&&item.kind==='player'?ordinaryCardView(p):null;
 if(card&&p){
  return <span className={styles.itemArt}><span className={styles.heroFutCard} data-testid="jackpot-player-card" data-player-id={p.id} data-position={p.position} data-rating={p.rating} data-rarity={p.rarity}><FutCard card={card} variant="premium" palette="lux" size="sm" interactive={false}/></span></span>;
 }
 return <span className={styles.itemArt}>{src&&!failed?<img src={src} alt="" decoding="async" loading="eager" onError={()=>setFailed(true)}/>:<RewardGlyph kind={item.kind}/>}</span>;
}
export function RewardGallery({items,animated=true,transferBonus=false}:{items:RewardCinemaItem[];animated?:boolean;transferBonus?:boolean}){
 if(!items.length)return <p className={styles.noReward}>Состав награды пока не предоставлен. Данные не заменяются декоративными значениями.</p>;
 const bonus=transferBonus?items.filter(item=>item.kind==='player'):[];
 const total=bonus.reduce((sum,item)=>sum+item.quantity,0);
 const hasBonus=bonus.length>0;
 const firstBonus=hasBonus?items.findIndex(item=>item.kind==='player'):-1;
 const firstClub=bonus[0]?.club;
  const confirmedClub=firstClub&&bonus.every(item=>item.club===firstClub)?firstClub:undefined;
 return <div className={styles.rewardGallery} data-testid="reward-gallery" data-animated={animated?'true':'false'} data-transfer-bonus={hasBonus?'true':undefined}>{items.map((item,i)=><Fragment key={`${item.kind}-${i}`}>
  {i===firstBonus&&<div className={styles.transferBonusHeading} data-testid="transfer-bonus-heading"><small>БОНУС К ТРАНСФЕРУ</small><strong>Дополнительные футболисты · {total.toLocaleString('ru-RU')}</strong>{confirmedClub&&<span>{confirmedClub}</span>}</div>}
  <div className={styles.rewardTile} data-kind={item.kind} data-item-id={item.itemId} data-player-id={item.playerId} data-bonus-player={hasBonus&&item.kind==='player'?'true':undefined} data-transfer-main={hasBonus&&item.kind!=='player'?'true':undefined} style={{'--reward-index':i} as React.CSSProperties}><ItemIcon key={item.icon||item.kind} item={item}/><div><strong>{item.quantity.toLocaleString('ru-RU')}</strong><span>{item.label}</span>{hasBonus&&item.kind==='player'&&item.club&&<small className={styles.bonusClub}>{item.club}</small>}</div></div>
 </Fragment>)}</div>;
}


function SnowMotes({intense=false}:{intense?:boolean}){
 return <span className={styles.motes} aria-hidden="true">{Array.from({length:intense?22:14},(_,i)=><i key={i} style={{'--left':`${(i*37+7)%100}%`,'--top':`${(i*19+3)%88}%`,'--delay':`${-(i%8)*.72}s`,'--size':`${i%5===0?4:2}px`} as React.CSSProperties}/>)}</span>;
}
function CountUp({final,active,reduced}:{final:number;active:boolean;reduced:boolean}){
 const [count,setCount]=useState(final);
 useEffect(()=>{
   if(!active||reduced){setCount(final);return;}
   let raf=0;const start=performance.now();const initial=Math.min(1000,final);setCount(initial);
   const draw=(now:number)=>{const t=Math.min(1,(now-start)/1050);setCount(Math.round(initial+(final-initial)*(1-Math.pow(1-t,3))));if(t<1)raf=requestAnimationFrame(draw);};
   raf=requestAnimationFrame(draw);return()=>cancelAnimationFrame(raf);
 },[active,final,reduced]);
 return <span aria-label={`${final.toLocaleString('ru-RU')} очков`}><span aria-hidden="true">{count.toLocaleString('ru-RU')}</span></span>;
}

function GoldMechanism({multiplier,revealed,reduced,final}:{multiplier?:WishMultiplier;revealed:boolean;reduced:boolean;final:number|undefined}){
 return <div className={styles.goldStage} data-revealed={revealed?'true':'false'} data-major={revealed&&multiplier===3?'true':'false'}>
   <div className={styles.clock} aria-hidden="true"><div className={styles.clockBezel}/><div className={styles.clockOrbits}/><div className={styles.clockTicks}/><svg viewBox="0 0 240 240" className={styles.clockMark}><circle cx="120" cy="120" r="102" fill="none" stroke="#fae1ab" strokeWidth="1.1"/><circle cx="120" cy="120" r="78" fill="none" stroke="#e8b97c" strokeWidth=".7" strokeDasharray="1 9"/><g stroke="#ffe0a2" strokeWidth="1.2"><path d="M120 15v20M225 120h-20M120 225v-20M15 120h20"/><path d="M120 49l13 57 58 14-58 13-13 58-13-58-58-13 58-14z" fill="#d5aa5a20"/></g><path d="M35 88Q120 9 205 88M35 152Q120 231 205 152" fill="none" stroke="#bd915b" strokeWidth=".8"/></svg></div>
   <div className={styles.goldResult}>{revealed?<><small>ПРАЗДНИЧНЫЙ МНОЖИТЕЛЬ</small><strong data-testid="gold-multiplier">×{multiplier??'—'}</strong></>:<><small>ГАРАНТИРОВАНО</small><strong>1000</strong><span>очков</span></>}</div>
   {revealed&&<div className={styles.goldEquation}><span>1 000</span><i>×</i><span>{multiplier??'—'}</span><i>=</i><strong data-testid="gold-total">{final===undefined?'—':<CountUp final={final} active={revealed} reduced={reduced}/>}</strong></div>}
 </div>;
}

class GiftModelBoundary extends Component<{children:ReactNode;onFailure:()=>void},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(){this.props.onFailure()}
 render(){return this.state.failed?null:this.props.children}
}

function GiftUnwrap({stage,reduced,onAdvance}:{stage:number;reduced:boolean;onAdvance:()=>void}){
 const [webglFailed,setWebglFailed]=useState(false);
 const [ready,setReady]=useState(false);
 const [low,setLow]=useState(false);
 const pointer=useRef<{id:number;x:number;y:number}|null>(null);
 const dragged=useRef(false);
 const onReady=useCallback(()=>setReady(true),[]);
 const onFailure=useCallback(()=>{setWebglFailed(true);setReady(false)},[]);
 useEffect(()=>{if(reduced||(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData)setLow(true)},[reduced]);
 const model=!low&&!webglFailed&&!reduced;
 return <div className={styles.giftStage} data-gift-origin="" data-model={ready&&model?'3d':'art'} data-step={stage}>
   <div className={styles.giftFloor} aria-hidden="true"/><div className={styles.giftHeroFallback} aria-hidden="true"/>
   {(!ready||!model)&&<img key={stage} className={styles.giftFallbackModel} src={`${SECRET_WISH_ART}/gift-state-${Math.min(2,stage)}.webp`} alt="" aria-hidden="true" decoding="async" onError={e=>e.currentTarget.style.visibility='hidden'}/>}
   {model&&<GiftModelBoundary onFailure={onFailure}><Suspense fallback={null}><GiftModelCanvas phase={stage} className={styles.giftModel} onReady={onReady} onFailure={onFailure}/></Suspense></GiftModelBoundary>}
   <div className={styles.giftHalo} aria-hidden="true"/>
   {stage===0&&<button type="button" className={styles.ribbonGesture} aria-label="Потянуть за подарочную ленту" onPointerDown={e=>{pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY};dragged.current=false;e.currentTarget.setPointerCapture?.(e.pointerId)}} onPointerUp={e=>{const p=pointer.current;pointer.current=null;if(p?.id===e.pointerId&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>18){dragged.current=true;onAdvance()}}} onPointerCancel={()=>pointer.current=null} onClick={()=>{if(!dragged.current)onAdvance();dragged.current=false}}><span aria-hidden="true">✦</span><small>Потяни или нажми</small></button>}
   {stage===1&&<div className={styles.giftReady}>Лента снята · упаковка ждёт</div>}
   {model&&<button type="button" className={styles.lowButton} onClick={()=>setLow(true)}>Без 3D</button>}
 </div>;
}


/** Beat-triggered compositor motion on persistent nodes; no remount/reflow race. */
function TransferFoil({accent}:{accent:number}){
 const glint=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  const el=glint.current;if(!el||accent<0)return;
  if(typeof el.animate!=='function'){el.style.opacity='.13';return()=>{el.style.opacity='0'}}
  const motion=el.animate([
   {transform:'translateX(-84%)',opacity:0,offset:0},
   {transform:'translateX(-27%)',opacity:.68,offset:.24},
   {transform:'translateX(26%)',opacity:.4,offset:.61},
   {transform:'translateX(84%)',opacity:0,offset:1}
  ],{duration:accent===0?1020:620,easing:'linear',fill:'both'});
  return()=>motion.cancel();
 },[accent]);
 return <div className={styles.transferEditFoil} data-testid="transfer-foil" data-accent={accent} aria-hidden="true"><span ref={glint}/></div>;
}
function TransferStadiumSweep({accent}:{accent:number}){
 const scan=useRef<HTMLSpanElement>(null),pulse=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  if(accent<0||!scan.current||!pulse.current||typeof scan.current.animate!=='function')return;
  const light=scan.current.animate([{opacity:0,transform:'rotate(-8deg) scaleX(.85)'},{opacity:.66,offset:.28},{opacity:0,transform:'rotate(8deg) scaleX(1.15)'}],{duration:750,fill:'both',easing:'ease-out'});
  const bloom=pulse.current.animate([{opacity:0,transform:'scale(.8)'},{opacity:.77,offset:.18},{opacity:0,transform:'scale(1.08)'}],{duration:accent===0?1150:800,fill:'both',easing:'ease-out'});
  return()=>{light.cancel();bloom.cancel()}
 },[accent]);
 return <div className={styles.editStadiumSweep} data-accent={accent} aria-hidden="true"><span ref={scan}/><span ref={pulse}/></div>;
}

/** Authorized bonus rows are revealed in receipt order. They are never selected
 * in this component, and an older receipt with no bonuses remains main-only. */
function TransferBonusCard({item,parked=false,index}:{item:RewardCinemaItem;parked?:boolean;index:number}){
 const card=ordinaryCardView(item.player);
 return <div className={parked?styles.transferBonusParked:styles.transferBonusActive} data-testid={parked?'transfer-bonus-card':'transfer-bonus-active'} data-player-id={item.playerId} data-slot={index+1}>
  <div className={styles.transferBonusCardFace}>
   {card?<FutCard card={card} variant="premium" palette="lux" size={parked?'sm':'md'} interactive={false}/>:<ItemIcon item={item}/>}
  </div>
  {parked?<span title={item.label}>{item.label}</span>:<div className={styles.transferBonusTag}><small>БОНУС К ТРАНСФЕРУ · {index+1}</small><strong>{item.label}</strong>{item.player&&<span>{item.player.club} · {item.player.position} · {item.player.rating}</span>}</div>}
 </div>;
}
type TransferPhase='waiting'|'light'|'bonus-1'|'park-1'|'bonus-2'|'park-2'|'blackout'|'main';
type TransferFrame={beat:number;editAccent:number;bonusVisible:number;bonusParked:number;activeBonus:number;identity:boolean;phase:TransferPhase};
const TRANSFER_EMPTY:TransferFrame={beat:0,editAccent:-1,bonusVisible:0,bonusParked:0,activeBonus:-1,identity:false,phase:'waiting'};
const TRANSFER_REVEAL_AT=[2775,5441];
const TRANSFER_PARK_AT=[4900,8100];
const TRANSFER_MAIN_AT=10000;
// The two bonus cards are already parked; 0.96 seconds of deliberate suspense.
const TRANSFER_BLACKOUT_AT=9040;
const TRANSFER_ACCENTS=[10640,11080,11740,12440,13200,13660,14700,16800,17720,19500,20420,21780,23100,24540];
function transferFrameAt(elapsed:number,count:number,reduced:boolean):TransferFrame{
 const revealAt=reduced?[120,360]:TRANSFER_REVEAL_AT;
 const parkAt=reduced?[270,570]:TRANSFER_PARK_AT;
 const mainAt=reduced?(count?700:0):TRANSFER_MAIN_AT;
 const visible=revealAt.filter((at,i)=>i<count&&elapsed>=at).length;
 const parked=parkAt.filter((at,i)=>i<count&&elapsed>=at).length;
 const active=visible>parked?visible-1:-1;
 const identity=elapsed>=mainAt;
 const beat=identity?4:elapsed>=6824?3:elapsed>=2775?2:1;
 const editAccent=identity&&!reduced?TRANSFER_ACCENTS.filter(at=>elapsed>=at).length:-1;
 const phase:TransferPhase=identity?'main':!reduced&&elapsed>=TRANSFER_BLACKOUT_AT?'blackout':active===0?'bonus-1':active===1?'bonus-2':parked===2?'park-2':parked===1?'park-1':'light';
 return {beat,editAccent,bonusVisible:visible,bonusParked:parked,activeBonus:active,identity,phase};
}
/** The chosen footballer is not mounted before the actual drop timestamp.
 * Even screen readers, image requests and DOM inspection cannot expose him early. */
function StadiumReveal({gift,started,reduced,recipient,onReveal,onReady,readMusicClock,onClockStalled}:{gift:RewardCinemaView;started:boolean;reduced:boolean;recipient:string;onReveal:()=>void;onReady:()=>void;readMusicClock:()=>number|null;onClockStalled:()=>void}){
 const bonuses=gift.items.filter(item=>item.kind==='player'&&!!item.playerId&&item.playerId!==gift.player?.id).slice(0,2);
 const count=bonuses.length;
 const [frame,setFrame]=useState<TransferFrame>(TRANSFER_EMPTY);
 useEffect(()=>{
  if(!started){setFrame(TRANSFER_EMPTY);return}
  let elapsed=0,lastWall=performance.now(),lastMedia=-1,lastMediaAdvance=lastWall,reportedReveal=false,reportedReady=false,lastKey='',stalled=false;
  const tick=()=>{
   const wall=performance.now(),dt=Math.max(0,wall-lastWall);lastWall=wall;
   if(document.hidden){lastMediaAdvance=wall;return}
   let media=reduced||stalled?null:readMusicClock();
   if(media!==null&&Number.isFinite(media)&&media>=0){
    if(media>lastMedia+.005){lastMedia=media;lastMediaAdvance=wall}
    // Cancel a genuinely stalled audible clip rather than reveal ahead of
    // music that might later resume; the visual clock then continues safely.
    if(wall-lastMediaAdvance>1500){stalled=true;onClockStalled();media=null}
   }else media=null;
   elapsed=Math.max(elapsed,media===null?elapsed+dt:media*1000);
   const next=transferFrameAt(elapsed,count,reduced);
   const key=`${next.phase}:${next.beat}:${next.editAccent}:${next.bonusVisible}:${next.bonusParked}:${next.identity}`;
   if(key!==lastKey){lastKey=key;setFrame(next)}
   if(next.identity&&!reportedReveal){reportedReveal=true;onReveal()}
   const readyAt=reduced?(count?700:0):11350;
   if(elapsed>=readyAt&&!reportedReady){reportedReady=true;onReady()}
   // No perpetual interval after the finite post-drop accent sequence.
   if((reduced&&reportedReady)||elapsed>26500)window.clearInterval(timer);
  };
  const visibility=()=>{
   lastWall=performance.now();lastMediaAdvance=lastWall;
   if(document.hidden&&!reduced&&!stalled){
    // Audio ownership suspends on a hidden tab. Keep the visual receipt at
    // its last visible phase and resume its clock without jumping bonuses.
    stalled=true;onClockStalled()
   }
  };
  document.addEventListener('visibilitychange',visibility);
  const timer=window.setInterval(tick,reduced?20:25);tick();
  return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',visibility)}
 },[started,reduced,count,onReveal,onReady,readMusicClock,onClockStalled]);
 const identity=started&&frame.identity;
 const active=started&&frame.activeBonus>=0?bonuses[frame.activeBonus]:undefined;
 const parked=started?bonuses.slice(0,frame.bonusParked):[];
 return <div className={styles.transferStage} data-revealed={identity?'true':'false'} data-light-beat={started?frame.beat:0} data-testid="stadium-reveal" data-edit-accent={frame.editAccent} data-transfer-phase={started?frame.phase:'waiting'} data-blackout={started&&frame.phase==='blackout'?'true':'false'} data-bonus-total={count} data-bonus-visible={started?frame.bonusVisible:0} data-bonus-parked={parked.length}>
  <div className={styles.stadiumBanks} aria-hidden="true"><div className={styles.stadiumBankLeft}/><div className={styles.stadiumBankRight}/><div className={styles.stadiumBeamLeft}/><div className={styles.stadiumBeamRight}/><div className={styles.stadiumBeamCenter}/></div>
  <div className={styles.stadiumFloor} aria-hidden="true"/>
  <div className={styles.stadiumFlash} aria-hidden="true"/>
  {!reduced&&<div className={styles.midnightDropHalo} aria-hidden="true"/>}
  <div className={styles.transferBlackout} aria-hidden="true"/>
  {identity&&!reduced&&<TransferStadiumSweep accent={frame.editAccent}/>}
  {active&&!reduced&&<TransferStadiumSweep key={frame.activeBonus} accent={frame.activeBonus}/>}
  <div className={styles.transferFocus} data-transfer-focus={active?'bonus':identity?'main':'suspense'}>
   {identity&&gift.player?<div className={styles.transferHero} key="true-card" data-testid="transfer-card-motion" data-edit-accent={frame.editAccent} data-motion={reduced?'reduced':'full'}>
    <div className={styles.transferEditRim} aria-hidden="true"/>
    <ChristmasIconCard player={gift.player} nickname={recipient} size="lg"/>
    {!reduced&&<TransferFoil accent={frame.editAccent}/>}
   </div>:active?<TransferBonusCard key={active.playerId??frame.activeBonus} item={active} index={frame.activeBonus}/>:
    <div className={styles.transferMystery} aria-hidden="true"><span className={styles.mysteryEdge}/><span className={styles.mysteryShape}>✦</span><small>CHRISTMAS<br/>ICONS 2027</small></div>}
  </div>
  {count>0&&<div className={styles.transferBonusShelf} data-testid="transfer-bonus-shelf" data-parked={parked.length}>
   {parked.map((item,index)=><TransferBonusCard key={`${item.playerId}:${index}`} item={item} index={index} parked/>)}
  </div>}
  <div className={styles.stadiumCaption} aria-live="polite">
   {identity?gift.player?.alreadyOwned?'Существующая карточка · новое оформление':'Трансфер совершён':active?`Бонус к трансферу · ${frame.activeBonus+1} / ${count}`:!started?'Стадион замер в ожидании':frame.phase==='blackout'?'Момент истины':parked.length>0?'Главная карточка ещё впереди':frame.beat<2?'Включение прожекторов':frame.beat<3?'Выход из тоннеля':'Момент истины'}
  </div>
 </div>;
}

/** Every already-authorized reward row has one continuous path:
 * open gift -> suspended full-size exhibit -> ordered accumulator.
 * No pending slot has item metadata. The final gallery is reached automatically. */
type FlightPhase='waiting'|'incoming'|'hero'|'landing';
const FLIGHT_MS=3000;
const HERO_AT=750;
const DEPART_AT=2450;
/** Measured accents in the supplied Lindsey Stirling recording. First onset is
 * measured attack onsets. The visual waits for a nearby future
 * accent at most 650ms, never skipping or compressing any hero hold. */
const JACKPOT_FINAL_ACCENTS=[98.78,99.68,100.92,101.82,103.00,105.10,105.92,107.34,108.26,109.50,110.40,111.56,113.78];
function jackpotFinalWait(elapsedMs:number,count:number){
 const offset=count<=7?79.18:count<=10?70.18:61.18;
 const sourceTime=offset+elapsedMs/1000;
 const next=JACKPOT_FINAL_ACCENTS.find(t=>t>=sourceTime);
 return next!==undefined&&next-sourceTime<=.65?Math.max(0,Math.round((next-sourceTime)*1000)):0;
}
function JackpotSequence({items,reduced,onReady,onHeroBeat,readMusicClock}:{items:RewardCinemaItem[];reduced:boolean;onReady:()=>void;onHeroBeat:()=>void;readMusicClock:()=>number|null}){
 const [landed,setLanded]=useState(0);
 const [active,setActive]=useState(-1);
 const [phase,setPhase]=useState<FlightPhase>('waiting');
 const [beatWait,setBeatWait]=useState(0);
 const [beatClock,setBeatClock]=useState<'media'|'visual'>('visual');
 const wrap=useRef<HTMLDivElement>(null);
 const flying=useRef<HTMLDivElement>(null);
 const hero=useRef<HTMLDivElement>(null);
 const slots=useRef<(HTMLDivElement|null)[]>([]);
 const length=items.length;
 const shown=active>=0&&active<length?items[active]:undefined;
 const shownRef=useRef(-1);
 const sequenceStart=useRef(0);
 useEffect(()=>{
  if(reduced||length===0){onReady();return}
  setLanded(0);setActive(-1);setPhase('waiting');shownRef.current=-1;sequenceStart.current=performance.now();
  const timer=window.setTimeout(()=>{setPhase('incoming');setActive(0)},850);
  return()=>window.clearTimeout(timer);
 },[length,reduced,onReady]);
 useEffect(()=>{
  if(active<0||active>=length||reduced)return;
  const el=flying.current,stage=wrap.current,exhibit=hero.current,slot=slots.current[active];
  if(!el||!stage||!exhibit||!slot)return;
  const source=stage.closest('[data-jackpot-journey]')?.querySelector('[data-gift-origin]');
  const frame=stage.getBoundingClientRect();
  const start=source?.getBoundingClientRect()??frame;
  const center=exhibit.getBoundingClientRect();
  const end=slot.getBoundingClientRect();
  const sx=start.left+start.width*.54-frame.left;
  const sy=start.top+start.height*.51-frame.top;
  const hx=center.left+center.width*.5-frame.left;
  const hy=center.top+center.height*.5-frame.top;
  const tx=end.left+end.width*.5-frame.left;
  const ty=end.top+end.height*.5-frame.top;
  const arcX=sx+(hx-sx)*.48;
  const arcY=Math.min(sy,hy)-Math.min(96,Math.max(28,start.height*.2));
  const actorWidth=el.getBoundingClientRect().width;
  const arriveScale=Math.min(.35,Math.max(.09,end.width/Math.max(actorWidth,1)*.68));
  const transform=(x:number,y:number,scale:number,angle=0)=>`translate(${x}px,${y}px) translate(-50%,-50%) scale(${scale}) rotate(${angle}deg)`;
  const hasWAAPI=typeof el.animate==='function';
  let stopped=false,settled=false;
  let animation:Animation|null=null;
  let phaseTimer:number|null=null;
  const clearPhase=()=>{
   if(phaseTimer!==null){window.clearTimeout(phaseTimer);phaseTimer=null}
   if(animation){animation.onfinish=null;animation.cancel();animation=null}
  };
  const pose=(x:number,y:number,scale:number,opacity:number,angle=0)=>{
   el.style.opacity=String(opacity);el.style.transform=transform(x,y,scale,angle);
  };
  const settle=()=>{
   if(stopped||settled)return;settled=true;clearPhase();
   setLanded(active+1);
   if(active+1>=length){setActive(-1);setPhase('waiting');onReady()}
   else{setPhase('incoming');setActive(active+1)}
  };
  // Each leg finishes before the next starts. A slow GPU cannot cause a caption
  // or sound to race ahead of the actual object, or shorten the full-size hold.
  const motion=(frames:Keyframe[],duration:number,endPose:()=>void,then:()=>void)=>{
   clearPhase();
   let done=false;
   const finish=()=>{
    if(stopped||settled||done)return;done=true;
    endPose();clearPhase();then()
   };
   if(hasWAAPI){
    animation=el.animate(frames,{duration,fill:'both'});
    animation.onfinish=finish;
    phaseTimer=window.setTimeout(finish,duration+420)
   }else{
    // Old browsers without WAAPI still see every full-size exhibit in order.
    endPose();phaseTimer=window.setTimeout(finish,duration)
   }
  };
  const departure=()=>{
   if(stopped||settled)return;
   setPhase('landing');
   motion([
    {transform:transform(hx,hy,1),opacity:1,offset:0,easing:'cubic-bezier(.38,.1,.78,.92)'},
    {transform:transform(tx,ty,arriveScale),opacity:1,offset:.87},
    {transform:transform(tx,ty,arriveScale*.86),opacity:0,offset:1}
   ],FLIGHT_MS-DEPART_AT,()=>pose(tx,ty,arriveScale,0),settle)
  };
  const showHero=()=>{
   if(stopped||settled)return;
   const enter=()=>{
    if(stopped||settled)return;
    pose(hx,hy,1,1);setPhase('hero');
    if(shownRef.current!==active){shownRef.current=active;onHeroBeat()}
    phaseTimer=window.setTimeout(departure,DEPART_AT-HERO_AT)
   };
   const media=readMusicClock();
   const wait=active===length-1?jackpotFinalWait(media===null?performance.now()-sequenceStart.current:media*1000,length):0;
   if(active===length-1){setBeatWait(wait);setBeatClock(media===null?'visual':'media')}
   if(wait>20){
    // Suspended just before the hero punch; no new label/sound until the beat.
    pose(hx,hy,.88,.86);
    phaseTimer=window.setTimeout(enter,wait)
   }else enter()
  };
  const desiredArrival=850+HERO_AT+FLIGHT_MS*active;
  const media=readMusicClock();
  const elapsed=media===null?performance.now()-sequenceStart.current:media*1000;
  const incomingMs=Math.max(500,Math.min(1000,Math.round(desiredArrival-elapsed)));
  pose(sx,sy,.08,0,-12);
  motion([
   {transform:transform(sx,sy,.08,-12),opacity:0,offset:0,easing:'cubic-bezier(.15,.55,.3,1)'},
   {transform:transform(arcX,arcY,.65,-7),opacity:1,offset:.5,easing:'cubic-bezier(.12,.75,.22,1)'},
   {transform:transform(hx,hy,1),opacity:1,offset:1}
  ],incomingMs,()=>pose(hx,hy,1,1),showHero);
  return()=>{stopped=true;clearPhase()};
 },[active,length,reduced,onReady,onHeroBeat,readMusicClock]);
 const titleVisible=phase==='hero'&&!!shown;
 return <div ref={wrap} className={styles.jackpotPayload} data-testid="jackpot-payload" data-landed={landed} data-total={length} data-index={active} data-flight-phase={phase} data-presentation="hero" data-final-beat-wait-ms={beatWait} data-final-beat-clock={beatClock}>
   <div className={styles.exhibit} data-testid="jackpot-hero" data-index={active} data-flight-phase={phase} data-kind={titleVisible?shown!.kind:undefined} data-item-id={titleVisible?shown!.itemId:undefined} data-player-id={titleVisible?shown!.playerId:undefined} data-rarity={titleVisible?shown!.rarity:undefined} data-rating={titleVisible?shown!.rating:undefined}>
    <div className={styles.exhibitAtmosphere} aria-hidden="true"/>
    <div className={styles.exhibitStage} aria-hidden="true"><span/><span/><span/></div>
    <div ref={hero} className={styles.exhibitTarget} aria-hidden="true"/>
    <div className={styles.exhibitCaption} aria-live="polite">
      {titleVisible?<div key={active} className={styles.exhibitInfo}>
        <strong data-testid="reward-hero-quantity">{shown!.quantity.toLocaleString('ru-RU')}</strong><span data-testid="reward-hero-name">{shown!.label}</span>{shown!.kind==='player'&&shown!.player&&<small className={styles.heroPlayerMeta}>{shown!.player.club} · {shown!.player.position} · {shown!.player.rating}</small>}
      </div>:<span className={styles.exhibitWaiting}>{phase==='waiting'?'Открываем волшебный подарок…':phase==='landing'?'Награда в коллекции':'Следующий подарок…'}</span>}
    </div>
   </div>
   <div className={styles.accumulator} data-testid="reward-accumulator" data-total={length} data-landed={landed}>
    {items.map((item,i)=>{const visible=i<landed;return <div ref={el=>{slots.current[i]=el}} className={styles.accumulatorSlot} key={i} data-kind={visible?item.kind:undefined} data-item-id={visible?item.itemId:undefined} data-player-id={visible?item.playerId:undefined} data-landed={visible?'true':'false'} title={visible?`${item.label} · ${item.quantity.toLocaleString('ru-RU')}`:undefined} aria-label={visible?`${item.label}, ${item.quantity.toLocaleString('ru-RU')}`:`Награда ${i+1} ещё не раскрыта`}>
     {visible?<><ItemIcon item={item}/><b>{item.quantity.toLocaleString('ru-RU')}</b></>:<span aria-hidden="true">{i+1}</span>}
    </div>})}
   </div>
   <div className={styles.payloadCounter} aria-live="polite"><strong>{landed} / {length}</strong> <span>наград раскрыто</span></div>
   {shown&&!reduced&&<div key={active} ref={flying} className={styles.heroActor} data-testid="flying-reward" data-index={active} data-flight-phase={phase} data-item-id={shown.itemId} data-player-id={shown.playerId} aria-hidden="true"><div className={styles.exhibitHalo}/><ItemIcon item={shown} mode="hero"/></div>}
 </div>;
}

/** All stages present one already granted server result; there is no reward mutation here. */
export function RewardCinema({gift:rawGift,players,nickname,avatar,onComplete,onCue,onCancelCue,readCueTime,reducedMotion,replay=false}:Props){
 const gift=asView(rawGift,players,nickname,avatar);
 const meta=CATEGORIES[gift.category];
 const [stage,setStage]=useState(0);
 const [sceneReady,setSceneReady]=useState(false);
 const [transferClockReady,setTransferClockReady]=useState(false);
 const transferReduced=useRef(false);
 const transferPlayback=useRef(false);
 const transferGeneration=useRef(0);
 const transferTimeout=useRef<number|null>(null);
 const [jackpotClockReady,setJackpotClockReady]=useState(false);
 const jackpotReduced=useRef(false);
 const jackpotPlayback=useRef<SecretWishCue|null>(null);
 const jackpotGeneration=useRef(0);
 const jackpotTimeout=useRef<number|null>(null);
 const reduced=useReducedMotion(reducedMotion);
 const lastStage=gift.category==='jackpot'?3:2;
 const complete=stage===lastStage;
 const revealed=gift.category==='jackpot'?stage>=2:stage>=1;
 const special=gift.category==='jackpot'&&gift.tier==='jackpot'||gift.category==='gold'&&gift.multiplier===3;
 const cuePlayed=useRef(false);
 const soundCallback=useRef(onCue);soundCallback.current=onCue;
 const cancelCallback=useRef(onCancelCue);cancelCallback.current=onCancelCue;
 const cueTimeReader=useRef(readCueTime);cueTimeReader.current=readCueTime;
 const stopTransfer=useCallback(()=>{
  transferGeneration.current++;
  if(transferTimeout.current!==null){window.clearTimeout(transferTimeout.current);transferTimeout.current=null}
  if(transferPlayback.current){transferPlayback.current=false;cancelCallback.current?.('transfer')}
 },[]);
 useEffect(()=>()=>stopTransfer(),[stopTransfer]);
 const readTransferClock=useCallback(()=>transferPlayback.current?cueTimeReader.current?.('transfer')??null:null,[]);
 const startTransfer=()=>{
  transferReduced.current=!!reduced;
  if(reduced){setTransferClockReady(true);return}
  cuePlayed.current=true;transferPlayback.current=true;
  const generation=++transferGeneration.current;
  let settled=false;
  const finish=()=>{
   if(settled||generation!==transferGeneration.current)return;settled=true;
   if(transferTimeout.current!==null){window.clearTimeout(transferTimeout.current);transferTimeout.current=null}
   setTransferClockReady(true)
  };
  // Start media during the explicit click while browser gesture permission exists.
  // Align the visual drop to the actual media.play resolution, not download latency.
  try{
   const playing=soundCallback.current?.('transfer');
   if(playing&&typeof playing.then==='function'){
    transferTimeout.current=window.setTimeout(()=>{if(!settled&&generation===transferGeneration.current){cancelCallback.current?.('transfer');transferPlayback.current=false;finish()}},1200);
    void playing.then(finish,finish)
   }else finish()
  }catch{finish()}
 };
 const stopJackpot=useCallback(()=>{
  jackpotGeneration.current++;
  if(jackpotTimeout.current!==null){window.clearTimeout(jackpotTimeout.current);jackpotTimeout.current=null}
  if(jackpotPlayback.current){const cue=jackpotPlayback.current;jackpotPlayback.current=null;cancelCallback.current?.(cue)}
 },[]);
 useEffect(()=>()=>stopJackpot(),[stopJackpot]);
 const readJackpotClock=useCallback(()=>{const cue=jackpotPlayback.current;return cue?cueTimeReader.current?.(cue)??null:null},[]);
 useEffect(()=>{
  if(!complete||gift.category!=='jackpot'||!jackpotPlayback.current)return;
  // Long continuous tail covers slow software playback but normal hardware
  // should hear only a short celebratory outro once the final gallery appears.
  const timer=window.setTimeout(stopJackpot,10000);
  return()=>window.clearTimeout(timer)
 },[complete,gift.category,stopJackpot]);
 const startJackpot=()=>{
  jackpotReduced.current=!!reduced;
  if(reduced){setJackpotClockReady(true);return}
  cuePlayed.current=true;
  const cue=jackpotMusicCue(gift.items.length);
  jackpotPlayback.current=cue;
  const generation=++jackpotGeneration.current;let settled=false;
  const finish=()=>{
   if(settled||generation!==jackpotGeneration.current)return;settled=true;
   if(jackpotTimeout.current!==null){window.clearTimeout(jackpotTimeout.current);jackpotTimeout.current=null}
   setJackpotClockReady(true)
  };
  try{
   const playing=soundCallback.current?.(cue);
   if(playing&&typeof playing.then==='function'){
    jackpotTimeout.current=window.setTimeout(()=>{if(!settled&&generation===jackpotGeneration.current){cancelCallback.current?.(cue);jackpotPlayback.current=null;finish()}},1200);
    void playing.then(finish,finish)
   }else finish()
  }catch{finish()}
 };
 const handleReady=useCallback(()=>setSceneReady(true),[]);
 // The quiet accent at each hero presentation never interrupts the category cue.
 const handleHeroBeat=useCallback(()=>soundCallback.current?.('jackpot-land'),[]);
 const handleJackpotReady=useCallback(()=>setStage(value=>value===2?3:value),[]);
 const handleIconReveal=useCallback(()=>{if(!cuePlayed.current){cuePlayed.current=true;soundCallback.current?.('icons')}},[]);
 useEffect(()=>{
   if(revealed&&gift.category!=='icons'&&!cuePlayed.current){cuePlayed.current=true;onCue?.(gift.category==='jackpot'&&gift.tier==='jackpot'?'jackpot-major':gift.category);}
 },[revealed,gift.category,gift.tier,onCue]);
 // UI can rebuild the component when switching gifts, but handle same-key host reuse as well.
 const giftKey='id' in rawGift?rawGift.id:`${gift.category}:${gift.title??''}:${gift.player?.id??gift.player?.name??''}:${gift.tier??''}:${gift.collection??''}:${gift.multiplier??''}`;
 const preloadedGift=useRef<string|null>(null);
 useEffect(()=>{
  if(gift.category!=='jackpot'||preloadedGift.current===giftKey)return;
  preloadedGift.current=giftKey;
  for(const item of gift.items)if((item.kind==='cosmetic'||item.kind==='tactical')&&item.itemId&&getCosmeticRewardAsset(item.itemId))preloadCosmeticReward(item.itemId)
 },[giftKey,gift.category,gift.items]);
 const oldKey=useRef(giftKey);
 useEffect(()=>{if(oldKey.current!==giftKey){oldKey.current=giftKey;cuePlayed.current=false;stopTransfer();stopJackpot();setTransferClockReady(false);setJackpotClockReady(false);setStage(0);setSceneReady(false)}},[giftKey,stopTransfer,stopJackpot]);
 const sequenceActive=(gift.category==='icons'&&stage===1&&!sceneReady&&!transferReduced.current)||gift.category==='jackpot'&&stage===2||gift.category==='collection'&&stage===1&&!!gift.collection&&!sceneReady&&!reduced;
 const advance=()=>{if(sequenceActive)return;if(gift.category==='icons'&&stage===0&&!cuePlayed.current)startTransfer();else if(gift.category==='jackpot'&&stage===1&&!cuePlayed.current)startJackpot();setSceneReady(false);setStage(Math.min(lastStage,stage+1))};
 const skip=()=>{cuePlayed.current=true;stopTransfer();stopJackpot();setStage(lastStage)};
 const recipient=gift.nickname||'Твой профиль';
 const pointsItems=gift.items.filter(item=>item.kind==='points');
 const resultPoints=pointsItems.length?pointsItems.reduce((sum,item)=>sum+item.quantity,0):undefined;
 const jackpotName=gift.tier?JACKPOT_NAMES[gift.tier]:'Уровень не подтверждён';
 const resultName=gift.category==='jackpot'?jackpotName:gift.category==='collection'&&gift.collection?COLLECTIONS[gift.collection].name:gift.category==='miracle'&&gift.miracle?MIRACLE_NAMES[gift.miracle]:gift.category==='icons'&&gift.player?gift.player.name:meta.reveal;
 const nextLabel=sequenceActive?(gift.category==='jackpot'?'Награды раскрываются…':'Раскрытие награды…'):stage===0?meta.next:gift.category==='jackpot'&&stage===1?'Открыть подарок':'Посмотреть всё';
 const art=gift.category==='jackpot'&&!complete?`${SECRET_WISH_ART}/post-office.webp`:`${SECRET_WISH_ART}/${gift.category}-cinema.webp`;
 return <section className={styles.cinema} data-testid="reward-cinema" data-category={gift.category} data-stage={stage} data-reduced={reduced?'true':'false'} data-major={revealed&&special?'true':'false'} style={{'--scene-accent':meta.accent} as React.CSSProperties}>
   <img className={styles.background} src={art} alt="" decoding="async" draggable={false} aria-hidden="true"/>
   <span className={styles.vignette} aria-hidden="true"/><SnowMotes intense={revealed&&special}/>
   <header className={styles.header}><div className={styles.eyebrow}><span>✦</span> {replay?'ВОСПОМИНАНИЕ':'НОВОГОДНЕЕ ЧУДО'} · 2027</div><div className={styles.stepCounter} aria-label={`Сцена ${stage+1} из ${lastStage+1}`}>{Array.from({length:lastStage+1},(_,i)=><i key={i} data-active={i<=stage?'true':'false'}/>)}</div>{!complete&&<button type="button" className={styles.skipButton} data-testid="reward-skip" onClick={skip}>Пропустить <span>›</span></button>}</header>
   <div className={styles.headline}><small>{meta.subtitle}</small><h2>{complete?'Твоё новогоднее чудо':revealed&&(gift.category!=='icons'||sceneReady||reduced)?meta.reveal:gift.title||meta.name}</h2><p>{complete?'Подарок раскрыт. Его можно пересмотреть в архиве.':revealed&&(gift.category!=='icons'||sceneReady||reduced)?gift.category==='jackpot'?jackpotName:gift.category==='collection'?'Все четыре элемента входят в комплект.':gift.category==='icons'?'Памятное оформление без изменения игровых характеристик.':'':meta.description}</p></div>
   <div className={styles.main}>
     {complete?
       <div className={styles.finalView} key="final"><div className={styles.finalHero}>
        {gift.category==='icons'&&gift.player?<ChristmasIconCard player={gift.player} nickname={recipient} size="md"/>:gift.category==='collection'&&gift.collection?<CollectionPreview collection={gift.collection} nickname={recipient} avatar={gift.avatar}/>:<div className={styles.finalMark}><small>{gift.category==='gold'?'ПРАЗДНИЧНЫЙ МНОЖИТЕЛЬ':'ПОДТВЕРЖДЁННАЯ НАГРАДА'}</small><strong>{gift.category==='gold'?`×${gift.multiplier??'—'}`:resultName}</strong>{gift.category==='gold'&&<span>{resultPoints?.toLocaleString('ru-RU')??'—'} очков</span>}</div>}
       </div><div className={styles.galleryPanel}><h3>{gift.category==='icons'&&gift.player?.alreadyOwned?'Памятное оформление сохранено':'Полученные награды'}</h3><RewardGallery items={gift.items} animated={!reduced} transferBonus={gift.category==='icons'}/></div></div>
      :gift.category==='icons'?
       <StadiumReveal key={giftKey} gift={gift} started={revealed&&transferClockReady} reduced={stage===0?reduced:transferReduced.current} recipient={recipient} onReveal={handleIconReveal} onReady={handleReady} readMusicClock={readTransferClock} onClockStalled={stopTransfer}/>
      :gift.category==='jackpot'?
       <div className={styles.jackpotJourney} data-jackpot-journey="" data-revealed={revealed?'true':'false'}><GiftUnwrap stage={stage} reduced={reduced} onAdvance={advance}/>{revealed&&<div className={styles.jackpotReveal} data-tier={gift.tier??'unknown'}><div className={styles.jackpotRibbon}><i aria-hidden="true">✦</i><span>{resultName}</span><i aria-hidden="true">✦</i></div>{jackpotClockReady?<JackpotSequence key={giftKey} items={jackpotPresentationOrder(gift.items)} reduced={jackpotReduced.current} onReady={handleJackpotReady} onHeroBeat={handleHeroBeat} readMusicClock={readJackpotClock}/>:<div className={styles.jackpotPayload} aria-live="polite"><p className={styles.exhibitWaiting}>Готовим праздничное раскрытие…</p></div>}</div>}</div>
      :gift.category==='gold'?<GoldMechanism multiplier={gift.multiplier} revealed={revealed} reduced={reduced} final={resultPoints}/>
      :gift.category==='collection'?<div className={styles.collectionStage}>{revealed&&gift.collection?<CollectionCeremony key={giftKey} collection={gift.collection} nickname={recipient} avatar={gift.avatar} reducedMotion={reduced} onReady={handleReady}/>:<div className={styles.collectionSeal} aria-hidden="true"><span>✦</span><strong>NY</strong><small>2027</small></div>}</div>
      :<div className={styles.miracleStage} data-revealed={revealed?'true':'false'}>{revealed?<div className={styles.santaLetter}><div className={styles.waxSeal} aria-hidden="true">FR</div><small>ЛИЧНО ДЛЯ</small><h3>{recipient}</h3><p>Пусть новый год принесёт тебе незабываемые футбольные моменты, верных друзей и самые яркие победы!</p>{gift.miracle&&<strong>Твой набор · {MIRACLE_NAMES[gift.miracle]}</strong>}{gift.fallback&&<span>Подарок от Деда Мороза</span>}<em>Дед Мороз</em></div>:<div className={styles.sealedLetter} aria-hidden="true"><span>✦</span><b>FR</b><small>2027</small></div>}</div>}
   </div>
   <footer className={styles.footer}><div>{complete?<span>Память о подарке останется в твоём архиве</span>:<><small>{stage+1} / {lastStage+1}</small><span>{revealed?'Награда уже зафиксирована':'Волшебство начинается…'}</span></>}</div>
   {complete?<button type="button" className={styles.primaryButton} onClick={()=>{stopTransfer();stopJackpot();onComplete()}} data-testid="reward-complete">Продолжить <span>→</span></button>:<button type="button" className={styles.primaryButton} onClick={advance} disabled={sequenceActive} data-testid="reward-next">{nextLabel} <span>→</span></button>}</footer>
 </section>;
}
