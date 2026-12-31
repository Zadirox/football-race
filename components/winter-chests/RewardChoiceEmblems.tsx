'use client';

import { useEffect, useRef, useState } from 'react';
import { RewardDetailsDialog } from './RewardDetailsDialog';
import { rewardDetailArt, type RewardDetails } from './reward-public-details';
import type { TriumphChestFamily } from '@/lib/game/triumph-chests';
import { winterBriefcaseArt, winterPromotionPackArt, winterTacticalArt } from '@/lib/game/winter-approved-art';
import type { ChestTier } from './RewardJourneyStage';
import styles from './reward-journey.module.css';

export type RewardCollection = 'club' | 'national';
export type RewardChoice = {family:TriumphChestFamily;available:boolean;reason?:string|null;requiresCollectionChoice?:boolean;allowedCollections?:RewardCollection[];publicContents?:string;publicDetails?:RewardDetails};
export const REWARD_FAMILIES = ['promotion_pack','tactical_set','scout_draft','mystery_case','individuality_set','racer_pack'] as const;
export const REWARD_LABELS:Record<TriumphChestFamily,string> = {
  promotion_pack:'Пак повышения',tactical_set:'Тактический набор',scout_draft:'Скаутский драфт',
  mystery_case:'Таинственный чемодан',individuality_set:'Набор индивидуальности',racer_pack:'Набор гонщика',
};
const COLORS:Record<TriumphChestFamily,string>={promotion_pack:'#f2ce80',tactical_set:'#7ec9e9',scout_draft:'#a8d7c6',mystery_case:'#cc97e4',individuality_set:'#efd19b',racer_pack:'#fba982'};
const SUB:Record<TriumphChestFamily,string> = {
  promotion_pack:'Пак сохранится в Коллекции. Откроешь его, когда захочешь.',
  tactical_set:'Пополнит тактический инвентарь. Если он полон, часть предметов может прийти позже.',
  scout_draft:'Выбери клубы или сборные. Карточки останутся в выбранной коллекции.',
  mystery_case:'Открой чемодан и узнай, какие награды внутри.',
  individuality_set:'Один предмет, которого ещё нет в твоей коллекции.',
  racer_pack:'Кубики пополнят запас для следующих ходов.',
};
export function rewardEmblemArt(family:TriumphChestFamily,tier:ChestTier) {
  const division=tier==='santa'?'master':tier;
  switch(family) {
    case 'promotion_pack': return winterPromotionPackArt(division);
    case 'mystery_case': return winterBriefcaseArt(division);
    case 'tactical_set': return winterTacticalArt('shield');
    case 'individuality_set': return '/art/reward/emblems/captain-casket.webp';
    case 'racer_pack': return '/art/reward/emblems/racer-dice.webp';
    case 'scout_draft': return '/art/reward/emblems/scout-dossier.webp';
  }
}
const SCOPE:Record<ChestTier,string>={professional:'Сундук Профессионала · I',master:'Сундук Мастера · II',elite:'Сундук Элиты · III',legend:'Сундук Легенды · IV',santa:'Подарок Санты · выбор уровня II'};
const unavailable='Этот вариант сейчас недоступен.';

