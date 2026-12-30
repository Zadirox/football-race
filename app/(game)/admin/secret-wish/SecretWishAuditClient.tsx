'use client';
import { useMemo,useRef,useState } from 'react';
import { getSecretWishAdminAuditAction,getSecretWishAdminLetterBodyAction } from '@/lib/actions/secret-wish-admin-audit';
import { WISH_CATEGORIES, type WishSlot } from '@/lib/secret-wish/model';
import type { AuditIssue,AuditLetter,AuditStatus,AuditRow,OrganizerIncoming } from '@/lib/secret-wish/admin-audit';
import styles from './audit.module.css';

type Result = Awaited<ReturnType<typeof getSecretWishAdminAuditAction>>;
const statusLabels:Record<AuditStatus,string>={missing:'Не создано',draft:'Черновик',sent:'Отправлено',hidden:'Сюрприз скрыт'};
const rarityLabels:Record<string,string>={common:'Обычная',rare:'Редкая',epic:'Эпическая',legend:'Легендарная',legendary:'Легендарная'};
const issues:Record<AuditIssue,{text:string;critical:boolean}>={
  same_player:{text:'Совпадает футболист в двух письмах. Нужна альтернатива без дубля.',critical:true},
  same_collection:{text:'Выбрана одна и та же коллекция в двух письмах.',critical:true},
  own_invalid_card:{text:'Футболист собственного письма отсутствует в активном клубном каталоге.',critical:true},
  incoming_invalid_card:{text:'Футболист подарка отсутствует в активном клубном каталоге.',critical:true},
  own_already_owned:{text:'Своя карта уже есть: по контракту оформляется существующая карточка.',critical:false},
  incoming_already_owned:{text:'Подаренная карта уже есть: по контракту оформляется существующая карточка.',critical:false},
  no_same_rarity_alternative:{text:'Нет свободной альтернативы такой же редкости на момент снимка. Нужна проверка организатора.',critical:true},
  spectator:{text:'В зафиксированном списке есть профиль со статусом зрителя.',critical:true},
};
function msk(value:string|null){if(!value)return '—';const date=new Date(value);return Number.isNaN(date.getTime())?'—':new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'}).format(date)+' МСК';}
function Badge({status}:{status:AuditStatus}) {return <span className={styles.status} data-status={status}>{statusLabels[status]}</span>;}
function BodyReveal({recipientId,slot}:{recipientId:string;slot:WishSlot}){
  const [body,setBody]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const sequence=useRef(0);
  async function reveal(){const req=++sequence.current;setError('');setBusy(true);try{const result=await getSecretWishAdminLetterBodyAction({recipientId,slot});if(req!==sequence.current)return;if(result.ok)setBody(result.data);else setError(result.message);}catch{if(req===sequence.current)setError('Не удалось получить текст.');}finally{if(req===sequence.current)setBusy(false);}}
  function hide(){++sequence.current;setBody(null);setBusy(false);setError('');}
  return <div className={styles.bodyReveal}>
    {body===null?<button className="btn btn--sm" type="button" disabled={busy} onClick={reveal}>{busy?'Загружаем…':'Показать текст письма'}</button>:<><button className="btn btn--sm" type="button" onClick={hide}>Скрыть текст</button><blockquote className={styles.letterBody}>{body}</blockquote></>}
    {error&&<p role="alert" className={styles.error}>{error}</p>}
  </div>;
}
function Letter({recipientId,slot,letter,organizerIncoming}:{recipientId:string;slot:WishSlot;letter:AuditLetter;organizerIncoming?:OrganizerIncoming}){
  return <div className={styles.letter}>
    <div className={styles.topline}><h4>{slot==='own'?'Своё желание':'Подарок от тайного Санты'}</h4><Badge status={letter.status}/></div>
    {letter.status==='hidden'?<>
      {organizerIncoming&&<p className={styles.category}>{WISH_CATEGORIES[organizerIncoming.category].name}</p>}
      {organizerIncoming?.potentialConflict&&<ul className={styles.issues}><li data-critical="true">Возможен конфликт с собственным желанием.</li></ul>}
      <p className={styles.muted}>Отправитель, футболист, коллекция и текст письма скрыты.</p>
    </>:letter.status==='sent'?<>
      <p className={styles.category}>{letter.category?WISH_CATEGORIES[letter.category]?.name??letter.category:'Категория не указана'}</p>
      {letter.card&&<div className={styles.card}><strong>{letter.card.name}</strong><span>{[letter.card.club,letter.card.rating==null?null:String(letter.card.rating),rarityLabels[letter.card.rarity]??letter.card.rarity].filter(Boolean).join(' · ')}</span></div>}
      {letter.collection&&<p>{letter.collection.toUpperCase()}</p>}
      <p className={styles.muted}>Обновлено: {msk(letter.updatedAt)}</p>
      <BodyReveal recipientId={recipientId} slot={slot}/>
    </>:<p className={styles.muted}>{letter.status==='draft'?'Черновик не считается отправленным. Текст скрыт.':'Нет подтверждённого письма.'}</p>}
  </div>;
}
function Person({row}:{row:AuditRow}){
  return <article className={styles.person} aria-label={`Участник ${row.nickname}`}>
    <header className={styles.topline}><h3>{row.nickname}</h3><span className={styles.outgoing}>Письмо для другого участника: <Badge status={row.outgoingStatus}/></span></header>
    {row.issues.length>0&&<ul className={styles.issues}>{row.issues.map(issue=><li key={issue} data-critical={issues[issue].critical}>{issues[issue].text}</li>)}</ul>}
    {row.sameRarityAlternates!==null&&<p className={styles.muted}>Свободных альтернатив той же редкости на момент снимка: {row.sameRarityAlternates}. Исключены совпавший футболист и уже коллекционируемые игроком карточки.</p>}
    <div className={styles.letters}><Letter recipientId={row.profileId} slot="own" letter={row.own}/><Letter recipientId={row.profileId} slot="incoming" letter={row.incoming} organizerIncoming={row.organizerIncoming}/></div>
  </article>;
}
export default function SecretWishAuditClient({initial}:{initial:Result}){
  const [result,setResult]=useState(initial),[refreshing,setRefreshing]=useState(false),[generation,setGeneration]=useState(0),[filter,setFilter]=useState<'all'|'issues'|'incomplete'>('all');
  async function refresh(){setRefreshing(true);setGeneration(n=>n+1);try{setResult(await getSecretWishAdminAuditAction());}catch{setResult({ok:false,code:'CONFLICT_RETRY',message:'Не удалось обновить сведения.'});}finally{setRefreshing(false);}}
  const rows=useMemo(()=>!result.ok?[]:result.data.rows.filter(row=>filter==='all'||(filter==='issues'&&(row.issues.length>0||row.organizerIncoming?.potentialConflict))||(filter==='incomplete'&&(row.own.status!=='sent'||row.outgoingStatus!=='sent'))),[result,filter]);
  const data=result.ok?result.data:null;
  return <section className={styles.audit}>
    <div className={styles.toolbar}><div><strong>Проверка отправленных писем и выбранных подарков</strong><p className={styles.muted}>Отправители и схема жеребьёвки скрыты. Тексты открываются по одному вручную; черновики не читаются.</p></div><button className="btn" type="button" disabled={refreshing} onClick={refresh}>{refreshing?'Обновляем…':'Обновить'}</button></div>
    {!result.ok?<p role="alert" className={styles.error}>{result.message}</p>:data&&<>
      <div className={styles.metrics}>
        <div><small>Письма отправлены</small><strong>{data.submitted} / {data.expected}</strong><span>{data.rows.length} участников</span></div>
        <div><small>Внимание требуется</small><strong>{data.rows.filter(row=>row.issues.some(i=>issues[i].critical)||row.organizerIncoming?.potentialConflict).length}</strong><span>участников</span></div>
        <div><small>Кампания</small><strong>{data.campaignEnabled&&data.applicationEnabled?'Включена':'Неактивна'}</strong><span>БД: {data.campaignEnabled?'вкл.':'выкл.'}; приложение: {data.applicationEnabled?'вкл.':'выкл.'}</span></div>
      </div>
      <p className={styles.muted}>Жеребьёвка: {data.rosterLockedAt?`зафиксирована ${msk(data.rosterLockedAt)}`:'не зафиксирована'}. Снимок: {msk(data.now)}.</p>
      <nav className={styles.tabs} aria-label="Фильтры аудита">{(['all','issues','incomplete'] as const).map(f=><button type="button" key={f} className="btn btn--sm" aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f==='all'?'Все участники':f==='issues'?'Предупреждения':'Незавершённые'}</button>)}</nav>
      {!refreshing&&rows.length===0&&<p className={styles.muted}>Нет записей по текущему фильтру.</p>}
      {!refreshing&&<div className={styles.people}>{rows.map(row=><Person key={`${generation}:${row.profileId}`} row={row}/>)}</div>}
      {refreshing&&<p role="status">Читаем свежие данные…</p>}
      <p className={styles.muted}>Это диагностический снимок, не подтверждение будущей выдачи. Не меняет письма и игровой баланс.</p>
    </>}
  </section>;
}
