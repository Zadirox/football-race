'use client';

import {useState} from 'react';
import {FutCard} from '../cards/FutCard';
import type {OwnedCardView} from '../../lib/types';
import type {WishCollection,WishGift} from '../../lib/secret-wish/model';
import styles from './reward-previews.module.css';

export type ChristmasPlayer={
  id?:string;name:string;portrait?:string;club?:string;position?:string;roleGroup?:string;rating?:number;rarity?:string;alreadyOwned?:boolean;confirmedIcon?:WishGift['confirmedIcon'];
};
export const SECRET_WISH_ART='/art/secret-wish';
export const COLLECTIONS:Record<WishCollection,{name:string;caption:string;description:string;color:string;secondary:string;}> = {
  divinity:{name:'DIVINITY',caption:'Божественная энергия',description:'Свет небес, чистая энергия и величие.',color:'#ffdf9a',secondary:'#fff5cc'},
  singularity:{name:'SINGULARITY',caption:'Космическая бездна',description:'Звёздная пыль, изгиб пространства и глубина.',color:'#c6a9ff',secondary:'#6dddf2'},
  rebirth:{name:'REBIRTH',caption:'Возрождение феникса',description:'Рубиновое пламя, перья и энергия возрождения.',color:'#ffad73',secondary:'#ffe09c'}
};
type CollectionProps={collection:WishCollection;nickname?:string;avatar?:string;compact?:boolean;};
const rarityLabels: Record<string,string> = {common:'Обычная',rare:'Редкая',epic:'Эпическая',legend:'Легендарная',legendary:'Легендарная'};
const positions: Record<string,string> = {GK:'ВРТ',DEF:'ЗАЩ',MID:'ПЗ',FWD:'НАП',ST:'ФРВ',LW:'ЛВ',RW:'ПВ',CB:'ЦЗ',LB:'ЛЗ',RB:'ПЗ',CM:'ЦП',CAM:'ЦАП',CDM:'ЦОП',LM:'ЛП',RM:'ПП'};

function EmblemFallback({collection}:{collection:WishCollection}){
  return <svg viewBox="0 0 90 90" aria-hidden="true"><circle cx="45" cy="45" r="37" fill="none" stroke="currentColor" strokeWidth="1.2"/><circle cx="45" cy="45" r="27" fill="none" stroke="currentColor" strokeDasharray="2 5" opacity=".6"/>{collection==='divinity'?<path d="M45 6 54 34 83 45 54 55 45 84 35 55 7 45 35 35Z" fill="currentColor"/>:collection==='singularity'?<><circle cx="45" cy="45" r="20" fill="currentColor" opacity=".7"/><path d="M6 57C30 17 65 21 84 32M9 29C28 61 57 75 82 66" fill="none" stroke="currentColor" strokeWidth="6"/></>:<path d="M43 69C11 55 13 24 11 15c14 17 23 22 32 28 8-7 14-13 18-21 1 11-2 17-6 22 14-4 23-10 29-20-4 29-17 42-38 48L35 86Z" fill="currentColor"/>}</svg>;
}
/** CSS-native fallback remains usable without WebGL or image decoding. */
function CosmeticAsset({collection,kind,alt='',className,animated=false}:{collection:WishCollection;kind:'aura'|'frame'|'emblem'|'profile';alt?:string;className?:string;animated?:boolean}){
  const [failed,setFailed]=useState(false);
  return failed
   ? <span className={className} data-fallback="true" aria-hidden="true">{kind==='emblem'?<EmblemFallback collection={collection}/>:null}</span>
   : animated&&kind==='aura'?<picture className={className}>
      <source media="(prefers-reduced-motion: no-preference)" srcSet={`${SECRET_WISH_ART}/${collection}-aura-animated.webp`}/>
      <img src={`${SECRET_WISH_ART}/${collection}-aura.webp`} alt={alt} loading="lazy" decoding="async" onError={()=>setFailed(true)}/>
     </picture>
   : <img className={className} src={`${SECRET_WISH_ART}/${collection}-${kind}.webp`} alt={alt} loading="lazy" decoding="async" onError={()=>setFailed(true)}/>;
}

