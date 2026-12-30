'use client';

import React, {Suspense, lazy, useCallback, useEffect, useRef, useState} from 'react';
import { WISH_CATEGORIES, WISH_OPEN_AT, WISH_CLOSE_AT, WISH_MIDNIGHT_AT, type WishCategory, type WishCollection, type WishGift, type WishLetter, type WishLetterKind, type WishPlayer, type WishProfile, type WishRewardLine, type WishSelection, type WishSlot, type WishView } from '../../lib/secret-wish/model';
import { CollectionPreview } from './RewardPreviews';
import { SenderEnvelope, WishPostcard } from './WishMemories';
import { confirmedWishGifts, deliveredIncoming } from './wish-memories';
export { exportWishPostcard } from './WishMemories';
import { useSecretWishAudio, jackpotMusicCue } from './secret-wish-audio';
import './secret-wish.css';

const RewardCinema = lazy(() => import('./RewardCinema').then(m=>({default:m.RewardCinema})));
type MaybePromise<T> = T | Promise<T>;
export interface WishClientAdapter {
  read():MaybePromise<WishView>;
  save(kind:WishLetterKind, letter:WishLetter):MaybePromise<WishView>;
  draw():MaybePromise<WishView>;
  claim(slot:WishSlot, selection?:WishSelection):MaybePromise<WishView>;
  reveal():MaybePromise<WishView>;
}
export type SecretWishProps={adapter:WishClientAdapter; refreshKey?:unknown;allowQA?:boolean;onClose?:()=>void;initialPage?:'intro'|'wait'|'gifts'|'archive';};
type Page='intro'|'own'|'other'|'wait'|'premiere'|'gifts'|'archive';
const A='/art/secret-wish/';
const CATEGORIES=Object.keys(WISH_CATEGORIES) as WishCategory[];
const COLLECTIONS:WishCollection[]=['divinity','singularity','rebirth'];
const COLLECTION_NAMES:Record<WishCollection,string>={divinity:'DIVINITY · Божественный свет',singularity:'SINGULARITY · Космическая бездна',rebirth:'REBIRTH · Возрождение феникса'};
const CAT_NUM:Record<WishCategory,string>={icons:'01',jackpot:'02',gold:'03',collection:'04',miracle:'05'};
const CAT_ICONS:Record<WishCategory,string>={icons:'✧',jackpot:'❖',gold:'◈',collection:'✺',miracle:'✷'};
const TAB_NAMES:Record<'own'|'other',string>={own:'Моё желание',other:'Чужое чудо'};
const PHASE_TEXT:Record<WishView['phase'],string>={closed:'Почта скоро откроется',writing:'Почта открыта',waiting:'Почта закрыта · письма в пути',midnight:'Желания исполнены'};
const LETTER_LIMIT=4000;
const EMPTY:WishLetter={category:'miracle',text:'',submitted:false};
const PHRASES=['«Письма отправлены. Чудеса уже в пути, кубокрут!»','«Самое важное письмо — то, которое ждут с теплом».','«Даже один добрый поступок способен изменить целый год».','«У каждого есть право на маленькое чудо».','«Снег уже хранит тайну твоего письма».'];
const nowMono=()=>typeof performance==='undefined'?0:performance.now();
function useEscape(active:boolean,close:()=>void){useEffect(()=>{if(!active)return;const esc=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close()}};window.addEventListener('keydown',esc,true);return()=>window.removeEventListener('keydown',esc,true)},[active,close])}
function fmt(ms:number){const s=Math.max(0,Math.ceil(ms/1000)); return [Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0'));}
function safeMedia(path?:string){return path && /^(\/[^/]|https?:\/\/)/i.test(path)?path:undefined;}
function ProfileMedallion({p,large=false}:{p:WishProfile;large?:boolean}){
  const [avatarFail,setAvatarFail]=useState(false);useEffect(()=>setAvatarFail(false),[p.avatar]);
  return <div className={'sw-profile-medallion'+(large?' sw-profile-large':'')} data-nickname={p.nickname}>
    <div className="sw-profile-art">
      {safeMedia(p.aura)&&<img loading="lazy" className="sw-profile-aura" src={safeMedia(p.aura)} alt=""/>}
      {safeMedia(p.avatar)&&!avatarFail?<img className="sw-profile-avatar" src={safeMedia(p.avatar)} alt={`Аватар ${p.nickname}`} onError={()=>setAvatarFail(true)}/>:<div className="sw-profile-avatar sw-profile-initial" aria-hidden>{p.nickname[0]?.toLocaleUpperCase('ru')||'✦'}</div>}
      {safeMedia(p.frame)&&<img loading="lazy" className="sw-profile-frame" src={safeMedia(p.frame)} alt=""/>}
    </div><span>{p.nickname}</span>{p.aura&&!safeMedia(p.aura)&&<small className="sw-profile-detail">Аура · {p.aura}</small>}{p.frame&&!safeMedia(p.frame)&&<small className="sw-profile-detail">Рамка · {p.frame}</small>}
  </div>;
}
function Seal({sealed=false,index=1}:{sealed?:boolean;index?:number}){
  return <span className={'sw-letter-seal'+(sealed?' sw-sealed':'')} aria-hidden><span>✦</span><small>{index===1?'I':'II'}</small></span>;
}
function LetterTile({view,kind,onOpen}:{view:WishView;kind:WishLetterKind;onOpen:()=>void}){
  const letter=view.letters[kind];
  return <button type="button" className={'sw-letter-tile'+(letter?.submitted?' sw-letter-tile-sent':'')} onClick={onOpen} data-testid={`wish-letter-${kind}`}>
    <div className="sw-envelope-graphic"><span className="sw-envelope-flap"/><Seal sealed={!!letter?.submitted} index={kind==='own'?1:2}/></div>
    <div><small>ПИСЬМО {kind==='own'?'01':'02'}</small><strong>{TAB_NAMES[kind]}</strong><span>{letter?.submitted?'Запечатано и отправлено':letter?'Черновик сохранён':'Ждёт твоих слов'}</span></div><b aria-hidden>→</b>
  </button>;
}
function Countdown({target,now,label}:{target:number;now:number;label:string}){
  const parts=fmt(target-now);
  return <div className="sw-clock" aria-label={label}><div className="sw-clock-label">{label} <small>ПО МОСКОВСКОМУ ВРЕМЕНИ</small></div>
  <div className="sw-clock-parts">{parts.map((n,i)=><div key={i}><strong data-testid={`wish-clock-${i}`}>{n}</strong><span>{['ДНЕЙ','ЧАСОВ','МИНУТ','СЕКУНД'][i]}</span></div>)}</div></div>;
}
function Schedule(){return <div className="sw-schedule"><span><i/>29 дек <b>00:00</b><small>Почта открыта</small></span><span><i/>31 дек <b>18:00</b><small>Последнее письмо</small></span><span><i/>1 янв <b>00:00</b><small>Исполнение желаний</small></span></div>;}
function Snow({light=false}:{light?:boolean}){return <div aria-hidden className={'sw-snow'+(light?' sw-snow-warm':'')}>{Array.from({length:24},(_,i)=><i key={i} style={{'--sw-x':`${(i*53+7)%100}%`,'--sw-drift':`${(i%2===0?1:-1)*(12+i%7*9)}px`,'--sw-delay':`-${(i*7)%21}s`,'--sw-speed':`${12+(i*3)%15}s`,'--sw-size':`${2+i%4}px`} as React.CSSProperties}/>)}</div>;}
function PlayerChooser({players,value,onChange,disabled=false,exclude=[],owned=[]}:{players:WishPlayer[];value?:string;onChange:(id:string)=>void;disabled?:boolean;exclude?:string[];owned?:string[]}){
  const [query,setQuery]=useState('');
  const available=players.filter(p=>!exclude.includes(p.id));
  const filtered=available.filter(p=>`${p.name} ${p.club} ${p.position}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0,80);
  const selected=available.find(p=>p.id===value);
  return <section className="sw-player-select">
    <div className="sw-input-heading"><strong>Выбери футболиста</strong><small>Характеристики и редкость сохраняются</small></div>
    {selected&&<p className="sw-selection-info" data-testid="wish-player-selected">✧ {selected.name}{owned.includes(selected.id)?' · памятное оформление существующей карточки':''}</p>}
    <label className="sw-search"><span aria-hidden>⌕</span><input placeholder="Имя, клуб или позиция" value={query} onChange={e=>setQuery(e.target.value)} disabled={disabled} data-testid="wish-player-search"/></label>
    <div className="sw-player-grid">{filtered.map(p=><button type="button" key={p.id} onClick={()=>onChange(p.id)} className={'sw-player-choice'+(p.id===value?' sw-choice-selected':'')} aria-pressed={p.id===value} disabled={disabled} data-testid={`wish-player-${p.id}`}>
      <span className="sw-player-photo">{safeMedia(p.portrait)?<img src={safeMedia(p.portrait)} loading="lazy" alt=""/>:<span aria-hidden>⚽</span>}<b>{p.rating}</b></span><span className="sw-player-info"><strong>{p.name}</strong><small>{p.club} · {p.position}</small>{owned.includes(p.id)&&<em>Есть в коллекции</em>}</span><span className="sw-player-check">{p.id===value?'✓':'○'}</span>
    </button>)}</div>
    {!filtered.length&&<p className="sw-help">Нет подходящих футболистов. Попробуй другое имя или клуб.</p>}
    {filtered.length===80&&available.length>80&&<p className="sw-help">Показано первые 80 вариантов. Используй поиск, чтобы найти других.</p>}
  </section>;
}
function CollectionChooser({value,onChange,p,disabled=false,exclude=[]}:{value?:WishCollection;onChange:(c:WishCollection)=>void;p:WishProfile;disabled?:boolean;exclude?:WishCollection[]}){
  return <section className="sw-collection-select"><div className="sw-input-heading"><strong>Воплоти свою легенду</strong><small>Аура · рамка · фон · эмблема</small></div><div className="sw-sets">{COLLECTIONS.map(c=><button type="button" key={c} className={'sw-set-choice'+(c===value?' sw-choice-selected':'')} onClick={()=>onChange(c)} aria-pressed={value===c} disabled={disabled||exclude.includes(c)} data-testid={`wish-collection-${c}`}>
  <CollectionPreview collection={c} nickname={p.nickname} avatar={safeMedia(p.avatar)} compact/><span>{COLLECTION_NAMES[c]}</span>{exclude.includes(c)&&<small>Уже получена</small>}</button>)}</div></section>;
}
function LetterEditor({kind,view,onSave,busy,onReveal,play}:{kind:WishLetterKind;view:WishView;onSave:(kind:WishLetterKind,letter:WishLetter)=>Promise<boolean>;busy:boolean;onReveal:()=>void;play:(cue:'paper'|'seal')=>void}){
  const stored=view.letters[kind]; const [draft,setDraft]=useState<WishLetter>(stored||EMPTY);const [hasCategory,setHasCategory]=useState(!!stored);
  const [confirm,setConfirm]=useState(false);useEscape(confirm,()=>setConfirm(false));const [invalid,setInvalid]=useState(false);const [localSaved,setLocalSaved]=useState(false);
  const fingerprint=JSON.stringify(stored);
  useEffect(()=>{setDraft(stored||EMPTY);setHasCategory(!!stored);setConfirm(false);setInvalid(false);},[fingerprint]);
  const recipient=kind==='own'?view.profile:view.recipient;const editable=view.phase==='writing';useEffect(()=>{if(!editable)setConfirm(false)},[editable]);
  const pick=(category:WishCategory)=>{setHasCategory(true);setDraft(d=>({...d,category,playerId:d.category===category?d.playerId:undefined,collection:d.category===category?d.collection:undefined,submitted:false}));setLocalSaved(false);play('paper');};
  const valid=hasCategory&&!!draft.text.trim() && (draft.category!=='icons'||!!draft.playerId) && (draft.category!=='collection'||!!draft.collection);
  const hasChanges=JSON.stringify({...draft,submitted:!!stored?.submitted})!==JSON.stringify(stored);
  const saveDraft=async()=>{if(stored?.submitted)return;if(!hasCategory){setInvalid(true);return;}if(await onSave(kind,{...draft,submitted:false})){setLocalSaved(true);play('paper');}};
  const send=async()=>{if(!valid){setInvalid(true);setConfirm(false);return;}if(await onSave(kind,{...draft,submitted:true})){setConfirm(false);setLocalSaved(false);play('seal');}};
  return <div className="sw-letter-layout">
    <section className="sw-letter-side"><div className="sw-eyebrow">ПИСЬМО {kind==='own'?'01':'02'} / 02</div><h2>{TAB_NAMES[kind]}<span>.</span></h2>
      <p>{kind==='own'?'«Кубокрут, сегодня у нас особенная почта. Два письма — одно большое чудо!»':'Пусть у другого участника тоже исполнится настоящее новогоднее чудо.'}</p>
      <div className="sw-address">
        <small>{kind==='own'?'ПИСЬМО АДРЕСОВАНО':'ТВОЙ ТАЙНЫЙ АДРЕСАТ'}</small>
        {kind==='own'?<><div className="sw-santa-icon">✴</div><strong>Деду Морозу</strong><span>Волшебная почта · Северный полюс</span></>:recipient?<ProfileMedallion p={recipient} large/>:<button className="sw-btn sw-btn-gold" data-testid="wish-recipient-reveal" onClick={onReveal} disabled={busy||!editable}>Узнать, кому дарю</button>}
      </div>
      <div className="sw-letter-status"><Seal sealed={!!stored?.submitted} index={kind==='own'?1:2}/><span><small>СТАТУС ПИСЬМА</small><strong>{stored?.submitted?'Отправлено':stored?'Черновик':'Ещё не написано'}</strong></span></div>
      <p className="sw-help">Выбор подарка определяет награду, а слова в письме останутся личным поздравлением. Ты ничего не тратишь из своих ресурсов.</p>
    </section>
    <section className="sw-letter-work">
      {!recipient&&kind==='other'?<div className="sw-pending-recipient"><span>✧</span><h2>Сначала открой тайного адресата</h2><p>Судьба уже выбрала участника, которому ты подаришь чудо. Жеребьёвка сохраняется, даже если ты вернёшься позже.</p><button className="sw-btn sw-btn-gold" onClick={onReveal} disabled={busy||!editable}>Приоткрыть конверт</button></div>:<>
      <div className="sw-input-heading"><strong>1. Выбери желание</strong><small>Пять разных путей к одному чуду</small></div>
      <div className="sw-category-grid" role="group" aria-label="Категории подарков">{CATEGORIES.map(c=><button type="button" key={c} className={'sw-category'+(hasCategory&&draft.category===c?' sw-choice-selected':'')} style={{'--sw-cat-image':`url("${A}${c}.webp")`} as React.CSSProperties} onClick={()=>pick(c)} aria-pressed={hasCategory&&draft.category===c} disabled={!editable||busy} data-testid={`wish-category-${c}`}><small>{CAT_NUM[c]}</small><span className="sw-cat-icon"><img loading="lazy" src={A+c+'-icon.webp'} alt=""/></span><div><span>{WISH_CATEGORIES[c].subtitle}</span><strong>{WISH_CATEGORIES[c].name}</strong></div><b>{hasCategory&&draft.category===c?'✓':'+'}</b></button>)}</div>
      <div className="sw-category-description"><span>{CAT_ICONS[draft.category]}</span><p>{hasCategory?WISH_CATEGORIES[draft.category].description:'Выбери одно из пяти желаний.'}</p></div>
      {draft.category==='icons'&&<PlayerChooser players={view.players} value={draft.playerId} disabled={!editable||busy} owned={recipient?.ownedPlayerIds} onChange={playerId=>{setDraft(d=>({...d,playerId,submitted:false}));setLocalSaved(false);}}/>}
      {draft.category==='collection'&&recipient&&<CollectionChooser p={recipient} value={draft.collection} disabled={!editable||busy} exclude={recipient.collections} onChange={collection=>{setDraft(d=>({...d,collection,submitted:false}));setLocalSaved(false);}}/>}
      <div className="sw-input-heading"><strong>2. Напиши письмо</strong><small>От чистого сердца</small></div>
      <div className="sw-parchment"><div className="sw-paper-top"><span>✦</span><b>ВОЛШЕБНАЯ ПОЧТА</b><span>2027</span></div>
      <label className="sw-paper-greeting" htmlFor={`wish-letter-${kind}`}>{kind==='own'?'Дорогой Дед Мороз,':`Дорогой участник ${recipient?.nickname||''},`}</label>
      <textarea id={`wish-letter-${kind}`} data-testid="wish-letter-text" value={draft.text} onChange={e=>{setDraft(d=>({...d,text:e.target.value,submitted:false}));setLocalSaved(false);}} placeholder={kind==='own'?'В эту новогоднюю ночь я мечтаю о…':'Пусть в новом году…'} maxLength={LETTER_LIMIT} rows={6} disabled={!editable||busy}/>
      <div className="sw-paper-bottom"><span>С теплом в сердце</span><span>{draft.text.length} / {LETTER_LIMIT}</span></div></div>
      {invalid&&!valid&&<p className="sw-alert" role="alert">Заполни письмо и выбери обязательные параметры подарка.</p>}
      {!editable?<p className="sw-help">Почта закрыта. Письмо больше нельзя изменять.</p>:<div className="sw-letter-actions">
      <button className="sw-btn sw-btn-secondary" data-testid="wish-letter-save" type="button" disabled={busy||!!stored?.submitted||(!hasChanges&&!!stored)} onClick={saveDraft}>Сохранить черновик</button>
      <button className="sw-btn sw-btn-gold" data-testid="wish-letter-submit" type="button" disabled={busy} onClick={()=>{if(!valid){setInvalid(true);return;}setConfirm(true);play('paper');}}>Запечатать и отправить <span>✦</span></button>
      </div>}
      {localSaved&&<p className="sw-success" role="status">Черновик сохранён. Ты сможешь вернуться к нему.</p>}
      {stored?.submitted&&<p className="sw-success" role="status">Письмо отправлено. {editable?'До 18:00 МСК 31 декабря его ещё можно изменить и отправить заново. До повторного подтверждения прежнее письмо остаётся в силе.':''}</p>}
      </>}
    </section>
    {confirm&&<div className="sw-dialog-backdrop"><section className="sw-dialog" role="dialog" aria-modal="true" aria-label="Подтверждение отправки"><Seal sealed index={kind==='own'?1:2}/><h3>Запечатать письмо?</h3><p>Желание: <b>{WISH_CATEGORIES[draft.category].name}</b>. До закрытия почты разрешено редактировать письмо.</p><div className="sw-dialog-actions"><button className="sw-btn sw-btn-secondary" onClick={()=>setConfirm(false)}>Продолжить писать</button><button type="button" data-testid="wish-letter-confirm" className="sw-btn sw-btn-gold" onClick={send} disabled={busy}>Отправить</button></div></section></div>}
  </div>;
}
function rewardName(r:WishRewardLine,players:WishPlayer[]){const athlete=r.playerId?players.find(p=>p.id===r.playerId):undefined;return athlete&&r.kind==='icon'?`CHRISTMAS ICONS · ${athlete.name}`:athlete&&r.kind==='player'&&!r.label.includes(athlete.name)?`${r.label} · ${athlete.name}`:r.label;}
function rewardSummary(g:WishGift,players:WishPlayer[]){const counts=new Map<string,number>();for(const r of g.rewards){const name=rewardName(r,players);counts.set(name,(counts.get(name)||0)+r.amount);}return Array.from(counts,([name,amount])=>`${name} ×${amount}`);}
function GiftLabel({gift}:{gift:WishGift}){return <span>{gift.slot==='own'?'Исполнение твоего желания':'Тебе от Тайного Деда Мороза'}</span>;}
function GiftCards({view,busy,onOpen,onSelect}: {view:WishView;busy:boolean;onOpen:(gift:WishGift)=>void;onSelect:(gift:WishGift,selection:WishSelection)=>void}){
  const [select,setSelect]=useState<WishGift|null>(null);useEscape(!!select,()=>setSelect(null));const [selection,setSelection]=useState<WishSelection>({});
  const otherOpened=view.gifts.find(g=>g.opened&&g.slot!==select?.slot);
  const excludePlayers=otherOpened?.playerId?[otherOpened.playerId]:[];
  const excludeCollections=Array.from(new Set([...(view.profile.collections||[]),...(otherOpened?.collection?[otherOpened.collection]:[])]));
  // Use fresh server projection so a stale dialog cannot keep an invalid candidate after refresh.
  const currentSelect=select?view.gifts.find(g=>g.slot===select.slot)??select:null;
  const eligible=currentSelect?.eligiblePlayerIds;
  const selectedValid=currentSelect?.needsPlayer?!currentSelect.selectionBlocked&&!!selection.playerId&&(eligible===undefined||eligible.includes(selection.playerId)):currentSelect?.needsCollection?!!selection.collection:true;
  return <div className="sw-gifts-grid">{(['own','incoming'] as WishSlot[]).map(slot=>{
    const gift=view.gifts.find(g=>g.slot===slot);
    return gift?<article className={'sw-gift sw-gift-'+slot+(gift.opened?' sw-gift-open':'')} key={gift.id} style={{'--sw-gift-cover':`url("${A}${gift.opened?gift.category:'midnight'}.webp")`} as React.CSSProperties}>
      <div className="sw-gift-top"><span className="sw-eyebrow">ПОДАРОК {slot==='own'?'I':'II'}</span><span className="sw-chip">{gift.opened?'ПОЛУЧЕН':gift.deliveryPending?'ОЖИДАЕТ ВЫДАЧИ':'ЗАПЕЧАТАН'}</span></div>
      <div className="sw-gift-object"><span className="sw-gift-halo"/><img src={A+'jackpot-icon.webp'} loading="lazy" decoding="async" alt=""/></div>
      <div className="sw-gift-copy"><h3><GiftLabel gift={gift}/></h3><p>{gift.opened?WISH_CATEGORIES[gift.category].name:slot==='own'?'Внутри ждёт твоя новогодняя мечта.':'Кто-то подготовил для тебя настоящее чудо.'}</p>
      {gift.opened&&<div className="sw-gift-results">{rewardSummary(gift,view.players).map((label,i)=><span key={i}>{label}</span>)}</div>}
      <button type="button" data-testid={`wish-gift-${slot}`} className="sw-btn sw-btn-gold" disabled={busy} onClick={()=>{if(!gift.opened&&(gift.needsPlayer||gift.needsCollection)){setSelection({});setSelect(gift);}else onOpen(gift);}}>{gift.opened?'Пересмотреть сцену':gift.deliveryPending?'Повторить получение':'Открыть подарок'} <span>✦</span></button></div>
    </article>:<article className="sw-gift sw-gift-empty" key={slot}><div className="sw-gift-top"><span className="sw-eyebrow">ПОДАРОК {slot==='own'?'I':'II'}</span></div><span className="sw-empty-seal">✧</span><h3>{slot==='own'?'Собственное желание не отправлено':'Подарок пока недоступен'}</h3><p>{slot==='own'?'Почта не создаёт желания без твоего письма.':'Уточни статус в волшебной почте.'}</p></article>;
  })}
  {select&&<div className="sw-dialog-backdrop"><section role="dialog" aria-modal="true" className="sw-dialog sw-dialog-selection"><h3>Выбери своё чудо</h3><p>Повторные подарки не должны создавать бесполезные дубликаты.</p>
    {currentSelect?.needsPlayer&&currentSelect.replacementRarity&&<p className="sw-selection-info">Твой первоначальный футболист сохранён за другим подарком. Выбери нового футболиста той же редкости.</p>}
    {currentSelect?.selectionBlocked&&<p className="sw-help" role="status">Подходящих футболистов пока нет. Право на подарок сохраняется. Обратись к организатору.</p>}
    {currentSelect?.needsPlayer&&!currentSelect.selectionBlocked&&<PlayerChooser players={eligible===undefined?view.players:view.players.filter(p=>eligible.includes(p.id))} exclude={excludePlayers} owned={view.profile.ownedPlayerIds} value={selection.playerId} onChange={playerId=>setSelection(s=>({...s,playerId}))}/>}
    {select.needsCollection&&<CollectionChooser p={view.profile} exclude={excludeCollections} value={selection.collection} onChange={collection=>setSelection(s=>({...s,collection}))}/>}
    <div className="sw-dialog-actions"><button className="sw-btn sw-btn-secondary" onClick={()=>setSelect(null)}>Позже</button><button className="sw-btn sw-btn-gold" data-testid="wish-gift-select-confirm" disabled={busy||!selectedValid} onClick={()=>{if(currentSelect&&!currentSelect.opened&&!currentSelect.deliveryPending)onSelect(currentSelect,selection);setSelect(null);}}>Подтвердить выбор</button></div></section></div>}
  </div>;
}
function ArchivePanel({view,onReplay,onSaved,onReveal,busy}:{view:WishView;onReplay:(gift:WishGift)=>void;onSaved:()=>void;onReveal:()=>void;busy:boolean}){
  const received=deliveredIncoming(view);const opened=confirmedWishGifts(view);
  return <section className="sw-archive"><div className="sw-archive-hero"><div className="sw-eyebrow">АРХИВ ВОСПОМИНАНИЙ · 2027</div><h2>Моё новогоднее чудо<span>.</span></h2><p>Письма, которые остаются с тобой. Кадры, которые хочется пересмотреть.</p><ProfileMedallion p={view.profile} large/></div>
    <div className="sw-archive-letters">
      <article className="sw-archive-paper"><span>МОЁ ПИСЬМО</span><h3>Деду Морозу</h3>{view.letters.own?.submitted?<p>{view.letters.own.text}</p>:<p className="sw-help">Отправленного письма нет.</p>}</article>
      {!received&&<article className="sw-archive-paper"><span>ЧУЖОЕ ЧУДО</span><h3>Тайный отправитель</h3><p className="sw-help">Конверт появится после подтверждённого получения подарка.</p></article>}
      {received&&<SenderEnvelope view={view} busy={busy} onReveal={onReveal} archive renderProfile={p=><ProfileMedallion p={p}/>}/>}
    </div>
    <div className="sw-archive-gifts">{opened.map(g=><article key={g.id}><img loading="lazy" src={A+g.category+'.webp'} alt=""/><div><small>{g.slot==='own'?'МОЁ ЖЕЛАНИЕ':'ЧУЖОЕ ЧУДО'}</small><strong>{WISH_CATEGORIES[g.category].name}</strong><p>{rewardSummary(g,view.players).join(' · ')}</p><button className="sw-btn sw-btn-secondary" onClick={()=>onReplay(g)}>Пересмотреть</button></div></article>)}</div>
    {!!opened.length&&<WishPostcard view={view} busy={busy} onSaved={onSaved}/>}
    {!opened.length&&<p className="sw-help">Архив наполнится после открытия праздничных подарков.</p>}
  </section>;
}
function Premiere({onComplete,reduced,play,giftCount}:{onComplete:()=>void;reduced:boolean;giftCount:number;play:(cue:'chimes'|'fireworks'|'voice-midnight'|'finale')=>void}){
  const [act,setAct]=useState(0);const [count,setCount]=useState(3);
  const advance=()=>setAct(a=>Math.min(a+1,2));
  useEffect(()=>{if(reduced)return;if(act===0){const t=setInterval(()=>setCount(n=>Math.max(0,n-1)),1000);return ()=>clearInterval(t);}},[act,reduced]);
  useEffect(()=>{if(!reduced&&act===0&&count===0)setAct(1);},[count,act,reduced]);
  useEffect(()=>{if(act===1){play('chimes');const t=setTimeout(()=>play('fireworks'),1000);const v=setTimeout(()=>play('voice-midnight'),2000);return()=>{clearTimeout(t);clearTimeout(v);};}if(act===2)play('finale');},[act]); // one cue per act
  return <section className={'sw-premiere sw-premiere-act-'+act} data-testid="wish-premiere"><Snow light/>
    <div className="sw-premiere-scene" aria-hidden/><span className="sw-cinematic-edge sw-edge-top"/><span className="sw-cinematic-edge sw-edge-bottom"/>
    <div className="sw-premiere-acts"><span className={act===0?'active':''}>I · ПОСЛЕДНИЕ СЕКУНДЫ</span><span className={act===1?'active':''}>II · ЧУДО</span><span className={act===2?'active':''}>III · ПОДАРКИ</span></div>
    <div className="sw-premiere-title"><span>THE NIGHT OF MIRACLES · 01.01.2027</span>
      {act===0?<><div className="sw-clock-face">{reduced?'00:00':count||'00:00'}</div><h2>Город затаил дыхание</h2><p>Последние мгновения уходящего года. Твои письма уже в пути.</p></>:act===1?<><div className="sw-fireworks" aria-hidden>{Array.from({length:12},(_,i)=><i key={i} style={{'--i':i} as React.CSSProperties}/>)}</div><h2>С Новым 2027 годом!</h2><p>«С Новым годом, кубокрут! Пусть в две тысячи двадцать седьмом сбываются самые смелые мечты!»</p></>:<><div className="sw-premiere-boxes">{Array.from({length:Math.min(2,giftCount)},(_,i)=><img key={i} src={A+'jackpot-icon.webp'} alt=""/>)}</div><h2>{giftCount?'Пора открыть чудо':'Пусть новый год будет светлым'}</h2><p>{giftCount===2?'Одно письмо для себя. Другое — от человека, чьё имя пока скрыто.':giftCount===1?'Для тебя уже приготовлен один праздничный подарок.':'Твои воспоминания о празднике останутся с тобой.'}</p></>}
    </div>
    <footer><button data-testid="wish-cinema-skip" className="sw-btn sw-btn-secondary" onClick={onComplete}>Пропустить сцену</button><button data-testid="wish-premiere-next" className="sw-btn sw-btn-gold" onClick={act===2?onComplete:advance}>{act===2?'К своим подаркам':'Продолжить'} →</button></footer>
  </section>;
}
export function SecretWish({adapter,refreshKey,onClose,initialPage='intro'}:SecretWishProps){
  const [view,setView]=useState<WishView|null>(null);const [page,setPage]=useState<Page>(initialPage);const [pending,setPending]=useState(false);const [error,setError]=useState('');const [localTime,setLocalTime]=useState(0);const [cinema,setCinema]=useState<WishGift|null>(null);const [reduced,setReduced]=useState(false);const [quote,setQuote]=useState(0);const [revealAnim,setRevealAnim]=useState(false);const [recipientScene,setRecipientScene]=useState(false);useEscape(recipientScene,()=>setRecipientScene(false));
  const alive=useRef(true);const busy=useRef(false);const seq=useRef(0);const anchor=useRef({server:0,mono:0});const lastProfile=useRef('');const boundary=useRef({key:'',at:0});
  const postOfficeAudio=!!view&&view.phase!=='midnight'&&!cinema&&!recipientScene&&(['intro','own','other','wait'] as Page[]).includes(page);
  const sound=useSecretWishAudio(true,postOfficeAudio);
  useEffect(()=>{if(!cinema||reduced)return;if(cinema.category==='icons')sound.prepareCue('transfer');else if(cinema.category==='jackpot')sound.prepareCue(jackpotMusicCue(cinema.rewards.length));},[cinema?.category,cinema?.rewards.length,reduced,sound.prepareCue]);
  useEffect(()=>{alive.current=true;const m=window.matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setReduced(m.matches);update();m.addEventListener?.('change',update);return()=>{alive.current=false;m.removeEventListener?.('change',update);seq.current++};},[]);
  const apply=useCallback((v:WishView)=>{if(lastProfile.current&&lastProfile.current!==v.profile.id){setPage(initialPage);setCinema(null);setRevealAnim(false);setRecipientScene(false);}lastProfile.current=v.profile.id;if(v.now<anchor.current.server)boundary.current={key:'',at:0};anchor.current={server:v.now,mono:nowMono()};setLocalTime(v.now);setView(v);},[initialPage]);
  const read=useCallback(async()=>{if(busy.current)return;const token=++seq.current;try{const v=await adapter.read();if(alive.current&&token===seq.current){apply(v);setError('');}}catch(e){if(alive.current&&token===seq.current)setError(e instanceof Error?e.message:'Не удалось связаться с волшебной почтой.');}},[adapter,apply]);
  useEffect(()=>{void read();},[read,refreshKey]);
  useEffect(()=>{if(!view)return;const t=window.setInterval(()=>{const time=anchor.current.server+Math.max(0,nowMono()-anchor.current.mono);setLocalTime(time);const limit=view.phase==='closed'?WISH_OPEN_AT:view.phase==='writing'?WISH_CLOSE_AT:view.phase==='waiting'?WISH_MIDNIGHT_AT:Infinity;const key=`${view.phase}:${limit}`;if(time>=limit&&!busy.current&&(boundary.current.key!==key||nowMono()-boundary.current.at>=5000)){boundary.current={key,at:nowMono()};void read();}},1000);return()=>clearInterval(t);},[view?.phase,view?.now,read]);
  useEffect(()=>{const f=()=>{if(document.visibilityState==='visible'&&!busy.current)void read();};document.addEventListener('visibilitychange',f);window.addEventListener('online',f);return()=>{document.removeEventListener('visibilitychange',f);window.removeEventListener('online',f)}},[read]);
  const run=async(action:()=>MaybePromise<WishView>,after?:(v:WishView)=>void):Promise<boolean>=>{if(busy.current)return false;busy.current=true;setPending(true);setError('');const token=++seq.current;try{const v=await action();if(!alive.current||token!==seq.current)return false;apply(v);after?.(v);return true;}catch(e){if(alive.current&&token===seq.current){setError(e instanceof Error?e.message:'Не удалось завершить действие. Проверь соединение и повтори.');try{const recovered=await adapter.read();if(alive.current&&token===seq.current)apply(recovered);}catch{/* Offline; keep current safe state and retry control. */}}return false;}finally{busy.current=false;if(alive.current)setPending(false);}};
  const go=(next:Page)=>{setCinema(null);setPage(next);setRecipientScene(false);sound.play('transition');};
  const enter=()=>{sound.start();sound.play(view?.phase==='writing'?'voice-post':'transition');/* ART-12.6+ shell owns the once-per-profile New Year show; the gift premiere is manual only. */go(view?.phase==='midnight'?'gifts':view?.phase==='waiting'||view?.phase==='closed'?'wait':'own');};
  const draw=()=>void run(()=>adapter.draw(),()=>{setRecipientScene(true);sound.play('recipient');});
  const save=async(kind:WishLetterKind,letter:WishLetter)=>run(()=>adapter.save(kind,letter));
  const claim=(gift:WishGift,selection?:WishSelection)=>{if(gift.opened){setCinema(gift);return;}void run(()=>adapter.claim(gift.slot,selection),v=>{const g=v.gifts.find(x=>x.id===gift.id)||v.gifts.find(x=>x.slot===gift.slot);if(g?.opened){setCinema(g);sound.play('transition');}});};
  const reveal=()=>{if(!view||!deliveredIncoming(view)||view.senderRevealed||deliveredIncoming(view)?.fallback)return;void run(()=>adapter.reveal(),v=>{if(v.senderRevealed&&v.sender){sound.play('sender');setRevealAnim(true);}});};
  const close=()=>{sound.stop();onClose?.();};
  const startPremiere=()=>{sound.start();setPage('premiere');};
  const recipient= view?.recipient;
  const sent=(view?.letters.own?.submitted?1:0)+(view?.letters.other?.submitted?1:0);
  const visibleQuote=sent===2?quote:quote===0?1:quote;
  const waitingTarget=view?.phase==='closed'?WISH_OPEN_AT:view?.phase==='writing'?WISH_CLOSE_AT:WISH_MIDNIGHT_AT;
  const waitingLabel=view?.phase==='closed'?'До открытия почты':view?.phase==='writing'?'До закрытия приёма писем':'До наступления Нового года';
  const incoming=view?deliveredIncoming(view):undefined;
  const openedCount=view?confirmedWishGifts(view).length:0;
  const allOpened=!!view&&view.gifts.length>0&&openedCount===view.gifts.length;
  const nav=[['own','Моё желание'],['other','Чужое чудо'],['wait','Зал ожидания'],['gifts','Подарки'],['archive','Архив']] as const;
  if(!view)return <section className="sw-root sw-load"><span className="sw-eyebrow">FOOTBALLRACE · SECRET WISH</span><h2>{error?'Почта не отвечает':'Волшебная почта пробуждается'}</h2><p role={error?'alert':'status'}>{error||'Готовим твоё письмо…'}</p><button className="sw-btn sw-btn-secondary" onClick={read}>Повторить</button>{onClose&&<button className="sw-btn sw-btn-secondary" onClick={close}>Закрыть</button>}</section>;
  return <section className="sw-root" data-testid="secret-wish" data-phase={view.phase} data-page={page}>
    <header className="sw-header">
      <button type="button" className="sw-brand" onClick={()=>go('intro')}><span className="sw-brand-mark" aria-hidden>✦</span><span><strong>ВОЛШЕБНАЯ ПОЧТА</strong><small>FOOTBALLRACE · НОЧЬ ЧУДЕС</small></span></button>
      <div className="sw-header-controls"><span className="sw-status" data-testid="wish-status"><i/>{PHASE_TEXT[view.phase]}</span>{view.demo&&<span className="sw-demo-badge">ДЕМО</span>}
        <button type="button" className="sw-icon-btn" title={sound.muted?'Включить звук':'Выключить звук'} aria-label={sound.muted?'Включить звук':'Выключить звук'} aria-pressed={sound.muted} onClick={()=>sound.setMuted(!sound.muted)}>{sound.muted?'♫̸':'♫'}</button>
        <input type="range" min={0} max={1} step={.05} value={sound.volume} aria-label="Громкость волшебной почты" onChange={e=>sound.setVolume(Number(e.target.value))} className="sw-volume"/>
        {onClose&&<button type="button" className="sw-icon-btn" onClick={close} aria-label="Закрыть событие">×</button>}
      </div>
    </header>
    {page!=='intro'&&page!=='premiere'&&!cinema&&<nav className="sw-nav" aria-label="Разделы волшебной почты">{nav.map(([key,label])=><button type="button" key={key} className={page===key?'sw-nav-active':''} data-testid={`wish-tab-${key}`} aria-current={page===key?'page':undefined} onClick={()=>go(key)} disabled={key==='gifts'&&view.phase!=='midnight'}>{label}{(key==='own'||key==='other')&&view.letters[key]?.submitted&&<span>✓</span>}{key==='gifts'&&view.phase==='midnight'&&<span>{openedCount}/{view.gifts.length}</span>}</button>)}</nav>}
    {error&&<div className="sw-error" role="alert"><span>{error}</span><button type="button" className="sw-btn sw-btn-secondary" onClick={read}>Обновить статус</button><button className="sw-icon-btn" onClick={()=>setError('')} aria-label="Закрыть сообщение">×</button></div>}
    {cinema?<Suspense fallback={<div className="sw-cinema-loading"><span>✦</span><h2>Готовим праздничную сцену…</h2><button className="sw-btn sw-btn-secondary" onClick={()=>{setCinema(null);setPage('gifts');}}>К подаркам</button></div>}><RewardCinema gift={cinema} players={view.players} nickname={view.profile.nickname} avatar={safeMedia(view.profile.avatar)} reducedMotion={reduced} onCue={sound.play} onCancelCue={sound.cancelCue} readCueTime={sound.getCueTime} onComplete={()=>{setCinema(null);setPage('gifts');if(view.gifts.every(g=>g.opened))sound.play('finale');}}/></Suspense>:
    page==='intro'?<section className="sw-hero">
      <Snow light/><div className="sw-hero-main"><div className="sw-eyebrow sw-hero-eyebrow"><span>✦</span> ЗИМНЯЯ СТОЛИЦА · 29 ДЕКАБРЯ — 1 ЯНВАРЯ</div><h1>Два письма.<br/><em>Одно чудо.</em></h1><p>В заснеженном сердце FootballRace открывается волшебная почта. Напиши своё желание и подари чудо тому, кого выбрала судьба.</p>
      <div className="sw-hero-cta"><button className="sw-btn sw-btn-gold" data-testid="wish-post-enter" onClick={enter} disabled={!view.enabled}>Войти в волшебную почту <span>✦</span></button>{view.phase==='midnight'&&<button className="sw-btn sw-btn-secondary" data-testid="wish-midnight" onClick={startPremiere}>Премьера Нового года</button>}</div>
      <div className="sw-hero-detail"><span>✉</span><div><strong>{sent} / 2 письма отправлено</strong><small>Секрет твоего отправителя защищён</small></div></div></div>
      <aside className="sw-hero-aside"><div className="sw-hero-stamp"><span>01</span><Seal sealed/><small>ЯНВАРЯ 2027</small></div>{view.phase!=='midnight'&&<Countdown now={localTime} target={waitingTarget} label={waitingLabel}/>}<Schedule/></aside>
    </section>:page==='own'||page==='other'?<LetterEditor key={view.profile.id+':'+page} kind={page} view={view} onSave={save} busy={pending} onReveal={draw} play={sound.play}/>:
    page==='wait'?<section className="sw-wait">
      <Snow light/><div className="sw-wait-header"><div className="sw-eyebrow">ЗАЛ ОЖИДАНИЯ · НОЧЬ ЧУДЕС</div><h2>Письма отправляются<br/><em>навстречу звёздам.</em></h2><p>Волшебство уже началось. Осталось дождаться курантов, чтобы узнать, что ждёт тебя в новом году.</p></div>
      <div className="sw-wait-grid"><div className="sw-wait-letters"><LetterTile view={view} kind="own" onOpen={()=>go('own')}/><LetterTile view={view} kind="other" onOpen={()=>go('other')}/></div><div className="sw-wait-info">{view.phase==='midnight'?<><h3>Полночь наступила</h3><button data-testid="wish-midnight" className="sw-btn sw-btn-gold" onClick={startPremiere}>Начать новогоднюю премьеру</button><button className="sw-btn sw-btn-secondary" onClick={()=>go('gifts')}>К подаркам</button></>:<Countdown now={localTime} target={waitingTarget} label={waitingLabel}/>}
      <div className="sw-progress"><span>ОТПРАВЛЕНО ПИСЕМ ВСЕМИ УЧАСТНИКАМИ</span><strong>{view.progress.sent} / {view.progress.total}</strong><div><i style={{width:`${view.progress.total?Math.min(100,view.progress.sent/view.progress.total*100):0}%`}}/></div><small>Тайна каждого письма сохранится до полуночи.</small></div></div></div>
      <button type="button" className="sw-kuby" onClick={()=>{let next=(visibleQuote+1)%PHRASES.length;if(sent<2&&next===0)next=1;setQuote(next);sound.play(next===0?'voice-wait':'paper');}}><span aria-hidden>✶</span><div><small>КУБЫЧ ГОВОРИТ</small><p>{PHRASES[visibleQuote]}</p></div><strong>→</strong></button>
      <Schedule/>
    </section>:page==='premiere'?<Premiere onComplete={()=>go('gifts')} reduced={reduced} play={sound.play} giftCount={view.gifts.length}/>:
    page==='gifts'?<section className="sw-gifts">
      <div className="sw-gifts-heading"><div><div className="sw-eyebrow">НОЧЬ ЧУДЕС · 01.01.2027</div><h2>Твои подарки<span>.</span></h2><p>Открывай в любом порядке. Полученное останется с тобой, даже если прервать сцену.</p></div>{view.phase==='midnight'&&<button data-testid="wish-midnight" className="sw-btn sw-btn-secondary" onClick={startPremiere}>✦ Новогодняя премьера</button>}</div>
      {view.gifts.some(g=>g.deliveryPending)&&<p className="sw-alert" role="status">Доставка наград ожидает подтверждённого завершения серверной выдачи. Письма и зафиксированные решения сохранены.</p>}{view.phase!=='midnight'?<div className="sw-pending-recipient"><Countdown now={localTime} target={WISH_MIDNIGHT_AT} label="До исполнения желаний"/><p>Подарки доступны с 00:00 МСК 1 января.</p></div>:<><GiftCards view={view} busy={pending} onOpen={claim} onSelect={claim}/>
      {incoming&&<SenderEnvelope view={view} busy={pending} onReveal={reveal} animate={revealAnim} renderProfile={p=><ProfileMedallion p={p}/>}/>}
      {openedCount>0&&<WishPostcard view={view} busy={pending} onSaved={()=>sound.play('finale')}/>}
      {allOpened&&<div className="sw-finale"><span>✦</span><div><h3>С Новым 2027 годом!</h3><p>Твои подарки получены. Сохрани этот момент в архиве.</p></div><button className="sw-btn sw-btn-gold" data-testid="wish-open-archive" onClick={()=>go('archive')}>В архив и к открытке →</button></div>}
      </>}
    </section>:<ArchivePanel view={view} onReplay={g=>setCinema(g)} onReveal={reveal} onSaved={()=>sound.play('finale')} busy={pending}/>}
    {recipientScene&&recipient&&page==='other'&&<div className="sw-dialog-backdrop" data-testid="wish-recipient-scene"><section className="sw-dialog sw-recipient-reveal" role="dialog" aria-modal="true" aria-label="Тайный адресат"><div className="sw-eyebrow">СУДЬБА ВЫБРАЛА</div><ProfileMedallion p={recipient} large/><h3><em>Твоё чудо — для него.</em></h3><p>Ты готовишь подарок для этого участника. Он не узнает твоё имя до отдельного раскрытия после полуночи.</p><button className="sw-btn sw-btn-gold" data-testid="wish-recipient-continue" onClick={()=>setRecipientScene(false)}>Написать письмо ✦</button></section></div>}
    <footer className="sw-footer"><span>✦ FOOTBALLRACE · НОВОГОДНЕЕ ЧУДО 2027</span><span>Праздничное событие · Московское время</span></footer>
  </section>;
}
