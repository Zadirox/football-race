'use client';
import { useId, useLayoutEffect, useRef } from 'react';
import { detailSections, publicRarityLabels, rewardDetailArt, type RewardDetails } from './reward-public-details';
import type { ChestTier } from './RewardJourneyStage';
import styles from './reward-journey.module.css';
import examples from './reward-cosmetic-examples.module.css';

const cosmeticPurpose = {
 'cosmetic.token': { label:'Фишка', name:'Ледяной чемпион', description:'Твой знак на игровом поле.', art:'token' },
 'cosmetic.dice': { label:'Кубик', name:'Абсолютный ноль', description:'Новый облик во время броска.', art:'dice' },
 'cosmetic.trail': { label:'След', name:'Ледяной след', description:'Шлейф за фишкой в движении.', art:'trail' },
 'cosmetic.aura': { label:'Аура', name:'Ледяная аура', description:'Эффект вокруг фишки.', art:'aura' },
} as const;
type ExampleKey=keyof typeof cosmeticPurpose;
const isExample=(key:unknown):key is ExampleKey=>typeof key==='string'&&Object.hasOwn(cosmeticPurpose,key);

function CosmeticExhibits() {
 return <section className={examples.exhibition} aria-label="Примеры оформления">
  <header><h5>В Шкафчике капитана</h5><p>Четыре вида оформления. Это примеры, а не содержимое сундука.</p></header>
  <ul className={examples.grid}>
   {Object.entries(cosmeticPurpose).map(([key,{label,description,art}])=><li key={key} data-cosmetic-example={key}>
    <div className={examples.display} aria-hidden="true"><img src={`/art/reward/individuality-exhibits/${art}.webp`} alt="" loading="lazy" decoding="async" /></div>
    <div className={examples.caption}><p>{label}</p><span>{description}</span></div>
   </li>)}
  </ul>
 </section>;
}

export function RewardDetailGroups({details,tier,illustration=false}: {details:RewardDetails;tier:ChestTier;illustration?:boolean}) {
 const exampleRows=details.possible?.filter(row=>isExample(row.imageKey))??[];
 const useShowcase=illustration||(exampleRows.length===4&&new Set(exampleRows.map(row=>row.imageKey)).size===4);
 return <div className={styles.detailGroups}>
  {useShowcase&&<CosmeticExhibits/>}
  {(Object.keys(detailSections) as (keyof RewardDetails)[]).map(key=>{
   const rows=details[key]?.filter(row=>key!=='possible'||!useShowcase||!isExample(row.imageKey));
   if(!rows?.length)return null;
   return <section key={key} data-reward-detail-group={key}>
    <h5>{detailSections[key]}</h5>
    <ul className={styles.detailList}>{rows.map(({text,quantity,rarity,imageKey},i)=>{
     const n=typeof quantity==='number'?`×${quantity}`:quantity?
      quantity.min===undefined?`до ${quantity.max}`:quantity.max===undefined?`от ${quantity.min}`:
      quantity.min===quantity.max?`×${quantity.min}`:`${quantity.min}–${quantity.max}`:undefined;
     return <li key={i}>
      {imageKey&&<img src={rewardDetailArt(imageKey,tier==='santa'?'master':tier)} alt="" loading="lazy" decoding="async"/>}
      <div><p>{text}</p>
       {(n!==undefined||rarity)&&<div className={styles.detailTags}>
        {n!==undefined&&<span aria-label={`Количество: ${n}`}>{n}</span>}
        {rarity&&<span data-reward-rarity={rarity}>{publicRarityLabels[rarity]}</span>}
       </div>}
      </div>
     </li>;
    })}</ul>
   </section>;
  })}
 </div>;
}

export function RewardDetailsDialog({title,scope,art,tier,summary,description,reason,details,illustration=false,onBack}: {
 title:string;scope:string;art:string;tier:ChestTier;summary?:string;description?:string;reason?:string|null;details?:RewardDetails;
 illustration?:boolean;onBack():void;
}) {
 const ref=useRef<HTMLDialogElement>(null), scroll=useRef<HTMLDivElement>(null), id=useId();
 useLayoutEffect(()=>{
  const dialog=ref.current;
  if(!dialog)return;
  dialog.showModal();
  scroll.current?.focus({preventScroll:true});
  return ()=>{if(dialog.open)dialog.close();};
 },[]);
 return <dialog className={styles.detailsDialog} ref={ref} aria-labelledby={id}
   onCancel={e=>{e.preventDefault();e.stopPropagation();onBack();}}>
  <header className={styles.detailsHeader}>
   <img src={art} alt=""/>
   <div><p>{scope}</p><h4 id={id}>{title}</h4></div>
   <button type="button" className={styles.detailsClose} aria-label="Закрыть подробности" onClick={onBack}>×</button>
  </header>
  <div ref={scroll} tabIndex={0} role="region" aria-label="Состав награды" className={styles.detailsBody}>
   {reason&&<p className={styles.detailsReason}>{reason}</p>}
   {description&&<p>{description}</p>}
   {summary&&<p className={styles.detailsSummary}>{summary}</p>}
   {details?<RewardDetailGroups tier={tier} details={details} illustration={illustration}/>:
     <>{illustration&&<CosmeticExhibits/>}<p className={styles.detailsMissing}>Точный состав сейчас не указан.</p></>}
  </div>
  <footer className={styles.detailsFooter}><button type="button" className={styles.ghost} onClick={onBack}>К выбору награды</button></footer>
 </dialog>;
}