function AvatarDisc({avatar,nickname}:{avatar?:string;nickname:string}){
 const [failed,setFailed]=useState(false);
 return <span className={styles.avatarDisc} data-avatar-disc>{avatar&&!failed?<img src={avatar} alt="" decoding="async" onError={()=>setFailed(true)}/>:<span aria-hidden="true">{nickname.slice(0,2).toLocaleUpperCase('ru')}</span>}</span>;
}

/** All four original assets remain inspectable independently, without
 * mutating equipment or awarding a cosmetic. Compact tiles are display-only
 * because they can be nested in a category-selection button. */
type CollectionTab='profile'|'ranking'|'aura'|'frame'|'background'|'emblem';
const PARTS:readonly {id:CollectionTab;label:string;description:string}[]=[
 {id:'aura',label:'Аура',description:'Живая энергия вокруг аватара'},
 {id:'frame',label:'Рамка',description:'Объёмное оформление портрета'},
 {id:'background',label:'Фон',description:'Иллюстрация персонального профиля'},
 {id:'emblem',label:'Эмблема',description:'Знак исключительной коллекции'},
];
export function CollectionPreview({collection,nickname='Твой профиль',avatar,compact=false}:CollectionProps){
 const meta=COLLECTIONS[collection];
 const [tab,setTab]=useState<CollectionTab>('profile');
 const activeTab=compact?'profile':tab;
 const part=PARTS.find(p=>p.id===activeTab);
 const showIdentity=activeTab==='profile'||activeTab==='ranking';
 const inner=<div className={styles.cosmeticsIdentity}>
   <div className={styles.avatarScene} data-avatar-scene>
    <CosmeticAsset key={collection+'-aura'} collection={collection} kind="aura" className={styles.aura} animated={!compact&&activeTab==='profile'}/>
    <div className={styles.auraRing} aria-hidden="true"/>
    <AvatarDisc avatar={avatar} nickname={nickname}/>
    <CosmeticAsset key={collection+'-frame'} collection={collection} kind="frame" className={styles.avatarFrame}/>
   </div>
   <div className={styles.identityText}><span>{nickname}</span><small>{meta.caption}</small></div>
   <CosmeticAsset key={collection+'-emblem'} collection={collection} kind="emblem" className={styles.emblem}/>
 </div>;
 return <div data-testid="collection-preview" data-collection={collection} data-preview-view={activeTab} className={`${styles.collection} ${compact?styles.compact:''}`} style={{'--collection-color':meta.color,'--collection-secondary':meta.secondary} as React.CSSProperties}>
   <div className={styles.collectionStage} data-tab={activeTab}>
    <CosmeticAsset key={collection+'-profile'} collection={collection} kind="profile" className={styles.profileBackground}/>
    <div className={styles.stageShade}/>
    <div className={styles.collectionName}><small>ЭКСКЛЮЗИВ 2027</small><strong>{meta.name}</strong></div>
    {showIdentity?inner:<div className={styles.inspection} data-part={activeTab}>
      {activeTab==='aura'||activeTab==='frame'?<div className={styles.inspectAvatar} data-avatar-scene>
        {activeTab==='aura'&&<CosmeticAsset key={collection+'-inspect-aura'} collection={collection} kind="aura" className={styles.aura} animated/>}
        <AvatarDisc avatar={avatar} nickname={nickname}/>
        {activeTab==='frame'&&<CosmeticAsset key={collection+'-inspect-frame'} collection={collection} kind="frame" className={styles.avatarFrame}/>}
      </div>:activeTab==='emblem'?<CosmeticAsset key={collection+'-inspect-emblem'} collection={collection} kind="emblem" className={styles.inspectEmblem} alt={`Эмблема ${meta.name}`}/>:<CosmeticAsset key={collection+'-inspect-background'} collection={collection} kind="profile" className={styles.inspectBackground} alt={`Фон профиля ${meta.name}`}/>}
      <div className={styles.inspectionCaption}><strong>{part?.label}</strong><small>{part?.description}</small></div>
    </div>}
   </div>
   {!compact&&<div className={styles.previewTabs} aria-label="Пример отображения коллекции">
    <button type="button" aria-pressed={tab==='profile'} onClick={()=>setTab('profile')}>Профиль</button>
    <button type="button" aria-pressed={tab==='ranking'} onClick={()=>setTab('ranking')}>Рейтинги</button>
   </div>}
   <div className={styles.parts} aria-label="Состав коллекции">
    {PARTS.map(p=>compact?<span key={p.id}>{p.label}</span>:<button key={p.id} type="button" aria-pressed={tab===p.id} onClick={()=>setTab(p.id)} data-testid={`inspect-${p.id}`}>{p.label}</button>)}
   </div>
 </div>;
}

