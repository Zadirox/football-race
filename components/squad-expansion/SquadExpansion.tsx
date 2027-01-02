'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SelectionSlot, SquadCard, SquadDraft, SquadMatch, SquadSnapshot, SquadSaveRequest, SquadSaveResult, SquadReadResult, SquadProtocolEntry } from './types';
import { MAIN_SLOTS, SLOT_NAMES, acceptsRole, availableTargets, cloneDraft, draftFingerprint, duplicateCard, selectedCard, validateDraft, normalizePrimary, emptySquad } from './types';
import css from './squad-expansion.module.css';
import { teamDisplay } from '@/lib/data/team-names';
import { kickoffLabel } from '@/app/(game)/lineups/lineup-time';
import { SquadQuickEditor } from './SquadQuickEditor';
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
type Tab = 'formation' | 'protocol';
const ROLE_SHORT: Record<SelectionSlot,string>={GK:'ВР',DEF:'ЗАЩ',MID:'ПЗ',FWD:'НАП',FLEX:'УНИВ',B1:'1',B2:'2'};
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
  if(renderCard)return renderCard(card,context);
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
  const availableCards = useMemo(() => cards.filter(card => card.eligible && card.canonicalPlayerId)
    .sort((a,b) => b.rating-a.rating || a.playerName.localeCompare(b.playerName,'ru')), [cards]);
  const quickCards = useMemo(() => [...cards].sort((a,b) => b.rating-a.rating || a.playerName.localeCompare(b.playerName,'ru')).map(card => ({
    id:card.instanceId, name:card.playerName, canonicalId:card.canonicalPlayerId,
    club:card.clubName ?? card.nationalTeam ?? '', position:card.position ?? ROLE_SHORT[card.roleGroup],
    role:card.roleGroup, rating:card.rating, rarity:card.rarity, side:card.side,
    available:card.eligible && !!card.canonicalPlayerId,
    availability:card.availability && AVAILABILITY[card.availability],
  })), [cards]);
  const eligible = (slot: SelectionSlot, card: SquadCard) =>
    card.eligible && !!card.canonicalPlayerId && !duplicateCard(draft,slot,card,allCards)
    && (slot === 'B1' || slot === 'B2' ? availableTargets(draft,card).length > 0 : acceptsRole(slot,card.roleGroup));
  const eligibleIds = Object.fromEntries([...MAIN_SLOTS,'B1','B2'].map(key => {
    const slot = key as SelectionSlot;
    return [slot,availableCards.filter(card => eligible(slot,card)).map(card => card.instanceId)];
  })) as Record<SelectionSlot,string[]>;
  const reserveTargets = (slot: 'B1' | 'B2') => {
    const card = allCards.get(selectedCard(draft,slot) ?? '');
    return card ? availableTargets(draft,card) : [];
  };
  useEffect(()=>{
    if(snapshot.revision<=baseRef.current.revision)return;
    const newer={...snapshot,draft:cloneDraft(snapshot.draft)};
    if(activeRequest.current||operationRef.current==='saving'||operationRef.current==='reading')return;
    if(draftFingerprint(draftRef.current)===draftFingerprint(baseRef.current.draft)||draftFingerprint(snapshot.draft)===draftFingerprint(draftRef.current)){
      setBase(newer);setDraft(cloneDraft(newer.draft));setRemote(null);setOperation('idle');pendingRequest.current=null;
      setNotice('Получены актуальные данные состава.');
    }else{setRemote(newer);setOperation('conflict');setNotice('Состав обновился в другом окне. Твой черновик сохранён.');}
  },[snapshot,operation]);
  useEffect(()=>{if(locked||blocked)setWithdrawing(false);},[locked,blocked]);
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

  function choose(slot:SelectionSlot,id:string) {
    const card = allCards.get(id);
    if (!card || !eligible(slot,card)) return;
    localChange(d => {
      if (slot !== 'B1' && slot !== 'B2') {
        d.main[slot] = id;
        return;
      }
      const index = slot === 'B1' ? 0 : 1;
      const targets = availableTargets(d,card);
      const current = d.bench[index].target;
      d.bench[index] = { cardId:id, target:current && targets.includes(current) ? current : targets.length === 1 ? targets[0]! : null };
    });
  }
  function clearSlot(slot:SelectionSlot) {
    localChange(d => {
      if (slot === 'B1' || slot === 'B2') d.bench[slot === 'B1' ? 0 : 1] = {cardId:null,target:null};
      else {
        d.main[slot] = null;
        for (const entry of d.bench) if (entry.target === slot) entry.target = null;
      }
    });
  }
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
  const remaining=clock!==null&&Number.isFinite(deadline)?Math.max(0,deadline-clock):null;
  const deadlineShort = locked ? STATUS[match.status]
    : remaining !== null && remaining < 3600000
      ? `${Math.floor(remaining / 60000)} мин ${Math.floor((remaining % 60000) / 1000)} с до закрытия`
      : null;
  const footer = <footer className={css.footer}><div className={css.feedback} aria-live="polite"><div className={css.statusline}>{busy?'Проверяем…':locked?(dirty?'Подача закрыта · черновик не сохранён':'Подача закрыта'):operation==='unknown'?'Ответ не подтверждён':operation==='conflict'?'Версия изменилась':dirty?'Есть несохранённые изменения':base.revision>0?(hasSavedLineup?'Подтверждённый состав':'Состав снят'):'Состав ещё не подтверждён'}</div>{notice&&<p role={operation==='error'?'alert':undefined}>{notice}</p>}{dirty&&!locked&&errors.length>0&&<ul className={css.errors}>{errors.map(e=><li key={e}>{e}</li>)}</ul>}{withdrawing&&<div className={css.withdrawNotice} role="alert"><strong>Снять подтверждённый состав?</strong><p>Все пять мест и оба запасных будут очищены. До дедлайна можно выставить новый состав.</p><div className={css.conflict}><button type="button" className={css.secondary} onClick={()=>setWithdrawing(false)}>Отмена</button><button type="button" className={css.withdraw} disabled={!canEdit} onClick={()=>send(emptySquad())}>Подтвердить снятие</button></div></div>}{operation==='conflict'&&remote&&<div className={css.conflict}><button type="button" className={css.secondary} onClick={useRemote}>Загрузить серверную версию</button>{!remote.locked&&!locked&&<button type="button" className={css.secondary} onClick={keepLocal}>Оставить мой черновик</button>}</div>}</div><div className={css.actions}>{operation==='unknown'||operation==='conflict'&&!remote||locked&&dirty?<button type="button" className={css.secondary} disabled={busy} onClick={refresh}>Проверить сервер</button>:null}{hasSavedLineup&&mainCount>0&&canEdit&&!withdrawing&&<button type="button" className={css.secondary} onClick={()=>setWithdrawing(true)}>Снять состав</button>}{dirty&&(canEdit||locked&&!blocked)&&<button type="button" className={css.secondary} onClick={()=>acceptServer(base,'Черновик сброшен к последнему подтверждённому составу.')}>{locked?'Показать сохранённый':'Сбросить'}</button>}<button type="button" className={css.confirm} disabled={!canEdit||withdrawing||!dirty||(mainCount>0&&!!errors.length)||(mainCount===0&&!hasSavedLineup)} onClick={()=>mainCount===0?setWithdrawing(true):send()}>{operation==='saving'?'Сохраняем…':locked?'Состав закрыт':mainCount===0&&hasSavedLineup?'Снять состав':`Подтвердить ${mainCount}/5`}</button></div></footer>;
  return <section className={css.root} aria-label="Состав на матч 5+2">
    <header className={league.match}>
      <span className={league.team}>{teamDisplay(match.homeName).name}<TeamBadge name={match.homeName} logo={match.homeLogo} /></span>
      <span className={league.matchInfo}><strong>{match.leagueTitle || 'Клубный матч'}</strong>
        <time dateTime={match.kickoffUtc}>{kickoffLabel(match.kickoffUtc)} МСК</time>
        {deadlineShort && <span>{deadlineShort}</span>}
      </span>
      <span className={league.team}><TeamBadge name={match.awayName} logo={match.awayLogo} />{teamDisplay(match.awayName).name}</span>
    </header>
    <div className={css.tabbar} role="group" aria-label="Раздел состава">
      {(['formation','protocol'] as const).map(id => <button type="button" key={id}
        aria-pressed={tab===id} className={tab===id?css.tabActive:undefined} onClick={()=>setTab(id)}>
        {id==='formation'?'Расстановка':'Протокол'}
      </button>)}
    </div>
    <div className={css.content}>
    <div hidden={tab!=='formation'}>
      <SquadQuickEditor footer={footer} draft={draft} cards={quickCards} eligibleIds={eligibleIds}
        reserveTargets={{ B1:reserveTargets('B1'), B2:reserveTargets('B2') }}
        editable={canEdit} canAutoPick={eligibleCount>0 && (mainCount<5 || benchCount<2)}
        onPick={choose} onRemove={clearSlot}
        onTarget={(slot,target) => localChange(d => {
          d.bench[slot==='B1'?0:1].target = target && reserveTargets(slot).includes(target) ? target : null;
        })}
        onAutoPick={autoFill} onOpenCollection={onOpenCollection}
        homeName={teamDisplay(match.homeName).name} awayName={teamDisplay(match.awayName).name}
        renderCard={(card,context) => {
          const original = allCards.get(card.id);
          return original && <Portrait card={original} context={context==='picker'?'picker':'field'} renderCard={renderCard} />;
        }}
      />
    </div>
    {tab==='protocol'&&<div className={css.protocolPage}><h2>Протокол выступлений</h2>{!protocol?.length?<div className={css.panel}><strong>Данные уточняются</strong><p>После подтверждения статистики здесь появятся оценки выступлений и объяснения замен.</p></div>:<ul className={css.protocol}>{protocol.map((p,index)=><li key={`${p.slot}:${index}`}><div><span className={css.eyebrow}>{SLOT_NAMES[p.slot]}</span><strong>{p.playerName}</strong>{p.replacedPlayerName&&<small>Выход вместо: {p.replacedPlayerName}</small>}{p.detail&&<small>{p.detail}</small>}</div><div className={css.protocolAmount}>{p.status==='confirmed'&&p.points!=null&&Number.isFinite(p.points)?`${p.points>0?'+':''}${p.points}`:p.status==='evaluated'?'Выступление подтверждено':p.status==='no_points'?'0 за выступление':p.status==='no_minutes'?'Не вышел':p.status==='unused'?'Не использован':'Ожидает подтверждения'}</div></li>)}</ul>}</div>}
    </div>

  </section>;
}