export function RewardChoiceEmblems({choices,tier,pending,message,onConfirm,santaBonus,scoutOnly=false}:{
  choices:readonly RewardChoice[];tier:ChestTier;pending:boolean;message?:string|null;santaBonus?:RewardDetails;scoutOnly?:boolean;
  onConfirm(family:TriumphChestFamily,collection?:RewardCollection):void;
}) {
  const [selected,setSelected]=useState<TriumphChestFamily|null>(scoutOnly?'scout_draft':null);
  const [preview,setPreview]=useState<TriumphChestFamily|null>(null);
  const [details,setDetails]=useState<TriumphChestFamily|'santa'|null>(null);
  const [collection,setCollection]=useState<RewardCollection>();
  const heading=useRef<HTMLHeadingElement>(null);
  const returnTo=useRef<HTMLElement|null>(null);
  const emblemButtons=useRef<Array<HTMLButtonElement|null>>([]);
  useEffect(()=>heading.current?.focus({preventScroll:true}),[]);
  // Hover can explore unselected emblems, but never changes the confirmed
  // family's description, collection buttons, or target geometry.
  const describedFamily=selected??preview;
  const shown=choices.find(x=>x.family===describedFamily);
  const active=choices.find(x=>x.family===selected);
  const shownDetails=choices.find(x=>x.family===details);
  const showingIndividuality=describedFamily==='individuality_set';
  const collections=active?.allowedCollections??[];
  const canConfirm=active?.available&&!pending&&!details&&(!active.requiresCollectionChoice || (collection!==undefined && collections.includes(collection)));
  const images=Array.from(new Set([
   ...(shown?.publicDetails?.guaranteed??[]),...(shown?.publicDetails?.possible??[])
  ].flatMap(row=>row.imageKey?[row.imageKey]:[]))).slice(0,4);
  function openDetails(key:TriumphChestFamily|'santa',button:HTMLElement){
   returnTo.current=button;
   setDetails(key);
  }
  function closeDetails(){
   setDetails(null);
   const button=returnTo.current;
   requestAnimationFrame(()=>button?.isConnected&&button.focus({preventScroll:true}));
  }
  return <section className={styles.choose} aria-labelledby="triumph-choose-title">
    <div className={styles.chooseIntro}><p>{scoutOnly?'НАБОР СКАУТА':tier==='santa'?'ПОДАРОК САНТЫ · ВЫБОР УРОВНЯ II':'ОДИН СУНДУК · ОДНА НАГРАДА'}</p><h3 id="triumph-choose-title" tabIndex={-1} ref={heading}>{scoutOnly?'Выбери коллекцию':'Выбери награду'}</h3></div>
    {tier==='santa'&&santaBonus&&<div className={styles.santaBonus}>
     <span><strong>Бонус первого подарка</strong><small>Отдельно от выбранной награды</small></span>
     <button type="button" className={styles.detailLink} onClick={e=>openDetails('santa',e.currentTarget)}>О бонусе <span aria-hidden="true">↗︎</span></button>
    </div>}
    {!scoutOnly&&<div className={styles.emblems} role="group" aria-label="Шесть наград" aria-describedby="reward-choice-keys">
      <span className={styles.choiceHint} id="reward-choice-keys">Переключай эмблемы стрелками и выбирай клавишей Enter.</span>
      {REWARD_FAMILIES.map((family,index)=>{
        const option=choices.find(x=>x.family===family);
        return <button key={family} type="button" data-family={family} data-available={Boolean(option?.available)} aria-pressed={selected===family}
          ref={node=>{emblemButtons.current[index]=node;}}
          tabIndex={family===(preview??REWARD_FAMILIES[0])?0:-1}
          onKeyDown={e=>{
           let next:number;
           switch(e.key){
            case 'ArrowLeft':case 'ArrowUp': next=(index+REWARD_FAMILIES.length-1)%REWARD_FAMILIES.length;break;
            case 'ArrowRight':case 'ArrowDown': next=(index+1)%REWARD_FAMILIES.length;break;
            case 'Home':next=0;break;
            case 'End':next=REWARD_FAMILIES.length-1;break;
            default:return;
           }
           e.preventDefault();
           emblemButtons.current[next]?.focus();
          }}
          className={styles.emblem} style={{'--emblem-color':COLORS[family]} as React.CSSProperties}
          onPointerMove={e=>{if(e.pointerType==='mouse'&&(e.movementX||e.movementY)&&!details)setPreview(family);}}
          onFocus={()=>{if(!details)setPreview(family);}}
          onClick={()=>{setPreview(family);if(selected!==family){setSelected(family);setCollection(undefined);}}}>
          <span className={styles.medal}><span aria-hidden="true" className={styles.medalRing}/><img src={rewardEmblemArt(family,tier)} alt="" draggable={false}/><i aria-hidden="true">{String(index+1).padStart(2,'0')}</i></span>
          <span className={styles.emblemLabel}>{REWARD_LABELS[family]}</span>
        </button>;
      })}
    </div>}
    <div className={styles.choiceBottom}>
      <div className={styles.choiceRead}>
        <div className={styles.description} aria-live="polite">
          <strong>{describedFamily?REWARD_LABELS[describedFamily]:'Награда ещё не выбрана'}</strong>
          <p>{describedFamily?shown?.available?SUB[describedFamily]:(shown?.reason || unavailable):'Сравни награды и подтверди одну из них.'}</p>
          {shown?.publicContents&&!showingIndividuality&&<p className={styles.contents}>{shown.publicContents}</p>}
          {message&&<p className={styles.issue} role="alert">{message}</p>}
        </div>
        {describedFamily&&<div className={styles.choiceDetailActions}>
          {showingIndividuality&&<img className={styles.choiceSingleMedallion} src={rewardEmblemArt(describedFamily,tier)} alt="" width="42" height="42"/>}
          {!showingIndividuality&&images.length>0&&<div className={styles.choiceThumbs} aria-hidden="true">{images.map(key=><img key={key} alt="" src={rewardDetailArt(key,tier==='santa'?'master':tier)}/>)}</div>}
          <button type="button" className={styles.detailLink} aria-haspopup="dialog" onClick={e=>openDetails(describedFamily,e.currentTarget)}>Подробнее <span aria-hidden="true">↗︎</span></button>
        </div>}
      </div>
      <div className={styles.commit}>
        {active?.requiresCollectionChoice&&active.available&&<div className={styles.collectionChoice} role="group" aria-label="Коллекция">
          {collections.map(key=><button type="button" key={key} className={styles.ghost} aria-pressed={collection===key} onClick={()=>setCollection(key)}>{key==='club'?'Клубы':'Сборные'}</button>)}
        </div>}
        <button className={styles.gold} type="button" disabled={!canConfirm} aria-describedby="reward-choice-confirmation" onClick={()=>{if(canConfirm&&active) onConfirm(active.family,collection);}}>
          {pending?'Подтверждаем…':'Подтвердить выбор'} <span aria-hidden="true">→</span>
        </button>
        <p id="reward-choice-confirmation" className={styles.choiceConfirmation}>
         {selected?`Выбрано: ${REWARD_LABELS[selected]}`:'Сначала выбери эмблему'}
        </p>
      </div>
    </div>
    {details==='santa'&&santaBonus&&<RewardDetailsDialog title="Бонус первого подарка" scope="Подарок Санты · отдельно от выбора"
     art="/art/reward/chest-shelves/f43/santa.webp" tier={tier} description="Этот бонус не расходует выбор награды." details={santaBonus} onBack={closeDetails}/>}
    {details&&details!=='santa'&&<RewardDetailsDialog title={REWARD_LABELS[details]} scope={scoutOnly?'Набор скаута':SCOPE[tier]} tier={tier}
     art={rewardEmblemArt(details,tier)} summary={details==='individuality_set'?undefined:shownDetails?.publicContents}
     description={details==='individuality_set'?undefined:SUB[details]} illustration={details==='individuality_set'}
     details={shownDetails?.publicDetails} reason={shownDetails?.available?undefined:shownDetails?.reason||unavailable} onBack={closeDetails}/>}
  </section>;
}
