'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { changeMyChristmasEquipmentAction } from '@/lib/actions/secret-wish-equipment';
import { CHRISTMAS_SLOTS, christmasIdentityAssets, type ChristmasEquipment, type ChristmasSlot } from '@/lib/secret-wish/identity';
import type { WishCollection } from '@/lib/secret-wish/model';

const labels:Record<ChristmasSlot,string>={aura:'Аура',frame:'Рамка аватара',background:'Фон профиля',emblem:'Эмблема'};

export function ChristmasEquipmentPanel({initial}: {initial:{collections:WishCollection[];slots:ChristmasEquipment}}) {
  const [state,setState]=useState(initial);
  const [error,setError]=useState('');
  const [pending,startTransition]=useTransition();
  const router=useRouter();
  if (!state.collections.length) return null;
  function change(slot:ChristmasSlot|'all',collection:WishCollection|null) {
    startTransition(async()=>{
      setError('');
      try {
        const result=await changeMyChristmasEquipmentAction({slot,collection});
        if (!result.ok) {setError(result.message);return;}
        setState(result.snapshot);
        router.refresh();
      } catch {setError('Не удалось изменить экипировку. Повторите попытку.');}
    });
  }
  return <section className="card" aria-label="Эксклюзивные коллекции">
    <h2>Эксклюзивные коллекции</h2>
    {state.collections.map(collection=>{
      const assets=christmasIdentityAssets(collection)!;
      return <fieldset key={collection} disabled={pending}>
        <legend>{assets.label}</legend>
        <button type="button" className="btn btn--sm" disabled={CHRISTMAS_SLOTS.every(slot=>state.slots[slot]===collection)}
          onClick={()=>change('all',collection)}>Экипировать весь комплект</button>
        {CHRISTMAS_SLOTS.map(slot=>{
          const isEquipped=state.slots[slot]===collection;
          return <button type="button" key={slot} className="btn btn--sm" aria-pressed={isEquipped}
            onClick={()=>change(slot,isEquipped?null:collection)}>{labels[slot]} · {isEquipped?'Снять':'Экипировать'}</button>;
        })}
      </fieldset>;
    })}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
