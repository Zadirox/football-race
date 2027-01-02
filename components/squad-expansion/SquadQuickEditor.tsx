'use client';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import css from './quick-editor.module.css';

/**
 * Presentation-only QUICK PICK for the CURRENT match lineup.
 * Server owns eligibility, existing rules, ownership, revision/save and results.
 * Adapt current game view-model into these props; never import old 0.1 scoring.
 */
export const MAIN=['GK','DEF','MID','FWD','FLEX'] as const;
export type MainSlot=typeof MAIN[number];
export type BenchSlot='B1'|'B2';
export type Slot=MainSlot|BenchSlot;
export type PlayerCard={id:string;name:string;club:string;position:string;rating:number;rarity:'common'|'rare'|'epic'|'legend';side:'home'|'away';canonicalId:string;role:Exclude<MainSlot,'FLEX'>;availability?:string;available:boolean};
export type Reserve={cardId:string|null;target:MainSlot|null};
export type Draft={main:Record<MainSlot,string|null>;bench:readonly [Reserve,Reserve]};
export type Props={
  draft:Draft;cards:readonly PlayerCard[];
  /** Computed by EXISTING server-backed eligibility rules for current match/draft. */
  eligibleIds:Readonly<Record<Slot,readonly string[]>>;
  /** Target options, computed by the existing controller. */
  reserveTargets:Readonly<Record<BenchSlot,readonly MainSlot[]>>;
  footer:ReactNode;
  editable:boolean;canAutoPick:boolean;
  onPick:(slot:Slot,cardId:string)=>void;
  onRemove:(slot:Slot)=>void;
  onTarget:(slot:BenchSlot,target:MainSlot|null)=>void;
  onAutoPick:()=>void;
  onOpenCollection?:()=>void;
  homeName:string;awayName:string;
  /** Existing FUTCard render method; small card must remain legible. */
  renderCard:(card:PlayerCard,context:'pitch'|'reserve'|'picker')=>ReactNode;
  /** Existing controller can supply a richer reason for unavailable or empty places. */
  slotHint?:(slot:Slot)=>string|null;
};
const BENCH=['B1','B2'] as const;
const LABEL:Record<Slot,string>={GK:'Вратарь',DEF:'Защитник',MID:'Полузащитник',FWD:'Нападающий',FLEX:'Универсал',B1:'Запасной 1',B2:'Запасной 2'};
const RARITY:Record<PlayerCard['rarity'],string>={common:'Обычная',rare:'Редкая',epic:'Эпическая',legend:'Легендарная'};
const groups:MainSlot[][]=[['FWD'],['MID'],['DEF'],['GK']];
const get=(d:Draft,s:Slot)=>s==='B1'?d.bench[0].cardId:s==='B2'?d.bench[1].cardId:d.main[s];
const target=(d:Draft,s:Slot)=>s==='B1'?d.bench[0].target:s==='B2'?d.bench[1].target:s;
export function SquadQuickEditor(p:Props){
 const [active,setActive]=useState<Slot|null>(null),[view,setView]=useState<'pitch'|'list'>('pitch'),[team,setTeam]=useState<'all'|'home'|'away'>('all'),[query,setQuery]=useState(''),[page,setPage]=useState(0),[pageSize,setPageSize]=useState(4);
 const picker=useRef<HTMLElement>(null), returnTo=useRef<HTMLButtonElement>(null);
 const [role,setRole]=useState<PlayerCard['role']|'all'>('all');
 const by=useMemo(()=>new Map(p.cards.map(c=>[c.id,c])),[p.cards]);
 const occupied=useMemo(()=>{let m=new Map<string,Slot>();for(const s of [...MAIN,...BENCH]){const id=get(p.draft,s);if(id){m.set(id,s);const canonical=by.get(id)?.canonicalId;if(canonical)m.set('canonical:'+canonical,s)}}return m},[p.draft,by]);
 const whereUsed=(id:string)=>occupied.get(id)??(by.get(id)?.canonicalId?occupied.get('canonical:'+by.get(id)!.canonicalId):undefined);
 const {editable}=p;
 const mainCount=MAIN.filter(s=>!!p.draft.main[s]).length,benchCount=p.draft.bench.filter(b=>!!b.cardId).length;
 const options=(s:Slot)=>(p.eligibleIds[s]??[]).filter(id=>!whereUsed(id));
 const possible=MAIN.filter(s=>!p.draft.main[s]&&options(s).length>0).length;
 const chooseSlot=(s:Slot|null)=>{
  setActive(s);setQuery('');setTeam('all');setRole('all');setPage(0);
  if(s&&typeof window!=='undefined'&&window.matchMedia('(max-width: 900px)').matches) {
   picker.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
   // Focus the picker heading instead of opening the mobile keyboard.
   picker.current?.focus({preventScroll:true});
  }
 };
 useEffect(()=>{
  const measure=()=>setPageSize(window.innerWidth<=900?5:window.innerHeight<=730?3:window.innerHeight<=820?4:5);
  measure();window.addEventListener('resize',measure);return()=>window.removeEventListener('resize',measure)
 },[]);
 useEffect(()=>{setPage(0)},[active,query,team,role,pageSize]);
 const current=active?get(p.draft,active):null;
 const catalog=p.cards.filter(c=>c.available||!!whereUsed(c.id));
 const list=catalog.filter(c=>{
   // Eligibility is supplied by the existing controller, rather than duplicated here.
   const show=!active||(p.eligibleIds[active]??[]).includes(c.id)||whereUsed(c.id)===active;
   return show&&(role==='all'||role===c.role)&&(team==='all'||team===c.side)&&(!query||[c.name,c.club,c.position].join(' ').toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')));
 });
 const nPages=Math.max(1,Math.ceil(list.length/pageSize)),safePage=Math.min(page,nPages-1);
 const items=list.slice(safePage*pageSize,(safePage+1)*pageSize);
 function directSlot(c:PlayerCard):MainSlot|null{return MAIN.find(s=>!p.draft.main[s]&&(p.eligibleIds[s]??[]).includes(c.id))??null}
 function chooseCard(c:PlayerCard){
  const where=whereUsed(c.id);if(where){chooseSlot(where);return;}
  if(!editable)return;
  const slot=active??directSlot(c);
  if(!slot){chooseSlot(null);return;}
  if(!(p.eligibleIds[slot]??[]).includes(c.id))return;
  // No optimistic confirmation, no local mutation of the actual draft.
  p.onPick(slot,c.id);
  if(!active)setActive(slot);
 }
 function picture(id:string|null,context:'pitch'|'reserve'|'picker'){
  const c=id?by.get(id):undefined;
  return c?<div className={css.art} aria-hidden="true">{p.renderCard(c,context)}</div>:<span className={css.emptyArt} aria-hidden="true">＋</span>
 }
 function renderSlot(s:MainSlot){
  const id=p.draft.main[s],n=options(s).length,c=id?by.get(id):undefined;
  return <button type="button" className={css.slot} data-active={active===s} data-filled={!!id} onClick={e=>{returnTo.current=e.currentTarget;chooseSlot(s);}}
    aria-label={LABEL[s]+': '+(c?.name??(n?'выбрать':'нет подходящих карточек'))}>
    {picture(id,'pitch')}<span className={css.slotText}><strong>{LABEL[s]}</strong><span>{c?.name??(id?'Карточка недоступна':n?'Выбрать игрока':'Нет карточек')}</span>
    <small data-available={n>0}>{p.slotHint?.(s)??(n?(id?'Замена: ':'Доступно: ')+n:id?'В заявке':'Можно оставить пустым')}</small></span></button>
 }
 return <div className={css.root} data-squad-quick-pick>
  <div className={css.main}>
   <section aria-label="Основной состав" className={css.left}>
    <div className={css.sectionHead}><div><h2>Основной состав {mainCount}/5</h2></div><div className={css.toggle}>
     <button type="button" aria-pressed={view==='pitch'} onClick={()=>setView('pitch')}>Поле</button>
     <button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}>Список</button>
     <button type="button" disabled={!editable||!p.canAutoPick} onClick={p.onAutoPick}>Автоподбор</button>
    </div></div>
    <div className={css.formationBoard} data-view={view}>
      <div className={view==='pitch'?css.tacticalPitch:css.list} aria-label="Четыре линии состава">{groups.map((g,i)=><div className={css.row} key={i}>{g.map(s=><div key={s}>{renderSlot(s)}</div>)}</div>)}</div>
      <aside className={css.flexSide} aria-label="Пятая основная позиция: универсал"><small className={css.flexKicker}>5-я позиция</small><strong className={css.flexHeading}>Свободная роль</strong>{renderSlot('FLEX')}<small className={css.flexNote}>Любой полевой игрок. Место в основном составе.</small></aside>
    </div>
    <div className={css.sectionHead}><h2>Запасные {benchCount}/2</h2><small>Заранее выбери цель замены.</small></div>
    <div className={css.bench}>{BENCH.map(s=>{const b=p.draft.bench[s==='B1'?0:1];return <div key={s} className={css.reserve} data-active={active===s}>
      <button className={css.reserveArt} onClick={e=>{returnTo.current=e.currentTarget;chooseSlot(s);}} aria-label={LABEL[s]} type="button">{picture(b.cardId,'reserve')}</button>
      <div><small>{LABEL[s]}</small><strong>{b.cardId?by.get(b.cardId)?.name??'Карточка недоступна':'Добавить'}</strong>
       <select aria-label={'Цель замены: '+LABEL[s]} value={b.target??''} disabled={!editable||!b.cardId} onChange={e=>p.onTarget(s,e.target.value?e.target.value as MainSlot:null)}>
        <option value="">Не назначен</option>{b.target&&!p.reserveTargets[s].includes(b.target)&&<option value={b.target} disabled>{LABEL[b.target]} · недоступно</option>}{p.reserveTargets[s].map(t=><option key={t} value={t}>{LABEL[t]}</option>)}
       </select></div></div>})}</div>
    {mainCount<5&&<p className={css.note}>{possible?('В основе '+mainCount+'/5, можно заполнить ещё: '+possible+'.'):(mainCount?'Нет свободных подходящих карточек. Частичный состав допустим.':'Пока нет выставленного состава.')}</p>}
    {p.footer}
   </section>
   <section className={css.right} ref={picker} tabIndex={-1} aria-label="Выбор футболистов">
    <div className={css.sectionHead}><h2>Твои карточки · {catalog.length}</h2><button type="button" onClick={()=>chooseSlot(null)} disabled={!active}>Все карточки</button></div>
    {active&&<button type="button" className={css.backToSlot} onClick={()=>returnTo.current?.focus()}>К выбранной позиции</button>}
    <div className={css.focus}><div><small>Выбор</small><strong>{active?LABEL[active]+(BENCH.includes(active as BenchSlot)&&target(p.draft,active)?' → '+LABEL[target(p.draft,active)!]:''):'Все позиции'}</strong></div>
    {active&&current&&editable?<button type="button" onClick={()=>p.onRemove(active)}>Освободить</button>:null}</div>
    <div className={css.filter}><input type="search" placeholder="Поиск по имени" aria-label="Поиск футболиста" value={query} onChange={e=>setQuery(e.target.value)}/>
    <select aria-label="Позиция карточки" value={role} onChange={e=>setRole(e.target.value as typeof role)}>
      <option value="all">Все позиции</option>{(['GK','DEF','MID','FWD'] as const).map(r=><option key={r} value={r}>{LABEL[r]}</option>)}
    </select>
    {(['all','home','away'] as const).map(s=><button type="button" key={s} aria-pressed={team===s} onClick={()=>setTeam(s)}>{s==='all'?'Все':s==='home'?p.homeName:p.awayName}</button>)}</div>
    <div className={css.candidates}>{items.length?items.map(c=>{
      const where=whereUsed(c.id),isCurrent=where===active,canPick=editable&&!where&&(active?(p.eligibleIds[active]??[]).includes(c.id):!!directSlot(c));
      return <button type="button" key={c.id} className={css.candidate} data-current={isCurrent} disabled={!where&&!canPick} onClick={()=>chooseCard(c)} aria-label={c.name}>
        {picture(c.id,'picker')}<span className={css.playerInfo}><strong>{c.name}</strong><small>{c.club} · {c.position}</small><small>{RARITY[c.rarity]} · {c.rating}{c.availability?' · '+c.availability:''}</small></span>
        <span className={css.choice}>{where===active?'Выбран ✓':where?'В заявке · '+LABEL[where]:canPick?'Выбрать ＋':'Нет свободной позиции'}</span>
      </button>
    }):<div className={css.empty}><strong>{!catalog.length?'Нет подходящих карточек':query?'Ничего не найдено':active&&BENCH.includes(active as BenchSlot)&&!list.length?'Нет подходящей занятой позиции для замены':'Нет доступных игроков позиции'}</strong><small>Можно выбрать другую позицию или оставить её свободной.</small>{!catalog.length&&p.onOpenCollection&&<button type="button" onClick={p.onOpenCollection}>Открыть коллекцию</button>}</div>}</div>
    {list.length>pageSize&&<div className={css.pages}><button type="button" disabled={safePage===0} onClick={()=>setPage(safePage-1)} aria-label="Предыдущая страница">‹</button><small>{list.length?safePage*pageSize+1:0}–{Math.min(list.length,(safePage+1)*pageSize)} из {list.length}</small><button type="button" disabled={safePage+1>=nPages} onClick={()=>setPage(safePage+1)} aria-label="Следующая страница">›</button></div>}
   </section>
  </div>

 </div>
}
