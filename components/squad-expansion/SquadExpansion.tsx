'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode, type MouseEvent } from 'react';
import type { MainSlot, OutfieldSlot, SelectionSlot, SquadCard, SquadDraft, SquadMatch, SquadSnapshot, SquadSaveRequest, SquadSaveResult, SquadReadResult, SquadProtocolEntry } from './types';
import { MAIN_SLOTS, OUTFIELD_SLOTS, SLOT_NAMES, acceptsRole, availableTargets, cloneDraft, draftFingerprint, duplicateCard, selectedCard, validateDraft, normalizePrimary, emptySquad } from './types';
import css from './squad-expansion.module.css';
import { teamDisplay } from '@/lib/data/team-names';
import { kickoffLabel } from '@/app/(game)/lineups/lineup-time';
import { autoFillSquad } from './auto-fill';
import league from '@/app/(game)/lineups/league-lineup.module.css';

export type SquadExpansionProps = {
  match: SquadMatch;
  cards: readonly SquadCard[];
  snapshot: SquadSnapshot;
  save: (request: SquadSaveRequest) => Promise<SquadSaveResult>;
  read: (matchId: string) => Promise<SquadReadResult>;
  /** Optional confirmed protocol. Never calculate actual points in this component. */
  protocol?: readonly SquadProtocolEntry[];
  /** Inject existing CardTile/FutCard with interactive=false and compact size. */
  renderCard?: (card: SquadCard, context: 'field' | 'picker') => ReactNode;
  onOpenCollection?: () => void;
  initialTab?: Tab;
};

type Operation = 'idle' | 'saving' | 'unknown' | 'conflict' | 'error' | 'reading';
type Tab = 'formation' | 'bench' | 'protocol';
const ROLE_SHORT: Record<SelectionSlot,string>={GK:'ВР',DEF:'ЗАЩ',MID:'ПЗ',FWD:'НАП',FLEX:'УНИВ',B1:'1',B2:'2'};
const RARITY: Record<SquadCard['rarity'],string>={common:'Обычная',rare:'Редкая',epic:'Эпическая',legend:'Легендарная'};
const AVAILABILITY: Record<NonNullable<SquadCard['availability']>,string>={available:'Доступен',uncertain:'Под вопросом',unavailable:'Не ожидается',unknown:'Нет данных'};
const STATUS: Record<SquadMatch['status'],string>={NS:'Ожидается',LIVE:'В игре',HT:'Перерыв',FT:'Завершён',PST:'Перенесён',CANC:'Отменён',ABD:'Прерван'};
function freshRequestId():string {
  if(typeof crypto==='undefined') throw new Error('Безопасный идентификатор запроса недоступен.');
  if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16)); bytes[6]=(bytes[6]!&15)|64; bytes[8]=(bytes[8]!&63)|128;
  const h=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
