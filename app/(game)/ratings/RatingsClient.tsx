'use client';

import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { FutCard } from '@/components/cards/FutCard';
import { ChristmasIdentityLayers } from '@/components/art12/ChristmasIdentityLayers';
import type { ChristmasEquipment } from '@/lib/secret-wish/identity';
import { dayResultDieLabel, formatDayAccuracy } from '@/lib/game/day-results';
import { formatAccuracy, type RatingRow } from '@/lib/game/scoring';
import type { ClosedMatchdayOption } from '@/lib/repo/matchday-results';
import type { CardRarity, MatchdayResultView, OwnedCardView } from '@/lib/types';
import './ratings-art9.css';

type Mode = 'distance' | 'points' | 'accuracy' | 'manager' | 'collector' | 'day';

export type Accuracy2View = {
  profileId: string; answered: number; correct: number; rawAccuracy: number | null;
  adjustedAccuracy: number | null; calibration: boolean; status: 'calibration' | 'rated'; minAnswers: number;
};
export type ManagerRatingView = {
  profileId: string; nickname: string; avatarUrl?: string | null; status: 'calibration' | 'rated';
  calibration: boolean; finalizedSlots: number; sumFinalizedMultipliers: number; managerScore: number | null; preliminary: boolean;
};
export type CollectorRatingView = {
  profileId: string; nickname: string; avatarUrl?: string | null; status: 'preliminary' | 'ready';
  calibration: boolean; uniqueOwned: number; uniqueCatalog: number; unresolvedOwned: number; collectorScore: number | null; preliminary: boolean;
};
export type CatchupPreview = {
  gameDate: string; pointsMultiplier: number; pointsGapPercent: number; pointsBand: string;
  top3AveragePoints: number; distanceGapPercent: number; distanceRewardTier: string; distanceCubesTotal: number;
  activeCount: number; preview: boolean;
};
type Standing = {
  profileId: string; nickname: string; avatarUrl?: string | null; christmasEquipment?: ChristmasEquipment;
  rank: number | null; value: number | null; status: 'confirmed' | 'preliminary' | 'insufficient';
  detail: string;
};
type Props = {
  rows: RatingRow[]; meId: string | null; closedDays: ClosedMatchdayOption[]; selectedDayId: string | null;
  dayResults: MatchdayResultView[]; preferDay?: boolean; accuracy2ById?: Record<string, Accuracy2View>;
  managerRows?: ManagerRatingView[]; collectorRows?: CollectorRatingView[]; catchupPreview?: CatchupPreview | null;
  ownedCards?: OwnedCardView[] | null; demo?: boolean; christmasEquipmentByProfile?:Record<string,ChristmasEquipment|undefined>;
};

