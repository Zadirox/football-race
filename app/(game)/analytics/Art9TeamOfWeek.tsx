'use client';

import { useEffect, useRef, useState } from 'react';
import type { TeamOfWeekPayload, TeamOfWeekPlayer, TeamOfWeekSlot } from '@/lib/bonus2/team-of-week';
import portraitCatalog from './art9-team-portraits.json';
import './art9-team.css';

type Slot = TeamOfWeekSlot['slot'];
type OwnedCard = { playerName: string; teamName: string; position: string | null; canonicalId: string };
const SLOT_LABELS: Record<Slot, string> = { LW:'ЛВ', ST:'ЦН', RW:'ПВ', LM:'ЛЦП', CM:'ЦП', RM:'ПЦП', LB:'ЛЗ', CB1:'ЛЦЗ', CB2:'ПЦЗ', RB:'ПЗ', GK:'ВРТ' };
const LINES: ReadonlyArray<readonly [string, ReadonlyArray<Slot>]> = [
  ['Нападение',['LW','ST','RW']], ['Полузащита',['LM','CM','RM']], ['Защита',['LB','CB1','CB2','RB']], ['Вратарь',['GK']]
];
const PORTRAIT_DIR = '/assets/art6/team-of-week';
const approvedNames: Record<string, string> = {
 'vinicius-junior':'Винисиус', 'erling-haaland':'Холанд', 'bukayo-saka':'Сака', 'pedri':'Педри',
 'declan-rice':'Райс', 'jude-bellingham':'Беллингем', 'alejandro-balde':'Бальде', 'virgil-van-dijk':'ван Дейк',
 'william-saliba':'Салиба','jurrien-timber':'Тимбер','mike-maignan':'Меньян','lamine-yamal':'Ямаль'
};
const names: Record<string, string> = {
 'thibaut-courtois':'Куртуа','ruben-dias':'Диаш','antonio-rudiger':'Рюдигер','rodri':'Родри','kylian-mbappe':'Мбаппе', ...approvedNames,
};
const aliases: Record<string,string> = {
 'винисиус-жуниор':'vinicius-junior','эрлинг-холанд':'erling-haaland','букайо-сака':'bukayo-saka',
 'педри':'pedri','деклан-райс':'declan-rice','джуд-беллингем':'jude-bellingham','алехандро-бальде':'alejandro-balde',
 'вирджил-ван-дейк':'virgil-van-dijk','вильям-салиба':'william-saliba','юрриен-тимбер':'jurrien-timber',
 'майк-меньян':'mike-maignan','ламин-ямаль':'lamine-yamal'
};
const norm = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ё/g,'е').replace(/[^a-z0-9а-я]+/g,'-').replace(/^-|-$/g,'');
const slugOf = (player: TeamOfWeekPlayer) => aliases[norm(player.playerName)] ?? norm(player.playerName);
const clubAliases: Record<string,string> = { 'реал-мадрид':'real-madrid','манчестер-сити':'manchester-city','арсенал':'arsenal','барселона':'barcelona','ливерпуль':'liverpool','милан':'ac-milan','milan':'ac-milan' };
const catalog = portraitCatalog as Record<string, string[]>;
function portraitFor(player: TeamOfWeekPlayer, compact: boolean): string | null {
  const slug = slugOf(player);
  if (Object.hasOwn(approvedNames,slug)) return PORTRAIT_DIR + (compact ? '/compact/' : '/') + slug + '.webp';
  const options = Object.hasOwn(catalog,slug) ? (catalog[slug] ?? []) : [];
  const clubKey = norm(player.teamName ?? '');
  const club = clubAliases[clubKey] ?? clubKey;
  // Use existing game card assets. Prefer exact club match; otherwise only unambiguous fallback.
  const byClub = options.find(p => p.split('/')[3] === club);
  const byClubToken = !byClub ? options.find(p => club && (p.includes('/' + club + '/') || club.includes((p.split('/')[3] ?? '').replace(/-/g,' ')))) : null;
  const path = byClub ?? byClubToken ?? (options.length === 1 ? options[0] : null);
  if (!path) return null;
  // 5 дополнительных портретов из текущей B8.5 выборки оптимизированы без изменения исходника.
  if (compact && ['thibaut-courtois','ruben-dias','antonio-rudiger','rodri','kylian-mbappe'].includes(slug)) return PORTRAIT_DIR + '/art9-compact/' + slug + '.webp';
  return path;
}
function nameFor(player: TeamOfWeekPlayer) { const slug = slugOf(player); return names[slug] ?? player.playerName.trim().split(/\s+/).slice(-1)[0]; }
const number = (value: number) => Number.isFinite(value) ? value.toLocaleString('ru-RU',{maximumFractionDigits:2}) : '—';
function weekLabel(start: string, end: string, fallback: string) {
  const a = new Date(start.slice(0,10)+'T12:00:00Z');
  const b = new Date(end.slice(0,10)+'T12:00:00Z');
  if (!Number.isFinite(a.getTime()) || !Number.isFinite(b.getTime())) return fallback;
  const format = (date: Date) => new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(date);
  return a.getUTCFullYear()===b.getUTCFullYear() && a.getUTCMonth()===b.getUTCMonth()
    ? a.getUTCDate()+'–'+format(b) : format(a)+' — '+format(b);
}