function TeamBadge({ name, logo }: { name:string; logo?:string | null }) {
  const [unavailable, setUnavailable] = useState(false);
  return logo && !unavailable
    ? <img src={logo} className="team-badge" alt="" decoding="async" onError={() => setUnavailable(true)} />
    : <span className="team-badge team-badge--fallback" aria-hidden="true">{name.slice(0,1)}</span>;
}
function Portrait({card,context,renderCard}:{card:SquadCard;context:'field'|'picker';renderCard?:SquadExpansionProps['renderCard']}){
  if(renderCard)return <div className={css.originalCard}>{renderCard(card,context)}</div>;
  return <div className={`${css.playerArt} ${css[card.rarity]}`} aria-hidden="true">
    {card.photoUrl?<img src={card.photoUrl} loading="lazy" decoding="async" alt="" onError={e=>{e.currentTarget.hidden=true;}}/>:null}
    <span className={css.rating}>{Number.isFinite(card.rating)?card.rating:'—'}<small>{card.position||ROLE_SHORT[card.roleGroup]}</small></span>
    {card.teamLogo?<img className={css.miniLogo} src={card.teamLogo} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true;}}/>:null}
  </div>;
}
/** Remount local drafts on match changes; server-confirmed snapshots remain independent per match. */
export function SquadExpansion(props:SquadExpansionProps){return <MatchSquad key={props.match.matchId} {...props}/>;}
function MatchSquad({match,cards,snapshot,save,read,protocol,renderCard,onOpenCollection,initialTab}:SquadExpansionProps){
  const [base,setBase]=useState<SquadSnapshot>(()=>({...snapshot,draft:cloneDraft(snapshot.draft)}));
  const [draft,setDraft]=useState<SquadDraft>(()=>cloneDraft(snapshot.draft));
  const draftRef=useRef(draft);draftRef.current=draft;
  const baseRef=useRef(base);baseRef.current=base;
  const [operation,setOperation]=useState<Operation>('idle');
  const operationRef=useRef(operation);operationRef.current=operation;
  const live=useRef(true);useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
  const [remote,setRemote]=useState<SquadSnapshot|null>(null);
  const [withdrawing,setWithdrawing]=useState(false);
  const [notice,setNotice]=useState<string>('');
  const [clock,setClock]=useState<number|null>(null);
  useEffect(()=>{setClock(Date.now());const t=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(t);},[]);
  const [tab,setTab]=useState<Tab>(initialTab ?? 'formation');
  const [editing,setEditing]=useState<SelectionSlot|null>(null);
  const [query,setQuery]=useState('');
  const [role,setRole]=useState<SquadCard['roleGroup']|'all'>('all');
  const [side,setSide]=useState<'all'|'home'|'away'>('all');
  const picker=useRef<HTMLDialogElement>(null);
  const returnTo=useRef<HTMLElement|null>(null);
  const fieldHead=useRef<HTMLHeadingElement>(null);
  const pendingRequest=useRef<SquadSaveRequest|null>(null);
  const activeRequest=useRef(false);
  const allCards=useMemo(()=>new Map(cards.map(c=>[c.instanceId,c])),[cards]);
  const dirty=draftFingerprint(draft)!==draftFingerprint(base.draft);
  const deadline=Date.parse(match.deadlineUtc);
  const locked=match.locked || !!base.locked || !!snapshot.locked || match.status!=='NS' || !Number.isFinite(deadline) || (clock!==null&&clock>=deadline);
  const busy=operation==='saving'||operation==='reading';
  const blocked=busy||operation==='unknown'||operation==='conflict';
  const canEdit=clock!==null&&!locked&&!blocked;
  const hasSavedLineup=MAIN_SLOTS.some(s=>!!base.draft.main[s]);
  const errors=useMemo(()=>validateDraft(draft,allCards,hasSavedLineup),[draft,allCards,hasSavedLineup]);
  const mainCount=MAIN_SLOTS.filter(s=>!!draft.main[s]).length;
  const benchCount=draft.bench.filter(b=>!!b.cardId).length;
  const eligibleCount=cards.filter(c=>c.eligible&&!!c.canonicalPlayerId).length;
  const selectedBenchIndex=editing==='B1'?0:editing==='B2'?1:null;
  const choices=useMemo(()=>{
    if(!editing)return [];
    return cards.filter(c=>c.eligible&&c.canonicalPlayerId&& !duplicateCard(draft,editing,c,allCards))
      .filter(c=>editing==='B1'||editing==='B2'?availableTargets(draft,c).length>0:acceptsRole(editing,c.roleGroup))
      .filter(c=>(side==='all'||c.side===side)&&(role==='all'||c.roleGroup===role))
      .filter(c=>`${c.playerName} ${c.clubName??c.nationalTeam??''} ${c.position??''}`.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')))
      .sort((a,b)=>b.rating-a.rating||a.playerName.localeCompare(b.playerName,'ru'));
  },[cards,draft,editing,allCards,side,role,query]);
  useEffect(()=>{
    if(snapshot.revision<=baseRef.current.revision)return;
    const newer={...snapshot,draft:cloneDraft(snapshot.draft)};
    if(activeRequest.current||operationRef.current==='saving'||operationRef.current==='reading')return;
    if(draftFingerprint(draftRef.current)===draftFingerprint(baseRef.current.draft)||draftFingerprint(snapshot.draft)===draftFingerprint(draftRef.current)){
      setBase(newer);setDraft(cloneDraft(newer.draft));setRemote(null);setOperation('idle');pendingRequest.current=null;
      setNotice('Получены актуальные данные состава.');
    }else{setRemote(newer);setOperation('conflict');setNotice('Состав обновился в другом окне. Твой черновик сохранён.');}
  },[snapshot,operation]);
  useEffect(()=>{if(locked||blocked){setEditing(null);setWithdrawing(false);}},[locked,blocked]);
  useEffect(()=>{
    const dialog=picker.current;if(!editing||!dialog)return;
    if(!dialog.open)dialog.showModal();
    return()=>{if(dialog.open)dialog.close();const trigger=returnTo.current;requestAnimationFrame(()=>{if(trigger?.isConnected&&!trigger.hasAttribute('disabled'))trigger.focus();else fieldHead.current?.focus();});};
  },[editing]);
  function localChange(fn:(next:SquadDraft)=>void){
    if(!canEdit||Date.now()>=deadline)return;
    setDraft(current=>{const next=cloneDraft(current);fn(next);normalizePrimary(next);return next;});
    pendingRequest.current=null;setWithdrawing(false);setNotice('');if(operation==='error')setOperation('idle');
  }
  function autoFill() {
    if (!canEdit || activeRequest.current || Date.now() >= deadline) return;
    const next = autoFillSquad(draft, allCards);
    if (draftFingerprint(next) === draftFingerprint(draft)) {
      setNotice('Для свободных мест нет подходящих карточек.');
      return;
    }
    setDraft(next);
    pendingRequest.current = null;
    setWithdrawing(false);
    if (operation === 'error') setOperation('idle');
    setNotice('Черновик заполнен. Проверь состав и подтверди его.');
  }

  function openPicker(slot:SelectionSlot,event?:MouseEvent<HTMLElement>){
    if(!canEdit||Date.now()>=deadline)return;returnTo.current=event?.currentTarget??null;setQuery('');setSide('all');setRole('all');setEditing(slot);
  }
  function choose(card:SquadCard){
    if(!editing||!choices.some(c=>c.instanceId===card.instanceId)||!canEdit||Date.now()>=deadline)return;
    localChange(d=>{if(editing==='B1'||editing==='B2'){
      const idx=editing==='B1'?0:1;const targets=availableTargets(d,card);const currentTarget=d.bench[idx].target;
      d.bench[idx]={cardId:card.instanceId,target:currentTarget&&targets.includes(currentTarget)?currentTarget:targets.length===1?targets[0]!:null};
    }else d.main[editing]=card.instanceId;});setEditing(null);
  }
  function clearSlot(){if(!editing||!canEdit||Date.now()>=deadline)return;localChange(d=>{
    if(editing==='B1'||editing==='B2')d.bench[editing==='B1'?0:1]={cardId:null,target:null};else {
      d.main[editing]=null;
      for(const entry of d.bench) if(entry.target===editing) entry.target=null;
    }
  });setEditing(null);}
  function primary(index:0|1,value:OutfieldSlot){if(!OUTFIELD_SLOTS.includes(value))return;localChange(d=>{if(d.primaryOutfield[1-index]!==value)d.primaryOutfield[index]=value;});}
  function acceptServer(next:SquadSnapshot,message:string){setBase({...next,draft:cloneDraft(next.draft)});setDraft(cloneDraft(next.draft));setRemote(null);setOperation('idle');pendingRequest.current=null;setWithdrawing(false);setNotice(message);}
  async function send(override?:SquadDraft){
    const desired=override??draft;
    if(activeRequest.current||!canEdit||Date.now()>=deadline||draftFingerprint(desired)===draftFingerprint(base.draft)||validateDraft(desired,allCards,hasSavedLineup).length)return;
    const empty=!MAIN_SLOTS.some(s=>desired.main[s]);
    // Clearing an existing application is a deliberate action, never an accidental zero-card save.
    if(empty&&(!hasSavedLineup||!override))return;
    if(override){setDraft(cloneDraft(override));setWithdrawing(false);}
    activeRequest.current=true;
    let request:SquadSaveRequest;
    try{
      const previous=pendingRequest.current;
      request=previous&&previous.expectedRevision===base.revision&&draftFingerprint(previous.draft)===draftFingerprint(desired)?previous:{matchId:match.matchId,expectedRevision:base.revision,requestId:freshRequestId(),draft:cloneDraft(desired)};
    }catch{setOperation('error');setNotice('Не удалось создать безопасный запрос. Обнови страницу.');activeRequest.current=false;return;}
    pendingRequest.current=request;setOperation('saving');setNotice('');
    try{
      const result=await save(request);if(!live.current)return;
      if(!Number.isSafeInteger(result.revision)||result.revision<baseRef.current.revision){setOperation('unknown');setNotice('Получен устаревший ответ. Проверь сохранённый состав.');return;}
      if(result.ok){
        if(result.revision<=request.expectedRevision){setOperation('unknown');setNotice('Не удалось подтвердить новую версию. Проверь состав.');return;}
        const next={revision:result.revision,draft:result.serverDraft??request.draft};
        acceptServer(next,result.message||(empty?'Состав снят.':'Состав подтверждён.'));
      } else if(result.status==='conflict'||result.revision>request.expectedRevision){
        setRemote(result.serverDraft?{revision:result.revision,draft:result.serverDraft,locked:result.status==='locked'}:null);setOperation('conflict');setNotice(result.message||'Версия состава изменилась. Проверь изменения перед повторной отправкой.');
      } else if(result.status==='locked'){
        setBase(b=>({...b,locked:true}));setOperation('error');setNotice(result.message||'Состав заблокирован сервером.');
      }else if(result.status==='invalid'){
        pendingRequest.current=null;setOperation('error');setNotice(result.message||'Проверь выбранные карточки.');
      }else{setOperation('unknown');setNotice(result.message||'Результат сохранения не подтверждён. Проверь сервер.');}
    }catch{if(live.current){setOperation('unknown');setNotice('Связь прервалась. Не отправляй состав повторно до проверки.');}}
    finally{activeRequest.current=false;}
  }
  async function refresh(){
    if(activeRequest.current||busy)return;activeRequest.current=true;setOperation('reading');
    try{
      const next=await read(match.matchId);if(!live.current)return;
      if(!Number.isSafeInteger(next.revision)||next.revision<baseRef.current.revision)throw new Error('stale');
      if(draftFingerprint(next.draft)===draftFingerprint(draftRef.current)){
        acceptServer(next,'Состав подтверждён сервером.');
      }else if(next.revision===baseRef.current.revision&&draftFingerprint(next.draft)===draftFingerprint(baseRef.current.draft)){
        setBase({...next,draft:cloneDraft(next.draft)});setRemote(null);setOperation(next.locked?'error':'idle');setNotice(next.locked?'Дедлайн прошёл. Изменения не сохранены.':'Черновик не сохранён. Можно повторить подтверждение.');
      }else{setRemote(next);setOperation('conflict');setNotice('Состав на сервере отличается. Выбери, какую версию оставить.');}
    }catch{if(live.current){setOperation('unknown');setNotice('Не удалось проверить сервер. Черновик сохранён в этом окне, попробуй снова.');}}
    finally{activeRequest.current=false;}
  }
  function useRemote(){if(remote)acceptServer(remote,'Загружен состав с сервера.');}
  function keepLocal(){if(!remote||remote.locked||locked||Date.now()>=deadline)return;setBase({...remote,draft:cloneDraft(remote.draft)});setRemote(null);setOperation('idle');pendingRequest.current=null;setNotice('Твой черновик сохранён. Подтверди его поверх новой версии.');}
  function slotCard(slot:MainSlot) {
    const id = draft.main[slot];
    const card = id ? allCards.get(id) : undefined;
    const full = slot === 'GK' || draft.primaryOutfield.includes(slot as OutfieldSlot);

    return <div key={slot} className={css.winterSlot}>
      <span className={league.positionName}>{SLOT_NAMES[slot]}</span>
      <button type="button" className={`${css.position} ${card ? css.positionFilled : css.positionEmpty}`}
        disabled={!canEdit} onClick={event => openPicker(slot,event)} aria-haspopup={canEdit ? 'dialog' : undefined}
        aria-label={`${SLOT_NAMES[slot]}, ${card?.playerName ?? (id ? 'карточка недоступна' : 'выбрать футболиста')}`}>
        {card ? <>
          <Portrait card={card} context="field" renderCard={renderCard} />
          {!renderCard && <span className={css.playerName}>{card.playerName}</span>}
        </> : <>
          <span className={css.add} aria-hidden="true">{id ? '!' : '+'}</span>
          <span className={css.emptyLabel}>{id ? 'Недоступен' : canEdit ? 'Выбрать карту' : 'Слот пуст'}</span>
        </>}
      </button>
      {!match.paid && <small className={css.slotCredit}>{full ? 'Полный зачёт' : 'Доп. вклад'}</small>}
    </div>;
  }
  const remaining=clock!==null&&Number.isFinite(deadline)?Math.max(0,deadline-clock):null;
  const deadlineShort = locked ? STATUS[match.status]
    : remaining !== null && remaining < 3600000
      ? `${Math.floor(remaining / 60000)} мин ${Math.floor((remaining % 60000) / 1000)} с до закрытия`
      : null;
  return <section className={css.root} aria-label="Состав на матч 5+2">
    <header className={league.match}>
      <span className={league.team}>{teamDisplay(match.homeName).name}<TeamBadge name={match.homeName} logo={match.homeLogo} /></span>
      <span className={league.matchInfo}><strong>{match.leagueTitle || 'Клубный матч'}</strong>
        <time dateTime={match.kickoffUtc}>{kickoffLabel(match.kickoffUtc)} МСК</time>
        {deadlineShort && <span>{deadlineShort}</span>}
      </span>
      <span className={league.team}><TeamBadge name={match.awayName} logo={match.awayLogo} />{teamDisplay(match.awayName).name}</span>
    </header>
    <div className={css.tabbar} role="group" aria-label="Раздел состава">{([['formation','Расстановка'],['bench','Запас'],['protocol','Протокол']] as [Tab,string][]).map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} className={tab===id?css.tabActive:undefined} onClick={()=>setTab(id)}>{label}{id==='bench'&&<small>{benchCount}/2</small>}</button>)}</div>
    <div className={css.content}>
    {tab==='formation'&&<div className={css.layout}><div className={css.fieldBox}><div className={css.sectionHeading}><div><div className={css.eyebrow}>МАТЧЕВАЯ ЗАЯВКА</div><h2 tabIndex={-1} ref={fieldHead}>Основной состав</h2></div><div className={css.fieldActions}>
      {!locked && <button type="button" className={css.secondary} onClick={autoFill}
        disabled={!canEdit || !eligibleCount || (mainCount === 5 && benchCount === 2)}>Автоподбор</button>}
      <span className={css.badge}><b>{mainCount}</b>/5</span>
    </div></div>
    <div className={`${league.stadium} ${css.pitch}`} aria-label="Позиции на поле">
      <div className={css.pitchRow}>{slotCard('FWD')}{slotCard('FLEX')}</div>
      <div className={css.pitchRow}>{slotCard('DEF')}{slotCard('MID')}</div>
      <div className={css.pitchRow}>{slotCard('GK')}</div>
    </div><div className={css.keyLegend}><span><i className={css.primaryDot}/> {match.paid?'Обычный бонус за каждое занятое место':'Полный зачёт'}</span>{!match.paid&&<span><i className={css.extraDot}/> Доп. вклад</span>}</div></div>
    <aside className={css.sidebar}><section className={css.panel}><div className={css.sectionHeading}><h3>Готовность к матчу</h3><span className={css.count}>{eligibleCount}</span></div><div className={css.meta}>Доступных карточек</div><div className={css.progress} aria-label={`Выбрано ${mainCount} из 5`}><span style={{width:`${mainCount/5*100}%`}}/></div><p>{mainCount===0?'Начни с любой доступной позиции.':mainCount<5?'Не обязательно заполнять все позиции. Можно подтвердить неполный состав.':'Все позиции основы заняты.'}</p>{eligibleCount===0&&onOpenCollection&&<button type="button" className={css.secondary} onClick={onOpenCollection}>Открыть коллекцию</button>}</section><section className={css.panel}><h3>Расчётные роли</h3><p>{match.paid?'Все пять мест приносят обычные бонусы. Запасной получает бонус только вместо подтверждённо не сыгравшего основного.':'Вратарь и две выбранные полевые позиции — полный зачёт. Другие две — доп. вклад. Начисления для 5+2 пока выключены.'}</p>{!match.paid&&([0,1] as const).map(index=><label key={index} className={css.selectLabel}>Полный зачёт {index+1}<select disabled={!canEdit} value={draft.primaryOutfield[index]} onChange={e=>primary(index,e.target.value as OutfieldSlot)}>{OUTFIELD_SLOTS.map(s=><option key={s} value={s} disabled={draft.primaryOutfield[1-index]===s||(OUTFIELD_SLOTS.filter(x=>draft.main[x]).length>=2&&!draft.main[s])}>{SLOT_NAMES[s]}</option>)}</select></label>)}</section><section className={css.panel}><h3>Скамейка · {benchCount}/2</h3><p>Заранее выбери замену на случай подтверждённого неучастия основного футболиста.</p><button type="button" className={css.secondary} onClick={()=>setTab('bench')}>Настроить запасных →</button></section></aside></div>}
    {tab==='bench'&&<div className={css.benchPage}><div className={css.sectionHeading}><div><div className={css.eyebrow}>ПЛАН Б</div><h2 tabIndex={-1} ref={fieldHead}>Запасные игроки</h2></div><span className={css.badge}><b>{benchCount}</b>/2</span></div><p className={css.intro}>Сначала проверяется первый запасной, затем второй. Каждый заменяет только заранее назначенную позицию, если основной игрок официально не вышел.</p><div className={css.benchGrid}>{draft.bench.map((b,index)=>{const slot:SelectionSlot=index===0?'B1':'B2';const c=b.cardId?allCards.get(b.cardId):undefined;const targets=c?availableTargets(draft,c):[];return <article key={slot} className={css.panel}><div className={css.eyebrow}>ПРИОРИТЕТ {index+1}</div><button type="button" className={css.benchButton} disabled={!canEdit} onClick={e=>openPicker(slot,e)} aria-label={`${SLOT_NAMES[slot]} ${c?.playerName??'выбрать'}`}>{c?<><Portrait card={c} context="field" renderCard={renderCard}/><strong>{c.playerName}</strong></>:<><span className={css.add}>+</span><span>{b.cardId?'Карточка недоступна':'Выбрать запасного'}</span></>}</button>{c&&<label className={css.selectLabel}>Кого заменить<select disabled={!canEdit} value={b.target??''} onChange={e=>localChange(d=>{const v=e.target.value as MainSlot;d.bench[index===0?0:1].target=targets.includes(v)?v:null;})}><option value="">Выбрать позицию</option>{b.target&&!targets.includes(b.target)&&<option value={b.target} disabled>{SLOT_NAMES[b.target]} · недоступно</option>}{targets.map(t=><option key={t} value={t}>{SLOT_NAMES[t]} · {allCards.get(draft.main[t]??'')?.playerName??'Игрок'}</option>)}</select></label>}</article>;})}</div><button className={css.secondary} type="button" onClick={()=>setTab('formation')}>← К расстановке</button></div>}
    {tab==='protocol'&&<div className={css.protocolPage}><h2 tabIndex={-1} ref={fieldHead}>Протокол выступлений</h2>{!protocol?.length?<div className={css.panel}><strong>Данные уточняются</strong><p>После подтверждения статистики здесь появятся оценки выступлений и объяснения замен.</p></div>:<ul className={css.protocol}>{protocol.map((p,index)=><li key={`${p.slot}:${index}`}><div><span className={css.eyebrow}>{SLOT_NAMES[p.slot]}</span><strong>{p.playerName}</strong>{p.replacedPlayerName&&<small>Выход вместо: {p.replacedPlayerName}</small>}{p.detail&&<small>{p.detail}</small>}</div><div className={css.protocolAmount}>{p.status==='confirmed'&&p.points!=null&&Number.isFinite(p.points)?`${p.points>0?'+':''}${p.points}`:p.status==='evaluated'?'Выступление подтверждено':p.status==='no_points'?'0 за выступление':p.status==='no_minutes'?'Не вышел':p.status==='unused'?'Не использован':'Ожидает подтверждения'}</div></li>)}</ul>}</div>}
    </div>
    <footer className={css.footer}><div className={css.feedback} aria-live="polite"><div className={css.statusline}><span className={dirty?css.extraDot:css.primaryDot}/>{busy?'Проверяем…':locked?(dirty?'Подача закрыта · черновик не сохранён':'Подача закрыта'):operation==='unknown'?'Ответ не подтверждён':operation==='conflict'?'Версия изменилась':dirty?'Есть несохранённые изменения':base.revision>0?(hasSavedLineup?'Подтверждённый состав':'Состав снят'):'Состав ещё не подтверждён'}</div>{notice&&<p role={operation==='error'?'alert':undefined}>{notice}</p>}{dirty&&!locked&&errors.length>0&&<ul className={css.errors}>{errors.map(e=><li key={e}>{e}</li>)}</ul>}{withdrawing&&<div className={css.withdrawNotice} role="alert"><strong>Снять подтверждённый состав?</strong><p>Все пять мест и оба запасных будут очищены. До дедлайна можно выставить новый состав.</p><div className={css.conflict}><button type="button" className={css.secondary} onClick={()=>setWithdrawing(false)}>Отмена</button><button type="button" className={css.withdraw} disabled={!canEdit} onClick={()=>send(emptySquad())}>Подтвердить снятие</button></div></div>}{operation==='conflict'&&remote&&<div className={css.conflict}><button type="button" className={css.secondary} onClick={useRemote}>Загрузить серверную версию</button>{!remote.locked&&!locked&&<button type="button" className={css.secondary} onClick={keepLocal}>Оставить мой черновик</button>}</div>}</div><div className={css.actions}>{operation==='unknown'||operation==='conflict'&&!remote||locked&&dirty?<button type="button" className={css.secondary} disabled={busy} onClick={refresh}>Проверить сервер</button>:null}{hasSavedLineup&&mainCount>0&&canEdit&&!withdrawing&&<button type="button" className={css.secondary} onClick={()=>setWithdrawing(true)}>Снять состав</button>}{dirty&&(canEdit||locked&&!blocked)&&<button type="button" className={css.secondary} onClick={()=>acceptServer(base,'Черновик сброшен к последнему подтверждённому составу.')}>{locked?'Показать сохранённый':'Сбросить'}</button>}<button type="button" className={css.confirm} disabled={!canEdit||withdrawing||!dirty||(mainCount>0&&!!errors.length)||(mainCount===0&&!hasSavedLineup)} onClick={()=>mainCount===0?setWithdrawing(true):send()}>{operation==='saving'?'Сохраняем…':locked?'Состав закрыт':mainCount===0&&hasSavedLineup?'Снять состав':`Подтвердить ${mainCount}/5`}</button></div></footer>
    <dialog ref={picker} className={css.dialog} onCancel={e=>{e.preventDefault();setEditing(null);}} aria-label={editing?`Выбор: ${SLOT_NAMES[editing]}`:'Выбор футболиста'}><div className={css.dialogHeader}><div><div className={css.eyebrow}>ВЫБОР ФУТБОЛИСТА</div><h2>{editing?SLOT_NAMES[editing]:''}</h2></div><button type="button" className={css.close} aria-label="Закрыть выбор" onClick={()=>setEditing(null)}>×</button></div><div className={css.dialogControls}><label className={css.inputLabel}>Поиск карточки<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Имя или команда"/></label>{(editing==="FLEX"||editing==="B1"||editing==="B2")&&<label className={css.selectLabel}>Позиция<select value={role} onChange={e=>setRole(e.target.value as typeof role)}><option value="all">Все позиции</option>{(["GK","DEF","MID","FWD"] as const).map(s=><option key={s} value={s}>{SLOT_NAMES[s]}</option>)}</select></label>}<div className={css.sideFilter} role="group" aria-label="Команда">{(['all','home','away'] as const).map(s=><button key={s} type="button" aria-pressed={side===s} className={side===s?css.tabActive:undefined} onClick={()=>setSide(s)}>{s==='all'?'Все':s==='home'?match.homeName:match.awayName}</button>)}</div></div><div className={css.results}>{choices.length===0?<div className={css.panel}><strong>Подходящих карточек нет</strong><p>{selectedBenchIndex!==null?'Запасному нужна подходящая занятая позиция.':'Попробуй другую позицию или измени фильтры.'}</p></div>:choices.map(c=><button key={c.instanceId} type="button" className={css.choice} disabled={!canEdit} onClick={()=>choose(c)}><Portrait card={c} context="picker" renderCard={renderCard}/><div className={css.choiceText}><strong>{c.playerName}</strong><small>{c.clubName||c.nationalTeam||'Команда'} · {ROLE_SHORT[c.roleGroup]} · {RARITY[c.rarity]}</small>{c.availability&&<span className={c.availability==='uncertain'||c.availability==='unavailable'?css.warning:css.meta}>{AVAILABILITY[c.availability]}{c.availabilityNote?` · ${c.availabilityNote}`:''}</span>}</div><span className={css.selectIcon}>+</span></button>)}</div>{editing&&selectedCard(draft,editing)&&<button type="button" className={css.remove} disabled={!canEdit} onClick={clearSlot}>Освободить позицию</button>}</dialog>
  </section>;
}