const MODES = [
  { key: 'distance', label: 'Дистанция', title: 'Пройденная дистанция', color: '#8af1d5', unit: 'клеток',
    motif: 'M4 23h34M5 19c8-11 20-12 30-12M6 13c6-7 16-10 29-10M9 29l26-11',
    method: 'Текущая клетка игрового поля. При равной клетке учитывается время финиша, затем очки.' },
  { key: 'points', label: 'Очки', title: 'Набранные очки', color: '#eeda9e', unit: 'очков',
    motif: 'M5 6h32v24H5zM10 15h8m6 0h8M10 22h8m6 0h8',
    method: 'Начисленные очки участника. При равенстве учитывается дистанция.' },
  { key: 'accuracy', label: 'Прогнозы', title: 'Точность прогнозов', color: '#8abfff', unit: '%',
    motif: 'M21 5a14 14 0 1 0 14 14M21 11a8 8 0 1 0 8 8m-8 0L37 4m-7 0h7v7',
    method: 'Скорректированная точность с учётом средней точности лиги. До 50 ответов показатель отмечен как калибровочный.' },
  { key: 'day', label: 'Игровой день', title: 'Итоги игрового дня', color: '#ff9f87', unit: 'верно',
    motif: 'M4 28h34M7 23l10-10 7 3L35 5m-8 0h8v8',
    method: 'Количество верных прогнозов за выбранный закрытый игровой день. При равенстве учитывается точность.' },
  { key: 'manager', label: 'Менеджер', title: 'Эффективность менеджера', color: '#a8f3a5', unit: '%',
    motif: 'M5 10 21 5l16 5v15l-16 7L5 25zM5 10l16 7 16-7m-16 7v15M11 21l5 2m10 0 5-2',
    method: 'Сумма финальных множителей / (2 × число финальных учтённых слотов) × 100%. Минимум 20 слотов, до этого — калибровка. Учитывается максимальный доказанный уровень.' },
  { key: 'collector', label: 'Коллекционер', title: 'Рейтинг коллекционеров', color: '#d5b9ff', unit: '%',
    motif: 'M8 5h20v25H8zM29 9l8 3-6 19M13 21l5-8 5 8z',
    method: 'Уникальные футболисты во владении / уникальные футболисты в каталоге × 100%. Клубная и национальная карточка одного футболиста считаются одним футболистом.' },
] as const;
const RU = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const STATUSES = { confirmed: 'Подтверждено', preliminary: 'Предварительно', insufficient: 'Недостаточно данных' };
const RARITIES: { key: CardRarity; label: string; css: string }[] = [
  { key: 'common', label: 'Обычные', css: 'common' }, { key: 'rare', label: 'Редкие', css: 'rare' },
  { key: 'epic', label: 'Эпические', css: 'epic' }, { key: 'legend', label: 'Легендарные', css: 'legendary' },
];
const pad = (n: number) => String(n).padStart(2, '0');
const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
function formatGameDate(gameDate: string) {
  const d = new Date(`${gameDate}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? gameDate : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Moscow' });
}
function score(n: number | null, unit: string) {
  return finite(n) ? RU.format(n) + (unit === '%' ? '%' : '') : '—';
}
function Score({ row, unit }: { row: Standing; unit: string }) {
  return <>{score(row.value, unit)} {finite(row.value) && unit !== '%' && <small>{unit}</small>}</>;
}
function Avatar({ row }: { row: Pick<Standing, 'avatarUrl' | 'nickname' | 'christmasEquipment'> }) {
  return <span className="frl-avatar" aria-hidden="true"><span className="frl-person" />{row.avatarUrl && <img src={row.avatarUrl} alt="" width={256} height={256} decoding="async" className="frl-photo" onError={e => { e.currentTarget.hidden = true; }} />}<ChristmasIdentityLayers equipment={row.christmasEquipment}/></span>;
}
function PersonLink({ row, children, className }: { row: Standing; children: React.ReactNode; className?: string }) {
  return <Link href={`/profile/${encodeURIComponent(row.profileId)}`} className={className}>{children}</Link>;
}
function Podium({ rows, meId, unit }: { rows: Standing[]; meId: string | null; unit: string }) {
  const leaders = rows.filter(r => r.status === 'confirmed' && r.rank !== null && r.rank >= 1 && r.rank <= 3);
  if (!leaders.length) return <div className="frl-blank"><strong>Пьедестал ждёт результатов</strong><p>Здесь появятся участники с подтверждёнными местами.</p></div>;
  // Места являются исходными: предварительный #3 не заменяется участником #4.
  return <div className="frl-podium" aria-label="Три места пьедестала">
    {[1,2,3].map(rank => {
      const row = leaders.find(r=>r.rank===rank);
      return <article className={`frl-podium-cell frl-podium-${rank}${row?'':' frl-podium-pending'}`} key={rank}>
        <div className="frl-racing-number" aria-hidden="true">{pad(rank)}</div>
        {row ? <PersonLink row={row} className="frl-pilot">
          <Avatar row={row}/><div className="frl-pilot-info"><p>{rank === 1 ? 'Лидер' : `Место ${rank}`}</p>
            <h3>{row.nickname} {row.profileId === meId && <span className="frl-you">Вы</span>}</h3><div className="frl-score"><Score row={row} unit={unit}/></div>
          </div>
        </PersonLink> : <div className="frl-pilot"><span className="frl-avatar" aria-hidden="true"><span className="frl-person"/></span><div className="frl-pilot-info"><p>Место {rank}</p><h3>Не подтверждено</h3><div className="frl-score">—</div></div></div>}
      </article>;
    })}
  </div>;
}
function Header({ title, kicker, index, demo }: {title:string;kicker:string;index:string;demo:boolean}) {
  return <header className="frl-head"><div><p className="frl-overline">{kicker}</p><h1>{title}</h1>{demo && <p className="frl-caption">Демонстрационные данные</p>}</div><span className="frl-index" aria-hidden="true">{index}</span></header>;
}
function SectionHead({ kicker, title }: {kicker:string;title:string}) {
  return <div className="frl-sectionhead"><p className="frl-overline">{kicker}</p><h2>{title}</h2></div>;
}
function CollectionGallery({ cards, row, rows, meId, demo, onOpenRank, onBack }: { cards: OwnedCardView[] | null; row?: CollectorRatingView; rows: Standing[]; meId: string | null; demo: boolean; onOpenRank:()=>void; onBack:()=>void }) {
  const [rarity, setRarity] = useState<CardRarity | 'all'>('all');
  const [chosen, setChosen] = useState<string | null>(null);
  const uniqueCards = Array.from(new Map((cards ?? []).map(c => [c.id, c])).values());
  const filtered = uniqueCards.filter(c=>rarity==='all' || c.rarity===rarity);
  const featured = rarity === 'all' ? RARITIES.flatMap(r=>{const c=filtered.find(x=>x.rarity===r.key);return c?[c]:[];}) : filtered.slice(0, 4);
  const selected = featured.find(c=>c.id===chosen);
  const completion = finite(row?.collectorScore) ? Math.min(100,Math.max(0,row.collectorScore)) : null;
  return <section className="fr-leaders frl-collector" style={{'--frl-accent':'#d5b9ff'} as CSSProperties}>
    <div className="frl-stage frl-gallery-stage">
      <Header title="Коллекционер" kicker="Дорога к вершине / Коллекции" index="06" demo={demo}/>
      <div className="frl-gallery">
        <div className="frl-collection-stats">
          <p className="frl-overline">Моя коллекция</p>
          <div className="frl-collection-number">{finite(row?.collectorScore) ? RU.format(row!.uniqueOwned) : '—'} {row?.uniqueCatalog ? <small>/ {RU.format(row.uniqueCatalog)}</small>:null}</div>
          <p className="frl-caption">Уникальных футболистов {row?.preliminary ? '· предварительно' : ''}</p>
          {completion!==null && <div className="frl-rail" role="meter" aria-label="Доля собранного каталога" aria-valuenow={completion} aria-valuemin={0} aria-valuemax={100}><span style={{'--frl-fill':`${completion}%`} as CSSProperties}/></div>}
          <nav className="frl-rarity-filter" aria-label="Редкости"><button type="button" data-rarity="all" aria-pressed={rarity==='all'} onClick={()=>{setRarity('all');setChosen(null);}}>Вся витрина</button>
            {RARITIES.map(r=><button type="button" key={r.key} data-rarity={r.key} aria-pressed={rarity===r.key} onClick={()=>{setRarity(r.key);setChosen(null);}}><i className={`frl-rarity-${r.css}`} aria-hidden="true"/><span>{r.label}</span><strong>{cards===null?'—':RU.format(uniqueCards.filter(c=>c.rarity===r.key).length)}</strong></button>)}</nav>
          <p className="frl-caption frl-rarity-description">Счётчики редкости — уникальные карточки; общий показатель — футболисты.</p>
        </div>
        <div className="frl-museum">
          <div className="frl-gallery-label"><span>Витрина</span><strong>{rarity==='all'?'Избранное из коллекции':RARITIES.find(r=>r.key===rarity)?.label}</strong></div>
          {featured.length ? <div className="frl-exhibit">{featured.map(c=><div className="frl-plinth" key={c.id}><div className="frl-cardbox"><FutCard card={c} size="sm" interactive={false} className="art9-gallery-card"/></div><button type="button" className="frl-card-label" aria-pressed={chosen===c.id} onClick={()=>setChosen(chosen===c.id?null:c.id)}>{c.playerName}</button></div>)}</div> :
          <div className="frl-blank"><strong>{cards===null?'Коллекция недоступна':'В этой подборке нет карточек'}</strong><p>{cards===null?'Данные владения не получены.':'Другие редкости можно открыть слева или сверху.'}</p></div>}
          {selected && <div className="frl-inscription" aria-live="polite"><strong>{selected.playerName}</strong><span>{selected.clubName || selected.nationalTeam} · {selected.position ?? selected.roleGroup}</span><button type="button" onClick={()=>setChosen(null)}>Скрыть сведения</button></div>}
        </div>
      </div>
    </div>
    <div className="frl-collect-foot"><SectionHead kicker="Лидеры сезона" title="Первый ряд"/><div className="frl-collect-actions"><button type="button" onClick={onBack}>Все рейтинги</button><button type="button" onClick={onOpenRank}>Открыть рейтинг <span aria-hidden="true">→</span></button><Link href="/collection">Моя коллекция</Link></div></div>
    <Podium rows={rows} meId={meId} unit="%"/>
  </section>;
}
function distanceRewardLabel(tier:string):string {
  return ({wood_1:'1 деревянный кубик',silver_1:'1 серебряный кубик',silver_2:'2 серебряных кубика',silver_3:'3 серебряных кубика'} as Record<string,string>)[tier] ?? 'нет награды';
}
function CatchupDetails({ data }: { data: CatchupPreview }) {
  return <details className="frl-method art9-catchup"><summary>Компенсация отставания · предварительный расчёт</summary><dl>
    <dt>Игровой день</dt><dd>{formatGameDate(data.gameDate)}</dd><dt>Ваш множитель очков</dt><dd>×{data.pointsMultiplier.toFixed(2)}</dd><dt>Отставание по очкам</dt><dd>{score(data.pointsGapPercent,'%')}</dd><dt>Ориентир топ-3 (очки)</dt><dd>{data.top3AveragePoints.toFixed(1)}</dd><dt>Отставание по дистанции</dt><dd>{score(data.distanceGapPercent,'%')}</dd><dt>Компенсация дистанции</dt><dd>{distanceRewardLabel(data.distanceRewardTier)}</dd><dt>Активных участников</dt><dd>{data.activeCount}</dd>
  </dl><p>Множитель применяется только к правильным прогнозам, точным счетам и бонусам карточек. Достижения не умножаются. Значения показаны как предварительный расчёт по текущему снимку.</p></details>;
}

export function RatingsClient({rows, meId, closedDays,selectedDayId,dayResults,preferDay=false,accuracy2ById={},managerRows=[],collectorRows=[],catchupPreview=null,ownedCards=null,demo=false,christmasEquipmentByProfile={}}: Props) {
  const params=useSearchParams(),router=useRouter(),pathname=usePathname();
  const rawMode=params.get('mode');
  const mode: Mode=rawMode==='collection'?'collector':MODES.some(x=>x.key===rawMode)?rawMode as Mode:preferDay?'day':'distance';
  const gallery=params.get('tab')==='collector';
  const discipline=MODES.find(d=>d.key===mode) ?? MODES[0]!;
  const tabs=useRef<(HTMLButtonElement|null)[]>([]);
  const [picks,setPicks]=useState<Partial<Record<Mode,string[]>>>({});
  const [note,setNote]=useState('');
  function navigate(next:Mode, galleryView=false) {
    const nextParams=new URLSearchParams(params.toString());
    nextParams.set('mode',next);
    nextParams.delete('view');
    if(galleryView)nextParams.set('tab','collector');else nextParams.delete('tab');
    if(next!=='day')nextParams.delete('day');
    setNote('');
    // Все категории уже загружены из единого payload; не повторяем серверную выборку при смене вкладки.
    window.history.replaceState(null,'',`${pathname}?${nextParams.toString()}`);
  }
  function moveTab(e:KeyboardEvent<HTMLButtonElement>,i:number) {
    const next=e.key==='ArrowRight'?(i+1)%MODES.length:e.key==='ArrowLeft'?(i+MODES.length-1)%MODES.length:e.key==='Home'?0:e.key==='End'?MODES.length-1:-1;
    if(next<0 || !MODES[next])return;
    e.preventDefault();navigate(MODES[next]!.key);tabs.current[next]?.focus();
  }
  const collectorStandings:Standing[]=[...collectorRows].sort((a,b)=>(b.collectorScore??-1)-(a.collectorScore??-1)||b.uniqueOwned-a.uniqueOwned||a.profileId.localeCompare(b.profileId)).map((r,i)=>({...r,christmasEquipment:christmasEquipmentByProfile[r.profileId],rank:i+1,value:r.collectorScore,status:r.collectorScore===null?'insufficient':r.preliminary?'preliminary':'confirmed',detail:`${r.uniqueOwned} / ${r.uniqueCatalog || '—'} футболистов${r.unresolvedOwned?` · ${r.unresolvedOwned} не сопоставлено`:''}`}));
  let standings: Standing[];
  if(mode==='collector') standings=collectorStandings;
  else if(mode==='manager') standings=[...managerRows].sort((a,b)=>(b.managerScore??-1)-(a.managerScore??-1)||b.finalizedSlots-a.finalizedSlots||a.profileId.localeCompare(b.profileId)).map((r,i)=>({...r,rank:i+1,value:r.managerScore,status:r.managerScore===null?'insufficient':r.preliminary||r.calibration?'preliminary':'confirmed',detail:`${r.finalizedSlots} слотов · сумма × ${RU.format(r.sumFinalizedMultipliers)}${r.calibration?' · калибровка':''}`}));
  else if(mode==='day') standings=dayResults.map(r=>({...r,rank:r.rank??null,value:r.correct,status:r.rank===undefined?'insufficient':'confirmed',detail:`${r.correct}/${r.total} · ${formatDayAccuracy(r.correct,r.total)} · ${dayResultDieLabel(r.dieTier)??'без кубика'}${r.bonusHit?' (+бонус)':''}`}));
  else if(mode==='accuracy') standings=[...rows].sort((a,b)=>(accuracy2ById[b.profileId]?.adjustedAccuracy??-1)-(accuracy2ById[a.profileId]?.adjustedAccuracy??-1)||b.answered-a.answered||b.correct-a.correct).map((r,i)=>{const a=accuracy2ById[r.profileId];return {...r,rank:i+1,value:finite(a?.adjustedAccuracy)?a.adjustedAccuracy*100:null,status:!finite(a?.adjustedAccuracy)?'insufficient':a?.calibration?'preliminary':'confirmed',detail:`${r.correct}/${r.answered} · обычная ${formatAccuracy(r.accuracy)}${a?.calibration?` · калибровка до ${a.minAnswers}`:''}`};});
  else standings=(mode==='points'?[...rows].sort((a,b)=>a.pointsRank-b.pointsRank):rows).map(r=>({...r,rank:mode==='points'?r.pointsRank:r.distanceRank,value:mode==='points'?r.points:r.position,status:'confirmed',detail:mode==='points'?`Клетка ${r.position}`:r.finishedAt?`Финиш ${new Date(r.finishedAt).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'})}`:'В пути'}));
  standings=standings.map(r=>({...r,christmasEquipment:christmasEquipmentByProfile[r.profileId]}));
  const own=standings.find(r=>r.profileId===meId);
  const selected=picks[mode]??(own?[own.profileId]:[]);
  const compared=selected.flatMap(id=>{const r=standings.find(x=>x.profileId===id);return r?[r]:[];});
  function toggle(id:string) {
    let next:string[];
    if(selected.includes(id)){next=selected.filter(x=>x!==id);setNote('Участник убран из сравнения.');}
    else if(selected.length===2){next=selected[0]===meId?[selected[0]!,id]:[id,selected[1]!];setNote('Участник заменён в сравнении.');}
    else {next=[...selected,id];setNote('Участник добавлен в сравнение.');}
    setPicks(old=>({...old,[mode]:next}));
  }
  const max=Math.max(1,...standings.filter(r=>r.status==='confirmed'&&finite(r.value)).map(r=>r.value!));
  const diff=compared.length===2 && compared.every(r=>r.status==='confirmed'&&finite(r.value))?Math.abs(compared[0]!.value!-compared[1]!.value!):null;
  const navigation=<><nav className="art9-ratings-navigation" aria-label="Раздел рейтингов"><button type="button" aria-pressed={!gallery} onClick={()=>navigate(gallery?'distance':mode)}>Турнирные таблицы</button><button type="button" aria-pressed={gallery} onClick={()=>navigate('collector',true)}>Коллекционер</button></nav>{demo&&<p className="art9-ratings-demo">Демонстрационные данные · не связаны с игрой</p>}</>;
  if(gallery) return <div className="art9-leader-container fr74-content" data-art-screen="collector">{navigation}<CollectionGallery cards={ownedCards} row={collectorRows.find(r=>r.profileId===meId)} rows={collectorStandings} meId={meId} demo={demo} onOpenRank={()=>navigate('collector')} onBack={()=>navigate('distance')}/></div>;
  return <div className="art9-leader-container fr74-content" data-art-screen="rankings">
    {navigation}
    <section className="fr-leaders frl-rankings" data-leaders-view="rankings" style={{'--frl-accent':discipline.color} as CSSProperties}>
      <div className="frl-stage">
        <Header title="Рейтинги" kicker="Дорога к вершине / Участники" index={pad(MODES.findIndex(d=>d.key===mode)+1)} demo={demo}/>
        <nav className="frl-disciplines" aria-label="Категории рейтингов">{MODES.map((d,i)=><button key={d.key} type="button" aria-pressed={d.key===mode} ref={el=>{tabs.current[i]=el;}} onClick={()=>navigate(d.key)} onKeyDown={e=>moveTab(e,i)}><svg viewBox="0 0 42 36" aria-hidden="true"><path d={d.motif}/></svg><span>{d.label}</span></button>)}</nav>
        <div className="frl-board-title"><div><p className="frl-overline">Табло лидеров</p><h2>{discipline.title}</h2></div>{own?.rank && own.status==='confirmed' ? <div className="frl-own">Ваша позиция <strong>#{own.rank}</strong></div>:null}</div>
        {mode==='day' && closedDays.length>0 && <label className="art9-rating-day">Игровой день<select value={selectedDayId??''} onChange={e=>{const p=new URLSearchParams(params.toString());p.set('mode','day');p.set('day',e.target.value);router.push(`${pathname}?${p.toString()}`,{scroll:false});}}>{closedDays.map(d=><option key={d.id} value={d.id}>{formatGameDate(d.gameDate)}</option>)}</select></label>}
        {mode==='collector' && <button type="button" className="art9-open-gallery" onClick={()=>navigate('collector',true)}>Витрина коллекции →</button>}
        <Podium rows={standings} meId={meId} unit={discipline.unit}/>
      </div>
      <details className="frl-method"><summary>Как читать этот рейтинг</summary><p>{discipline.method}</p></details>
      <div className="frl-workbench">
        <section className="frl-table-wrap" aria-label="Участники">
          <SectionHead title="Таблица участников" kicker={mode==='day'&&selectedDayId?formatGameDate(closedDays.find(d=>d.id===selectedDayId)?.gameDate??''):'Сводка сезона'}/>
          {standings.length?<div className="frl-table-data" role="table" aria-label={discipline.title}>
            <div className="frl-row frl-rowlabel" role="row"><span role="columnheader">Место</span><span role="columnheader">Участник</span><span role="columnheader">Итог</span><span role="columnheader" className="frl-sr">Действие</span></div>
            {standings.map(r=><div className={`frl-row ${r.profileId===meId?'frl-current':''}`} role="row" aria-current={r.profileId===meId||undefined} key={r.profileId}>
              <div role="cell" className="frl-pos">{r.rank!==null&&r.status==='confirmed'?pad(r.rank):'—'}</div>
              <div role="cell" className="frl-user"><Avatar row={r}/><div><PersonLink row={r}><strong>{r.nickname} {r.profileId===meId&&<span className="frl-you">Вы</span>}</strong></PersonLink><small className={r.status==='confirmed'?'':'frl-wait'}>{r.status!=='confirmed'?`${STATUSES[r.status]} · `:''}{r.detail}</small></div></div>
              <div role="cell" className="frl-result"><Score row={r} unit={discipline.unit}/></div>
              <div role="cell"><button type="button" className="frl-compare-button" aria-label={`Сравнение: ${r.nickname}`} aria-pressed={selected.includes(r.profileId)} onClick={()=>toggle(r.profileId)}><span aria-hidden="true">{selected.includes(r.profileId)?'✓':'+'}</span></button></div>
            </div>)}
          </div>:<div className="frl-blank"><strong>{mode==='day'&&!closedDays.length?'Пока нет закрытых дней':'В таблице пока нет записей'}</strong><p>Источник не передал показатели.</p></div>}
        </section>
        <aside className="frl-compare" aria-label="Сравнение участников">
          <SectionHead kicker="Один на один" title="Сравнение"/>
          <div className="frl-compare-area" aria-live="polite">
            {compared.length?compared.map(r=><div className="frl-comparator" key={r.profileId}><div><Avatar row={r}/><strong>{r.nickname} {r.profileId===meId&&<span className="frl-you">Вы</span>}</strong></div><div className="frl-compare-score"><Score row={r} unit={discipline.unit}/></div><span>{r.rank!==null&&r.status==='confirmed'?`Место #${r.rank}`:STATUSES[r.status]}</span>{r.status==='confirmed'&&finite(r.value)&&<i aria-hidden="true"><b style={{'--frl-fill':`${Math.max(0,Math.min(100,r.value/max*100))}%`} as CSSProperties}/></i>}</div>):<p>Пока никто не выбран.</p>}
            {diff!==null&&<p className="frl-delta">Разница <strong>{RU.format(diff)} {discipline.unit==='%'?'п. п.':discipline.unit}</strong></p>}
          </div>
          <p className="frl-side-note">До двух участников. Нажмите «+» напротив имени, чтобы изменить пару.</p><p className="frl-sr" role="status">{note}</p>
        </aside>
      </div>
      {catchupPreview&&mode!=='day'&&<CatchupDetails data={catchupPreview}/>}
    </section>
  </div>;
}