const wasPresented = (key:string) => { try {return sessionStorage.getItem('fr-art9-team:' + key) === '1';} catch {return false;} };
function TeamIcon() {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 36 36"><path d="M5 8h26v20H5zm13 0v20M5 14h6v8H5m26-8h-6v8h6"/><circle cx="18" cy="18" r="4"/></svg>;
}
function FieldMarkings() {
  return <svg className="t-markings" viewBox="0 0 560 440" preserveAspectRatio="none" focusable="false" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="1.25"><rect x="14" y="12" width="532" height="416" rx="2"/><path d="M14 220H546 M171 12V75h218V12 M230 12v24h100V12 M171 428v-63h218v63 M230 428v-24h100v24 M249 75a38 38 0 0 0 62 0 M249 365a38 38 0 0 1 62 0"/><circle cx="280" cy="220" r="44"/><circle cx="280" cy="220" r="2"/><circle cx="280" cy="57" r="2"/><circle cx="280" cy="383" r="2"/></g></svg>;
}
function Portrait({player,compact}:{player:TeamOfWeekPlayer;compact:boolean}) {
  const source = portraitFor(player,compact);
  // При отсутствии точного изображения остаются имя и позиция, без подмены другим игроком.
  return source ? <img key={source} className={compact?undefined:'t-spotportrait'} src={source} width={compact?80:216} height={compact?100:270} alt="" decoding="async" onError={e=>{e.currentTarget.style.visibility='hidden';}}/> : null;
}

