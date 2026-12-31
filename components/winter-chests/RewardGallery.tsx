'use client';
import type { TriumphChestFamily } from '@/lib/game/triumph-chests';
import { useContext, useEffect } from 'react';
import { tierArt } from './RewardJourneyStage';
import { RewardGalleryNavigation } from './RewardGalleryNavigation';
import { rewardEmblemArt } from './RewardChoiceEmblems';
import styles from './reward-gallery.module.css';

export type RewardGalleryItem={
  id:string;title:string;kind:'santa'|'triumph'|'scout';tier:1|2|3|4|null;status:'available'|'pending_choice'|'completed';
  dateLabel?:string;dateTime?:string;source?:string;rewardLabel?:string;rewardFamily?:TriumphChestFamily;
};
type Props={items:readonly RewardGalleryItem[];enabled?:boolean;pending?:boolean;onOpen(id:string):void;onResume(id:string):void;onReplay(id:string):void;onReplayCinema?(id:string):void};
const roman={1:'I',2:'II',3:'III',4:'IV'} as const;
function tier(item:RewardGalleryItem){return tierArt(item.tier,item.kind==='santa');}
function art(item:RewardGalleryItem){return item.kind==='scout'?rewardEmblemArt('scout_draft',tier(item)):item.kind==='santa'||item.tier!==null?`/art/reward/chest-shelves/f43/${tier(item)}.webp`:null;}
function Seal({item}:{item:RewardGalleryItem}){
  return <b className={styles.seal}>{item.kind==='scout'?'СКАУТ':item.kind==='santa'?'СЕЗОН':item.tier?roman[item.tier]:'ТРИУМФ'}</b>;
}
function Metadata({item}:{item:RewardGalleryItem}){
  if(!item.source&&!item.dateLabel)return null;
  return <dl className={styles.metadata}>
    {item.source&&<div><dt>Источник</dt><dd>{item.source}</dd></div>}
    {item.dateLabel&&<div><dt>Дата</dt><dd><time dateTime={item.dateTime}>{item.dateLabel}</time></dd></div>}
  </dl>;
}

export function RewardGallery({items,enabled=true,pending=false,onOpen,onResume,onReplay,onReplayCinema}:Props){
  const {section,reportReady}=useContext(RewardGalleryNavigation);
  const ready=items.filter(x=>x.status!=='completed');
  const history=items.filter(x=>x.status==='completed').sort((a,b)=>(b.dateTime??'').localeCompare(a.dateTime??''));
  useEffect(()=>reportReady?.(ready.length),[reportReady,ready.length]);
  return <section className={styles.gallery} aria-label={section==='history'?'Архив коллекционера':'Сундуки и подарки'} data-testid="reward-gallery" data-gallery-section={section}>
   {section!=='history'&&<>
   <header className={styles.header}><div><p>ЗИМНЯЯ ЛИГА · СОКРОВИЩНИЦА</p><h3>Сундуки и подарки</h3><span>Открывай в своём темпе. Полученные награды остаются в истории.</span></div>{ready.length>0&&<b>Ждут тебя · {ready.length}</b>}</header>
   {ready.length?<ul className={styles.ready}>
    {ready.map(item=>{const img=art(item);const resume=item.status==='pending_choice';
      const action=resume?'Продолжить выбор':item.kind==='scout'?'Начать драфт':item.kind==='santa'?'Открыть подарок':'Открыть сундук';
      return <li key={item.id} className={styles.card} data-kind={item.kind} data-tier={item.tier??undefined} data-reward-status={item.status}>
       <div className={styles.poster}>{img&&<img src={img} alt="" decoding="async" loading="lazy"/>}<Seal item={item}/></div>
       <div className={styles.content}>
        <p>{resume?'ОСТАЛОСЬ ВЫБРАТЬ НАГРАДУ':item.kind==='scout'?'ГОТОВ К ВЫБОРУ':'ГОТОВ К ОТКРЫТИЮ'}</p><h4>{item.title}</h4><Metadata item={item}/>
        <button type="button" className={styles.primary} aria-label={`${action}: ${item.title}`} disabled={!enabled||pending}
          onClick={()=>resume?onResume(item.id):onOpen(item.id)}>{action} <i aria-hidden="true">→</i></button>
       </div>
      </li>;
    })}
   </ul>:<p className={styles.empty}>Пока нет сундуков или подарков, которые ждут открытия.</p>}
   </>}
   {section!=='ready'&&<section className={styles.history} aria-label="История наград">
    <div className={styles.historyTitle}><p>ЗАЛ ТРОФЕЕВ</p><h4>История наград <span>{history.length}</span></h4></div>
    {history.length===0?<p className={styles.empty}>Здесь появятся твои награды после открытия сундука или подарка.</p>:<ul className={styles.archive}>{history.map(item=>{const img=art(item);return <li key={item.id} className={styles.archiveCard}
      data-kind={item.kind} data-tier={item.tier??undefined} data-reward-status="completed">
      <div className={styles.archiveArt}>{img&&<img src={img} alt="" loading="lazy" decoding="async"/>}<Seal item={item}/></div>
      <div className={styles.archiveBody}>
       <div className={styles.archiveInfo}>
        {item.kind!=='scout'&&item.rewardFamily&&<img src={rewardEmblemArt(item.rewardFamily,tier(item))} alt="" loading="lazy" decoding="async"/>}
        <div><p>{item.title}</p><h5>{item.rewardLabel||'Награда получена'}</h5><Metadata item={item}/></div>
       </div>
       <div className={styles.historyButtons}><button type="button" disabled={pending} onClick={()=>onReplay(item.id)}>Посмотреть награду</button>
       {onReplayCinema&&item.kind!=='scout'&&<button type="button" disabled={pending} onClick={()=>onReplayCinema(item.id)}>Сцена открытия</button>}</div>
      </div>
    </li>;})}</ul>}
   </section>}
  </section>;
}