/** Decorative edition only: no alteration of rating, position, rarity or card instance.
 * All football data and personal name are received from the caller's authorized catalogue. */
export function ChristmasIconCard({player,nickname='Твой профиль',size='md'}:{player:ChristmasPlayer;nickname?:string;size?:'sm'|'md'|'lg'}){
 const [failed,setFailed]=useState(false);
 const [fallbackFlipped,setFallbackFlipped]=useState(false);
 const complete=player.id&&player.rating!==undefined&&player.rarity&&['common','rare','epic','legend'].includes(player.rarity)&&player.roleGroup&&['GK','DEF','MID','FWD'].includes(player.roleGroup);
 if(complete){
  // This is a read-only projection of an existing catalogue record, never a new stored card.
  const key=player.id!;
  const card:OwnedCardView={id:key,instanceId:player.confirmedIcon?.instanceId??'art12-visual:'+key,obtainedAt:'2027-01-01T00:00:00+03:00',
    playerName:player.name,nationalTeam:player.club||'',clubName:player.club||null,setId:'art12-visual',setKind:'club',
    roleGroup:player.roleGroup as OwnedCardView['roleGroup'],position:player.position??null,rating:player.rating!,
    photoUrl:player.portrait??null,rarity:player.rarity as OwnedCardView['rarity'],
    christmasIcon:{ownerLabel:nickname,date:'01.01.2027',dreamTransferArt:player.confirmedIcon?.dreamTransferArt}};
  return <div className={styles.nativeCardWrap} data-testid="christmas-icon-card" data-size={size} data-rarity={player.rarity}>
   <FutCard card={card} variant="premium" palette="lux" size={size} interactive={true}/>
  </div>;
 }
 const rare=player.rarity ? (rarityLabels[player.rarity] ?? player.rarity) : 'Редкость по каталогу';
 const flip=()=>setFallbackFlipped(value=>!value);
 return <article className={styles.iconCard} data-testid="christmas-icon-card" data-size={size} data-rarity={player.rarity||'unknown'} data-fallback-side={fallbackFlipped?'back':'front'}
 role="button" tabIndex={0} onClick={flip} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();flip()}}}
 aria-label={fallbackFlipped?`CHRISTMAS ICONS 2027, для ${nickname}, 01.01.2027`:`CHRISTMAS ICONS 2027, ${player.name}${player.rating!==undefined?', рейтинг '+player.rating:''}, ${rare}`}>
   <div className={styles.cardOuter} aria-hidden="true"/>
   {fallbackFlipped?<div className={styles.fallbackReverse}>
    <div className={styles.fallbackReverseTitle}><strong>CHRISTMAS<br/>ICONS</strong></div>
    <div className={styles.fallbackSignature}><small>Для</small><strong title={nickname}>{nickname}</strong><time dateTime="2027-01-01">01.01.2027</time></div>
   </div>:<>
    <div className={styles.iconBadge} title="CHRISTMAS ICONS 2027"><strong>ICONS</strong><small>2027</small></div>
    <div className={styles.cardStats}>{player.rating!==undefined&&<b>{player.rating}</b>}<small>{player.position&&(positions[player.position]??player.position)}</small></div>
    <div className={styles.playerPhoto}>{player.portrait&&!failed?<img key={player.id||player.name} src={player.portrait} alt="" decoding="async" onError={()=>setFailed(true)}/>:<svg viewBox="0 0 100 130" aria-hidden="true"><circle cx="50" cy="37" r="22" fill="currentColor"/><path d="M2 130V101Q15 62 50 62T98 101V130Z" fill="currentColor"/></svg>}</div>
    <div className={styles.cardBottom}><strong title={player.name}>{player.name}</strong><div className={styles.fallbackMeta}>{player.club&&<span title={player.club}>{player.club}</span>}{player.rarity&&<i className={styles.fallbackRarity} role="img" aria-label={rare} title={rare}/>}</div></div>
   </>}
 </article>;
}