export function Art9TeamOfWeek({teamOfWeek, ownedCollection = [], demo=false}: { demo?:boolean; teamOfWeek?: TeamOfWeekPayload | null; ownedCollection?: OwnedCard[] }) {
  const weeks = teamOfWeek?.weeks ?? [];
  const [weekKey,setWeekKey] = useState('');
  const [slot,setSlot] = useState<Slot>('ST');
  const [played,setPlayed] = useState<Set<string>>(new Set());
  const [showing,setShowing] = useState(false);
  const [statusMessage,setStatusMessage] = useState('');
  const detail = useRef<HTMLElement>(null);
  const root = useRef<HTMLElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const index = Math.max(0,weeks.findIndex(w => w.weekKey === weekKey));
  const week = weeks[index];
  const filled = week?.slots.filter(s => s.player).length ?? 0;
  const finalExample = !!week && week.status === 'final' && week.coverageStatus === 'confirmed_complete' && filled === 11;
  const alreadyPlayed = !!week && played.has(week.weekKey);
  const active = week?.slots.find(s=>s.slot===slot && s.player) ?? week?.slots.find(s=>s.slot==='ST' && s.player) ?? week?.slots.find(s=>s.player);
  const p = active?.player;
  const owned = p ? ownedCollection.some(c => c.canonicalId === p.canonicalPlayerId) : false;

  useEffect(()=>{
    // Чтение sessionStorage только после гидратации.
    setPlayed(new Set(weeks.filter(w=>wasPresented(w.weekKey)).map(w=>w.weekKey)));
  },[teamOfWeek]);
  function finish(restoreFocus=false) {
    setShowing(false); setStatusMessage('Состав открыт.');
    if (restoreFocus) root.current?.querySelector<HTMLButtonElement>('.t-slot[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  useEffect(()=>{
    if (!showing) return;
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion=()=>{if(motion.matches)finish(document.activeElement===skip.current);};
    const visibility=()=>{if(document.hidden)finish();};
    const timer=window.setTimeout(()=>finish(document.activeElement===skip.current),1840);
    motion.addEventListener('change',onMotion);
    document.addEventListener('visibilitychange',visibility);
    skip.current?.focus({preventScroll:true});
    return ()=>{clearTimeout(timer);motion.removeEventListener('change',onMotion);document.removeEventListener('visibilitychange',visibility);};
  },[showing]);
  const changeWeek=(key:string)=>{setShowing(false);setStatusMessage('');setWeekKey(key);setSlot('ST');};
  function present() {
    if (!week || !finalExample || showing || alreadyPlayed || wasPresented(week.weekKey)) return;
    try{sessionStorage.setItem('fr-art9-team:'+week.weekKey,'1')}catch{}
    setPlayed(old=>new Set([...old,week.weekKey]));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(true); return;}
    setStatusMessage('Представляем состав.');setShowing(true);
  }
  return <section ref={root} className="fr-team art9-totw" aria-label="Команда недели" onKeyDown={e=>{if(e.key==='Escape' && showing){e.preventDefault();e.stopPropagation();finish(true)}}}>
    <header className="t-head">
      <div className="t-title"><span className="t-eyebrow">Футбольная аналитика / Сборная тура</span><h1>Команда недели</h1><p>Одиннадцать игроков. Разбор каждого выступления.</p></div>
      <div className="t-week">
        <button type="button" aria-label="Предыдущая неделя" disabled={index>=weeks.length-1} onClick={()=>changeWeek(weeks[index+1]?.weekKey ?? '')}>‹</button>
        <label><span>Неделя</span><select data-team-week="" aria-label="Выбрать неделю" value={week?.weekKey ?? ''} onChange={e=>changeWeek(e.target.value)}>{weeks.map(w=><option key={w.weekKey} value={w.weekKey}>{weekLabel(w.periodStartMsk,w.periodEndMsk,w.label)}</option>)}{!weeks.length&&<option value="">Нет доступных недель</option>}</select></label>
        <button type="button" aria-label="Следующая неделя" disabled={index===0} onClick={()=>changeWeek(weeks[index-1]?.weekKey ?? '')}>›</button>
      </div>
    </header>
    <div className="t-strip">
      <div className="t-status" data-status={finalExample?'final':filled?'draft':'empty'}><i aria-hidden="true"/>{finalExample?(demo?'Состав в примере':'Состав опубликован'):filled?'Черновик · не опубликовано':'Нет данных'} {demo&&<span className="t-demo">ДЕМО</span>}</div>
      <span className="t-coverage">{filled}/11 позиций</span>
      {finalExample&&<><button type="button" disabled={alreadyPlayed} data-team-action="present" onClick={present}>{alreadyPlayed?'Состав уже представлен':<><svg className="t-play" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1l9 5-9 5z"/></svg>Представить состав</>}</button><button ref={skip} data-team-action="skip" type="button" hidden={!showing} onClick={()=>finish(true)}>Пропустить</button></>}
    </div>
    <div className="t-sr" role="status">{statusMessage}</div>
    {!!week&&filled>0 ? <div className="t-grid">
      <section className={'t-pitch'+(showing?' t-reveal':'')} aria-label="Расстановка 4-3-3">
        <div className="t-pitchbrand"><TeamIcon/><strong>4–3–3</strong><span>СТАРТОВЫЙ<br/>СОСТАВ</span></div>
        <FieldMarkings/>
        {LINES.map(([label,slots],i)=><div className="t-formation" data-team-line={String(i)} role="group" aria-label={label} key={label}>
          {slots.map(key=>{
            const entry = week.slots.find(s=>s.slot===key);
            if(!entry?.player) return <span className="t-slot t-unfilled" key={key}><span>{SLOT_LABELS[key]}</span><small>Нет данных</small></span>;
            const person=entry.player;
            return <button key={key} className="t-slot" type="button" aria-pressed={active?.slot===key} aria-label={[person.playerName,person.teamName,entry.label].filter(Boolean).join(', ')} onClick={()=>{if(showing)finish();setSlot(key);if(window.matchMedia('(max-width:760px)').matches)detail.current?.scrollIntoView({block:'nearest',behavior:'instant'});}}>
              <Portrait player={person} compact/><span className="t-slotpos">{SLOT_LABELS[key]}</span><span className="t-slotname">{nameFor(person)}</span>
            </button>;
          })}
        </div>)}
      </section>
      <aside className="t-detail" ref={detail} aria-label="Разбор футболиста" aria-live="polite">
        {p && active ? <>
          <div className="t-spot"><div className="t-spotbg" aria-hidden="true">{SLOT_LABELS[active.slot]}</div><Portrait player={p} compact={false}/><div className="t-spotid"><span className="t-eyebrow">{active.label}</span><h3>{p.playerName}</h3><span className="t-club">{p.teamName ?? 'Клуб не указан'}</span>{owned&&<span className="t-owned">В вашей коллекции</span>}</div></div>
          <div className="t-breakdown"><h4>Выступление</h4><dl><div><dt>Средний множитель</dt><dd>×{number(p.avgPerformanceMultiplier)}</dd></div><div><dt>Игровое время, мин</dt><dd>{number(p.totalMinutes)}</dd></div>{teamOfWeek?.criteriaStatus==='approved'&&<div><dt>Оценка отбора</dt><dd>{number(p.score)}</dd></div>}</dl><h4>{finalExample?'Почему в составе':'Почему в черновике'}</h4><p>Подтверждённых матчей: {number(p.confirmedMatches)}. {p.matchLabels.length?'Матчи: '+p.matchLabels.join('; ')+'.':'Доступна подтверждённая статистика выступления.'}</p><small>{!demo?'По подтверждённым выступлениям недели.':teamOfWeek?.criteriaStatus!=='approved'?'Критерии отбора не утверждены. Статистика демонстрационная.': 'Статистика демонстрационная.'}</small></div>
        </> : <div className="t-breakdown">Выберите футболиста на поле.</div>}
      </aside>
    </div> : <section className="t-empty"><TeamIcon/><span className="t-eyebrow">Состав недоступен</span><h3>На эту неделю нет состава</h3><p>Выберите другую неделю. Отсутствие данных не означает, что игроки не выступали.</p>{week?.coverageNote&&<p>{week.coverageNote}</p>}</section>}
    <footer className="t-note">Информационный состав. Карточки не выдаются и не добавляются в коллекцию. {week?.coverageNote}</footer>
  </section>;
}

