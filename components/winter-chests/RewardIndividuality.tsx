'use client';
import { useEffect, useRef, useState } from 'react';
import { CaptainLocker } from '@/components/winter-identity/CaptainLocker';
import { findLockerItem } from '@/components/winter-identity/catalog';
import { getWinterOrdinaryCosmeticEntry } from '@/lib/game/winter-cosmetic-catalog';
import type { TriumphChestReceiptView } from '@/lib/game/triumph-chests';
import { isWinterEquipmentId, readWinterEquipment, winterEquipmentIntent, winterEquipmentSlot, type WinterEquipmentIntent, type WinterEquipmentSnapshot } from '@/lib/game/winter-equipment-contract';
import styles from './reward-journey.module.css';

const RARITY = {rare:'Редкая',epic:'Эпическая',legendary:'Легендарная',mythic:'Мифическая'} as const;
const rec=(raw:unknown):Record<string,unknown>=>raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
export function readIndividuality(receipt:TriumphChestReceiptView, id:string) {
 const {itemId,slot,rarity}=rec(receipt.details);
 if(receipt.chestId!==id||receipt.family!=='individuality_set'||!isWinterEquipmentId(itemId)||itemId==='christmas-thief'||winterEquipmentSlot(itemId)!==slot||typeof rarity!=='string'||!Object.hasOwn(RARITY,rarity))return null;
 const item=findLockerItem(itemId), catalog=getWinterOrdinaryCosmeticEntry(itemId);
 // The server owns the grant. An inconsistent preview must not invent or advertise a false rarity.
 if(!item||!catalog||catalog.slot!==slot||catalog.rarity!==rarity)return null;
 return {itemId,slot:winterEquipmentSlot(itemId),label:catalog.nameRu,rarity:rarity as keyof typeof RARITY};
}
type Props={receipt:TriumphChestReceiptView;chestId:string;replay:boolean;qa:boolean;onDone():void;
  readEquipment():Promise<unknown>;equipEquipment(input:WinterEquipmentIntent):Promise<unknown>};
export function RewardIndividuality(props:Props){
 const result=readIndividuality(props.receipt,props.chestId);
 return result?<Individuality key={result.itemId} {...props} result={result}/>:<section className={`${styles.receipt} ${styles.receiptMessage}`}><div><p className={styles.receiptEyebrow}>НАБОР ИНДИВИДУАЛЬНОСТИ</p><h2>Показ предмета недоступен</h2><p>Получение сохранено. Но точный предмет не удалось прочитать. Ничего заново не выдаём.</p><button className={styles.ghost} type="button" onClick={props.onDone}>К наградам</button></div></section>;
}
function Individuality({result,replay,qa,onDone,readEquipment,equipEquipment}:Props&{result:NonNullable<ReturnType<typeof readIndividuality>>}){
 const [received,setReceived]=useState(false);
 const [snapshot,setSnapshot]=useState<WinterEquipmentSnapshot>();
 const [state,setState]=useState<'wait'|'ready'|'saving'|'error'>('wait');
 const [message,setMessage]=useState('');
 const pending=useRef(false), alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false};},[]);
 const slot=result.slot, id=result.itemId;
 const equipped=snapshot?.active[slot]===id;
 const owned=snapshot?.ownedIds.includes(id)===true;
 useEffect(()=>{
  if(!received||replay)return;
  let valid=true;
  void readEquipment().then(value=>{
   if(!valid)return;
   const reply=rec(value);const view=reply.ok===true?readWinterEquipment(reply.snapshot):undefined;
   setSnapshot(view);
   if(view?.ownedIds.includes(id))setState('ready');else {setState('error');setMessage('Слот экипировки пока недоступен. Предмет остаётся в коллекции.');}
  },()=>{if(valid){setState('error');setMessage('Не удалось загрузить экипировку. Попробуй позже.');}});
  return()=>{valid=false;};
 },[received,replay,id,readEquipment]);
 async function equip(){
  if(!snapshot||replay||pending.current)return;
  const input=winterEquipmentIntent(snapshot,id,'equip');if(!input)return;
  pending.current=true;setState('saving');setMessage('');
  try{
   const reply=rec(await equipEquipment(input));if(!alive.current)return;
   const view=readWinterEquipment(reply.snapshot);
   if(view)setSnapshot(view);
   const trusted=qa?reply.source==='local-preview':reply.source==='server';
   if(trusted && reply.kind==='accepted' && view?.active[slot]===id){setState('ready');setMessage(qa?'Экипировка сохранена в QA-сценарии.':'Предмет экипирован.');}
   else {setState('error');setMessage('Экипировку не удалось подтвердить. Твой предмет сохранён.');}
  } catch {
   // A lost response can follow a committed write. Re-read; never replay it automatically.
   const fresh=await readEquipment().then(value=>{const reply=rec(value);return reply.ok===true?readWinterEquipment(reply.snapshot):undefined;},()=>undefined);
   if(alive.current){
    if(fresh)setSnapshot(fresh);
    const confirmed=fresh?.active[slot]===id;
    setState(confirmed?'ready':'error');
    setMessage(confirmed?'Предмет экипирован.':'Не удалось подтвердить экипировку. Предмет остаётся в коллекции.');
   }
  } finally{pending.current=false}
 }
 return <div className={styles.receipt} data-testid="individuality-receipt" data-rarity={received?result.rarity:undefined}>
  <CaptainLocker confirmedCosmeticId={id} displayName={result.label} localExample={qa} autoStart onBack={onDone} onSceneCue={event=>{if(event.id==='received')setReceived(true)}}
   resultActions={<div className={styles.receiptBand}>
    <div><strong>{RARITY[result.rarity]}{replay?' · Из истории':''}</strong>
      <p role="status">{replay?'Повтор показа. Без выдачи и изменения экипировки.':message||(equipped?'Предмет экипирован.':state==='wait'?'Проверяем экипировку…':'Можно экипировать прямо здесь.')}</p></div>
    {!replay&&<button type="button" className={styles.gold} disabled={!owned||equipped||state==='saving'} onClick={()=>void equip()}>{equipped?'Экипировано':state==='saving'?'Экипируем…':'Экипировать'}</button>}
    <button type="button" className={styles.ghost} onClick={onDone}>К наградам</button>
   </div>}/>
 </div>;
}
