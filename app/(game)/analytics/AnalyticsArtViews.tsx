'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import React, { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { FutCard } from '@/components/cards/FutCard';
import type { FootballIntelligencePayload } from '@/lib/bonus2/football-intelligence/types';
import type { RealScoutingReport } from '@/lib/bonus2/football-intelligence/real-scouting';
import type { CardBonusReportView, OwnedCardView } from '@/lib/types';
import { liveImpactLabel,type LiveImpactView } from '@/lib/bonus2/live-view';
import { cardImage, mergeLiveForms, formPlayers, ledgerItems, portrait, scoutingPlayers, type ArtMatch, type ArtPlayer } from './analytics-art-model';

const decimal = (n: number | null) => n === null ? '—' : new Intl.NumberFormat('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1}).format(n);
const mult = (n: number | null) => n===null?'—':new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n);
const integer = (n: number | null) => n===null?'—':String(n);
const matchHref=(id:string,player?:string)=>`/matches?tab=overview&match=${encodeURIComponent(id)}${player?'&player='+encodeURIComponent(player):''}&pane=player`;
type ViewProps={fixture:FootballIntelligencePayload; catalogCards:OwnedCardView[]; demo:boolean};
function Tag({children,kind=''}:{children:React.ReactNode;kind?:string}){
  return <span className={`fra-tag ${kind}`}><i aria-hidden="true"/>{children}</span>;
}
function Value({label,value}:{label:string;value:React.ReactNode}){
  return <div className="fra-value"><span>{label}</span><strong>{value}</strong></div>;
}
function Empty({heading,description}:{heading:string;description:string}){
  return <div className="fra-empty"><span aria-hidden="true">∅</span><strong>{heading}</strong><small>{description}</small></div>;
}
function Arrow(){return <svg className="fra-arrow" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M5 3h8v8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>;}
function Spotlight({player,demo}:{player:ArtPlayer;demo:boolean}){
  const approved=player.card;
  const owned=player.ownedCard;
  const rating=!demo&&owned?owned.rating:approved?.rating;
  const cutout=approved?portrait(approved.id):owned?.photoUrl;
  return <div className="fra-spotlight" data-art-player={player.id}>
    <div className="fra-light-pool" aria-hidden="true"/>
    {cutout&&<img className="fra-cutout" src={cutout} alt="" aria-hidden="true"/>}
    <span className="fra-card-index" aria-hidden="true">{rating??''}</span>
    <div className="fra-fut">
      {!demo&&owned?<FutCard card={owned} interactive={false} size="md"/>:
        approved?<div className="native-card" style={{aspectRatio:'504 / 748'}}><img src={cardImage(approved.id)} width={504} height={748} alt={`${approved.name} · ${approved.club} · ${approved.rarity} · ${approved.rating}`} decoding="async"/></div>:
        <Empty heading="Карточка недоступна" description="Каталожные данные не переданы."/>}
    </div>
  </div>;
}
type GraphProps={matches:ArtMatch[];index?:number;onSelect?:(index:number)=>void};
function Graph({matches,index,onSelect}:GraphProps){
  const gradientId=useId().replace(/:/g,'');
  const root=useRef<HTMLDivElement>(null);
  const x=(i:number)=>10+(matches.length===1?40:i/(matches.length-1)*80);
  const y=(n:number)=>Math.max(32,Math.min(87,87-(n-5.8)/2.8*55));
  const coords=matches.map((m,i)=>m.rating===null?null:[x(i)*10,y(m.rating)*2.3]);
  const segments:number[][][]= [];
  let run:number[][]=[];
  for(const p of coords){
    if(p){run.push(p);}else if(run.length){segments.push(run);run=[];}
  }
  if(run.length)segments.push(run);
  const onKey=(e:KeyboardEvent<HTMLButtonElement>,i:number)=>{
    if(!onSelect)return;
    const next=({ArrowLeft:Math.max(0,i-1),ArrowRight:Math.min(matches.length-1,i+1),Home:0,End:matches.length-1} as Record<string,number>)[e.key];
    if(next===undefined)return;
    e.preventDefault();onSelect(next);
    root.current?.querySelector<HTMLButtonElement>(`[data-form-point="${next}"]`)?.focus();
  };
  if(!segments.length){
    return <div ref={root}><Empty heading="Нет оценок для графика" description="Оценки появятся, когда их передаст поставщик."/>
      {onSelect&&matches.length>0&&<div className="art9-match-points" aria-label="Выбрать матч без оценки">{matches.map((m,i)=><button type="button" className="fra-link" key={m.id} data-form-point={i} tabIndex={i===index?0:-1} aria-pressed={i===index} onClick={()=>onSelect(i)} onKeyDown={e=>onKey(e,i)}>{m.date}</button>)}</div>}
    </div>;
  }
  return <div className={`fra-plot ${onSelect?'fra-plot--interactive':''}`} ref={root}><div className="fra-plot-zone">
    <svg viewBox="0 0 1000 230" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={gradientId} x2="0" y2="100%"><stop stopColor="currentColor" stopOpacity=".30"/><stop offset="1" stopColor="currentColor" stopOpacity=".02"/></linearGradient></defs>
      {[20,75,130,185].map(py=><path key={py} className="fra-gridline" d={`M0 ${py} H1000`}/>)}
      {segments.map((points,i)=>{const first=points[0],last=points.at(-1); return first&&last?<g key={i}><path d={`M ${first.join(' ')} L ${points.map(p=>p.join(' ')).join(' L ')} L ${last[0]} 231 L ${first[0]} 231 Z`} fill={`url(#${gradientId})`}/><polyline points={points.map(p=>p.join(',')).join(' ')} className="fra-graph-line"/></g>:null;})}
    </svg>
    {matches.map((m,i)=>{
      const style={'--point-x':`${x(i)}%`,'--point-y':`${m.rating===null?87:y(m.rating)}%`} as CSSProperties;
      return onSelect?<button key={m.id} className="fra-marker" data-missing={m.rating===null?'true':undefined} type="button" data-form-point={i} style={style} aria-label={`${m.date}, ${m.club}, оценка ${decimal(m.rating)}`} aria-pressed={i===index} tabIndex={i===index?0:-1} onClick={()=>onSelect(i)} onKeyDown={e=>onKey(e,i)}><span>{decimal(m.rating)}</span></button>:m.rating!==null?<b key={m.id} className="fra-static-marker" style={style}>{decimal(m.rating)}</b>:null;
    })}
    </div><div className="fra-dates" aria-hidden="true">{matches.map((m,i)=><span key={m.id} style={{left:`${x(i)}%`}}>{m.date}</span>)}</div></div>;
}
function MatchDetail({match,player,demo}:{match:ArtMatch|undefined;player:ArtPlayer;demo:boolean}){
  if(!match)return <Empty heading="История пока пуста" description="Выступления появятся после подтверждения результата." />;
  const confirmed=match.status==='confirmed';
  const award=confirmed&&match.points!==null;
  const status=confirmed?(award?'Начисление подтверждено':'Выступление подтверждено'):match.status==='not_participated'?'Не участвовал':match.status==='missing'?'Нет подтверждённых данных':'Ожидает подтверждения';
  return <>
    <section className="fra-match-brief">
      <div className="fra-match-ident"><span>{match.date} · Последние выступления</span><strong>{demo?'Против: ':''}{match.club} {match.score&&<b>{match.score}</b>}</strong></div>
      <div className="fra-match-numbers">
        <Value label="Оценка" value={decimal(match.rating)}/><Value label="Минуты" value={integer(match.minutes)}/>
        <Value label="Голы" value={integer(match.goals)}/><Value label="Голевые" value={integer(match.assists)}/><Value label="В створ" value={integer(match.shots)}/>
      </div>
    </section>
    <section className={`fra-reward ${confirmed?'confirmed':'pending'}`}>
      <div><Tag kind={confirmed?'confirmed':'pending'}>{status}</Tag><p>{match.note}</p>
        {award&&match.base!==null&&match.multiplier!==null?<small>В этом примере: {match.base} × {mult(match.multiplier)} = {match.points}. Из подтверждённой записи.</small>:!confirmed?<small>Очки и множитель не показаны до подтверждения.</small>:<small>Размер начисления по этому матчу в источнике формы не передан.</small>}
      </div>
      {award?<div className="fra-reward-figure"><span>×{mult(match.multiplier)}</span><strong>+{match.points}</strong><small>очков</small></div>:
        confirmed&&match.multiplier!==null?<div className="fra-reward-figure"><strong>×{mult(match.multiplier)}</strong><small>множитель</small></div>:null}
    </section>
    {match.protocolId&&<Link className="fra-link fr74-protocol" href={matchHref(match.protocolId,demo?player.id:undefined)}>Открыть протокол матча ↗</Link>}
  </>;
}
export function ArtForm({fixture,catalogCards,demo,onHistory,live=[]}:{onHistory:()=>void;live?:LiveImpactView[]}&ViewProps){
  const players=useMemo(()=>formPlayers(mergeLiveForms(fixture,catalogCards,live),catalogCards,demo),[fixture,catalogCards,demo,live]);
  const searchParams=useSearchParams();
  const [playerId,setPlayerId]=useState(searchParams.get('player')??'');
  const [point,setPoint]=useState<number|null>(null);
  const player=players.find(p=>p.id===playerId)??players[0];
  const index=player?Math.max(0,Math.min(point??player.matches.length-1,player.matches.length-1)):0;
  return <section className="fr-analysis fra-analysis">
    <div className="fra-heading"><div><p className="fra-kicker">Футбольная разведка <span>01</span></p><h1>Пульс игры</h1><p>Форма футболиста, вклад в матч и подтверждённые очки.</p></div>
      <label className="fra-select">Футболист<select aria-label="Футболист" data-analytics-player value={player?.id??''} onChange={e=>{setPlayerId(e.target.value);setPoint(null);}}>{players.length?players.map(p=><option key={p.id} value={p.id}>{p.name}</option>):<option value="">Нет данных</option>}</select></label>
    </div>
    {player?<div className="fra-stage" data-analytics-stage>
      <div className="fra-athlete"><Spotlight player={player} demo={demo}/><div className="fra-athlete-id"><span>{player.club}</span><h2>{player.name}</h2></div></div>
      <div className="fra-form"><header className="fra-form-head"><div className="fra-form-caption"><p className="fra-kicker">Журнал выступлений</p><h2>Последние пять матчей</h2></div><Value label="Средняя оценка" value={decimal(player.average)}/></header>
        <div className="fra-chart-own" aria-label="График оценок по матчам"><Graph matches={player.matches} index={index} onSelect={setPoint}/></div>
        <div data-point-detail="" aria-live="polite"><MatchDetail match={player.matches[index]} player={player} demo={demo}/></div>
      </div>
    </div>:<Empty heading="Нет футболистов для анализа" description="Появятся после получения доступной статистики."/>}
    <div className="fra-tail"><p><Tag>{demo?'Демонстрационные матчи · не влияют на игру':fixture.source==='real'?'Статистика сезона · начисления в личном журнале':'Кэшированная выборка формы · начисления в личном журнале'}</Tag></p><button className="fra-link" type="button" onClick={onHistory}>История начислений <Arrow/></button></div>
  </section>;
}
export function ArtScouting({fixture,catalogCards,demo,realScouting,onForm,live=[]}:{live?:LiveImpactView[];realScouting?:RealScoutingReport|null;onForm:()=>void}&ViewProps){
  const players=useMemo(()=>scoutingPlayers(mergeLiveForms(fixture,catalogCards,live),realScouting,catalogCards,demo),[fixture,realScouting,catalogCards,demo,live]);
  const [ids,setIds]=useState<[string,string]>(['','']);
  const [choice,setChoice]=useState('');
  const first=players.find(p=>p.id===ids[0])??players[0];
  const second=players.find(p=>p.id===ids[1]&&p.id!==first?.id)??players.find(p=>p.id!==first?.id);
  const picks=[first,second];
  const choose=(i:number,next:string)=>{
    const current:[string,string]=[first?.id??'',second?.id??''];
    const previous=current[i]??'';current[i]=next;
    if(current[0]===current[1])current[1-i]=previous;
    setIds(current);
    if(!current.includes(choice))setChoice('');
  };
  const selected=picks.find(p=>p?.id===choice);
  return <section className="fr-analysis fra-scout">
    <div className="fra-heading"><div><p className="fra-kicker">Футбольная разведка <span>02</span></p><h1>{players.length>1?<>Два кандидата.<br/>Твой выбор.</>:players.length?'Один кандидат':'Скаутинг'}</h1><p>{players.length>1?'Сравни форму и соперников, прежде чем выбрать игрока для состава.':'Форма и ближайшие матчи футболистов коллекции.'}</p></div></div>
    {players.length?<>
      <div className="fra-dual-picks">{picks.map((p,i)=><label className="fra-select" key={i}>{i?'Второй кандидат':'Первый кандидат'}<select disabled={!p} data-scout-player={i} value={p?.id??''} aria-label={i?'Второй кандидат':'Первый кандидат'} onChange={e=>choose(i,e.target.value)}>{!p&&<option value="">Нет второго игрока</option>}{players.map(candidate=><option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select></label>)}</div>
      <div className="fra-duel" data-scout-stage>{picks.map((p,i)=>p?<article className={`fra-candidate ${i?'away':'home'}`} key={i}>
        <Spotlight player={p} demo={demo}/><div className="fra-player-meta"><p className="fra-kicker">{p.club}</p><h2>{p.name}</h2><p>{p.position}</p></div>
        <div className="fra-candidate-form" aria-label={`Оценки пяти матчей: ${p.matches.length?p.matches.map(m=>m.date+': '+decimal(m.rating)).join('; '):'нет данных'}`}><div><h3>{!demo&&p.matches.some(m=>m.status==='preliminary')?'Форма · предварительно':'Форма'}</h3><span>{decimal(p.average)}</span></div><Graph matches={p.matches}/></div>
        <div className="fra-next"><span>Ближайший матч</span><strong>{p.next?.club??'Нет данных'}</strong><small>{p.next?`${p.next.date} · ${p.next.place}`:'Расписание пока не передано'}</small><Tag kind="pending">{p.next?.status??'Ожидает подтверждения'}</Tag></div>
        <button className="fra-choose" type="button" data-scout-note={p.id} aria-pressed={selected?.id===p.id} onClick={()=>setChoice(choice===p.id?'':p.id)}>{selected?.id===p.id?'Отмечен для сравнения':'Отметить кандидата'}</button>
      </article>:<div className="fra-candidate art9-candidate-empty" key={i}><Empty heading="Нет второго кандидата" description="Сравнение доступно при наличии двух карточек."/></div>)}</div>
    </>:<Empty heading="Нет доступных кандидатов" description={!realScouting?'Не удалось получить календарь или коллекцию.':!realScouting.ownedCardsConsidered?'В коллекции пока нет карточек.':!realScouting.upcomingMatchesConsidered?'В календаре пока нет ближайших матчей.':'Для ближайших матчей нет подходящих карточек.'}/>}
    <div className="fra-tail"><p><Tag>{demo?'Демонстрационные данные · не влияют на игру':'Рекомендательный слой · состав не меняется'}</Tag></p><button className="fra-link" type="button" onClick={onForm}>Открыть аналитику <Arrow/></button></div>
    <div className="fra-local" role="status">{selected?`${selected.name} отмечен для сравнения. Состав не изменён.`:'Выбранный кандидат отмечается только здесь. Состав не меняется.'}</div>
    {!demo&&realScouting?.disclaimer&&<div className="fra-local">{realScouting.disclaimer}</div>}
  </section>;
}
export function ArtHistory({realReports,demo,live=[],catalogCards=[]}:{realReports:CardBonusReportView[];demo:boolean;live?:LiveImpactView[];catalogCards?:OwnedCardView[]}){
  const records=useMemo(()=>{
    const existing=ledgerItems(realReports,demo);
    if(demo)return existing;
    const pending=live.filter(r=>r.inLineup&&r.state!=='awarded'&&r.state!=='scheduled').flatMap(row=>{
      const card=catalogCards.find(c=>c.instanceId===row.cardId);
      if(!card||realReports.some(r=>r.items.some(i=>i.matchId===row.id&&i.cardName===card.playerName)))return [];
      return [{id:'live:'+row.id+':'+row.cardId,playerId:'p:'+row.playerId,playerName:card.playerName,photo:card.photoUrl,
        match:row.fixture,date:new Date(row.kickoff).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}),
        status:'pending' as const,multiplier:row.multiplier,points:null,reason:liveImpactLabel(row),protocolId:row.id,source:'batch' as const}];
    });
    return [...pending,...existing];
  },[realReports,demo,live,catalogCards]);
  const [playerId,setPlayer]=useState('all');
  const [status,setStatus]=useState('all');
  const players=[...new Map(records.map(r=>[r.playerId,r.playerName])).entries()];
  const items=records.filter(r=>(playerId==='all'||r.playerId===playerId)&&(status==='all'||r.status===status));
  const confirmed=items.filter(r=>r.status==='confirmed');
  const points=confirmed.reduce((n,r)=>n+(r.points??0),0);
  const reviewing=items.filter(r=>r.status==='review'||r.status==='pending').length;
  const noaward=items.filter(r=>r.status==='noaward').length;
  return <article className="fr-match fr-match--history" aria-label="История выступлений и начислений" data-mc-entry="">
    <header className="mc-heading"><div><p className="mc-kicker">Футбольный эфир / 03</p><h1>Выступления и очки</h1><p className="mc-lead">Множители и очки по каждому выступлению.</p></div><div className="mc-nav"><Link className="mc-text-button" data-go="match" href="/matches?tab=overview">Match Center <Arrow/></Link><Link className="mc-text-button" data-go="archive" href="/matches?tab=archive">Архив матчей <Arrow/></Link></div></header>
    <div className="mc-ledger-hero"><div><p className="mc-kicker">Журнал · {demo?'Демо-данные':'Подтверждённые отчёты'}</p><div className="mc-ledger-value">{confirmed.length?<>+{points} <span>очков</span></>:'—'}</div><p>{confirmed.length?'Только подтверждённые начисления':'Нет подтверждённых начислений по фильтру'}</p></div>
      <dl><div><dt>Подтверждено</dt><dd>{confirmed.length}</dd></div><div><dt>{demo?'Ожидают проверки':'Без начисления'}</dt><dd>{demo?reviewing:noaward}</dd></div>{!demo&&reviewing>0&&<div><dt>Ожидают подтверждения</dt><dd>{reviewing}</dd></div>}</dl></div>
    <div className="mc-filter-row mc-ledger-filters"><label>Футболист<select aria-label="Футболист в журнале" data-history-player value={playerId} onChange={e=>setPlayer(e.target.value)}><option value="all">Все футболисты</option>{players.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label>Статус<select aria-label="Статус" data-history-status value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Все статусы</option><option value="confirmed">Подтверждено</option>{demo?<option value="review">Ожидает проверки</option>:<><option value="pending">Ожидает подтверждения</option><option value="noaward">Без начисления</option></>}</select></label></div>
    <div className="mc-list-heading"><span>Выступления / {demo?'Демо-данные':'Личные отчёты'}</span><span>Найдено: {items.length}</span></div>
    {items.length?<ul className="mc-ledger-list">{items.map(r=><li key={r.id}><details><summary>
      <span className="mc-ledger-name">{r.photo&&<img src={r.photo} alt="" loading="lazy"/>}<span><b>{r.playerName}</b><small>{r.match} / {r.date}</small></span></span>
      <span className={`mc-badge mc-badge--${r.status==='confirmed'?'confirmed':'review'}`}><span/>{r.status==='confirmed'?'Подтверждён':r.status==='review'||r.status==='pending'?'Ожидает подтверждения':'Без начисления'}</span>
      <strong className="mc-ledger-mult">{r.multiplier===null?'—':`×${mult(r.multiplier)}`}</strong>
      {r.points===null?<strong className="mc-credit mc-credit--muted">—</strong>:<strong className="mc-credit">+{r.points}<span> очков</span></strong>}
      <span className="mc-expand" aria-hidden="true">+</span>
      </summary><div className="mc-ledger-detail"><div><span className="mc-kicker">Основание</span><p>{r.reason}</p>{r.source==='historical'&&<small>Источник: историческая запись.</small>}</div>
      {r.protocolId&&<Link className="mc-text-button" href={matchHref(r.protocolId,demo?r.playerId:undefined)}>Протокол матча <Arrow/></Link>}</div></details></li>)}</ul>:
      <div className="mc-empty"><div className="mc-empty-symbol" aria-hidden="true">—</div><div><h3>Нет выступлений по этим условиям</h3><p>Уберите один из фильтров или дождитесь подтверждённых отчётов.</p></div></div>}
  </article>;
}
