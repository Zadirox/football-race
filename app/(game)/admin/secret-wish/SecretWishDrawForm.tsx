'use client';
import { useState,useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { prepareLateSecretWishDrawAction,prepareSecretWishDrawAction } from '@/lib/actions/secret-wish';

export function SecretWishDrawForm({profiles,late}:{profiles:{id:string;nickname:string}[];late:boolean}){
  const router=useRouter();
  const [selected,setSelected]=useState<string[]>([]);
  const [confirmed,setConfirmed]=useState(false);
  const [message,setMessage]=useState('');
  const [pending,startTransition]=useTransition();
  return <form onSubmit={event=>{
    event.preventDefault();
    if(pending||!confirmed||selected.length<2||selected.length>500)return;
    startTransition(async()=>{
      try {
        const result=await (late?prepareLateSecretWishDrawAction:prepareSecretWishDrawAction)({profileIds:selected});
        if(result.ok)router.refresh();
        else setMessage(result.message);
      } catch {setMessage('Не удалось получить ответ. Обновите страницу и проверьте состояние жеребьёвки.');}
    });
  }}>
    <fieldset disabled={pending}>
      <legend>Участники жеребьёвки</legend>
      {profiles.map(profile=><label key={profile.id} style={{display:'block'}}>
        <input type="checkbox" checked={selected.includes(profile.id)} onChange={event=>{
          setConfirmed(false);
          setSelected(event.target.checked?[...selected,profile.id]:selected.filter(id=>id!==profile.id));
        }}/>{profile.nickname}
      </label>)}
      <label style={{display:'block'}}><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>Подтверждаю список участников. После жеребьёвки он закрепится.</label>
      <button className="btn btn--sm" type="submit" disabled={pending||!confirmed||selected.length<2||selected.length>500}>Зафиксировать жеребьёвку · {selected.length}</button>
      {message&&<p role="alert">{message}</p>}
    </fieldset>
  </form>;
}
