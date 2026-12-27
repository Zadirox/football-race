'use client';

import {useCallback,useEffect,useId,useRef,useState, type CSSProperties, type PointerEvent as ReactPointerEvent} from 'react';
import type {MagicCoreAction,MagicCoreView} from '@/lib/repo/trials/magic-core';
import {magicCoreRingAngle} from '@/lib/repo/trials/magic-core';
import {MagicCoreThree,type CoreMood} from './MagicCoreThree';
import styles from './magic-core.module.css';

const PHASES = [
  {name:'Пробуждение',color:'#83efff',dark:'#16405d',sub:'Найди ритм ядра',detail:'Попади в светящуюся дугу, когда указатель с ней совпадёт.'},
  {name:'Искажение',color:'#c7a2ff',dark:'#392456',sub:'Не доверяй миражам',detail:'Кольца вращаются независимо. Различай сплошную цель и ложную штриховку.'},
  {name:'Перегрузка',color:'#ff6a8b',dark:'#671d34',sub:'Отрази разряды',detail:'Во время разряда парируй, как только волна достигнет защитной дуги.'},
  {name:'Последний шанс',color:'#ffe2a0',dark:'#554121',sub:'Три попадания подряд',detail:'Не сбивай финальную серию. Ошибка расходует запас прочности.'},
] as const;
const ROMAN=['I','II','III','IV'];
const COMPACT=['Старт','Мираж','Разряд','Финал'];
const CENTER=240;
const RADII=[118,162,205];
const EVENT_TEXT={ready:'Наблюдай за движением',hit:'Точное попадание',perfect:'Идеальное попадание',parry:'Разряд отражён',miss:'Мимо цели',fake:'Ложная зона',wrong:'Не то кольцо',overdrive:'Перегрузка под контролем',phase:'Новая фаза'} as const;
const GOOD=['hit','perfect','parry','overdrive','phase'];
const BAD=['miss','fake','wrong'];
const point=(radius:number,deg:number)=>{const a=(deg-90)*Math.PI/180;return [CENTER+radius*Math.cos(a),CENTER+radius*Math.sin(a)] as const;};
function arc(radius:number,mid:number,half:number){const a=point(radius,mid-half),b=point(radius,mid+half);return `M${a[0]} ${a[1]}A${radius} ${radius} 0 ${half*2>180?1:0} 1 ${b[0]} ${b[1]}`;}
const timeText=(ms:number)=>{const v=Math.max(0,Math.ceil(ms/1000));return `${Math.floor(v/60)}:${String(v%60).padStart(2,'0')}`;};
const eventFlash=(event:string):CoreMood['flash']=>BAD.includes(event)?'bad':event==='perfect'||event==='overdrive'?'perfect':event==='parry'?'parry':GOOD.includes(event)?'good':'none';
function ringName(ring:number){return `${ROMAN[ring]??ring+1} кольцо`;}

function Rune({index,x,y,large=false}:{index:number;x:number;y:number;large?:boolean}){
  const glyphs=['M0 -7L0 7 M-6 -4L6 4 M-6 4L6 -4','M0 -7L6 0L0 7L-6 0Z M-3 0H3','M-6 5L0 -7L6 5 M-3 1H3','M-6 -4L0 2L6 -4 M0 2V7','M-6 6L0 0L6 6 M0 0V-7','M-6 -4L0 -7L6 -4V4L0 7L-6 4Z M0 -7V7'];
  return <g transform={`translate(${x} ${y}) scale(${large?1.15:.72})`}><path d={glyphs[index%glyphs.length]} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></g>;
}

type ArenaProps={view:MagicCoreView|null;now:()=>number;onAct:(action:MagicCoreAction)=>void;pending?:boolean;muted?:boolean;reducedMotion?:boolean;practice?:boolean;exhausted?:boolean;restored?:boolean;};

/** The client paints the exact server-owned timing geometry. Input only contains
 * the chosen ring/slot, never a client timestamp, computed hit or victory flag. */
export function MagicCoreArena({view,now,onAct,pending=false,reducedMotion=false,practice=false,exhausted=false,restored=false}:ArenaProps){
  const scope=useId().replace(/:/g,'');
  const root=useRef<HTMLDivElement>(null), svg=useRef<SVGSVGElement>(null);
  const refs=useRef<Array<SVGGElement|null>>([]), radial=useRef<SVGCircleElement>(null), breath=useRef<SVGCircleElement>(null);
  const freeze=useRef<{slot:number;at:number}|null>(null);
  const live=useRef({view,now,onAct,pending});live.current={view,now,onAct,pending};
  const [clock,setClock]=useState(()=>now()),[pulse,setPulse]=useState(0),[low,setLow]=useState(false),[prefersReduced,setPrefersReduced]=useState(false);
  const stageRef=useRef<1|2|3|4>(1), slotEvent=useRef(''), pulseAt=useRef(-Infinity);
  const localLock=useRef<number|null>(null);
  const playing=view?.phase==='core';const active=playing?view:null;
  if(active) stageRef.current=active.stage;
  const stage=active?.stage??stageRef.current, meta=PHASES[stage-1]!;
  const won=view?.phase==='done'&&view.result.won,lost=view?.phase==='done'&&!view.result.won,perfect=view?.phase==='done'&&view.result.perfect;
  const reduced=reducedMotion||prefersReduced;
  const colors = { '--mc-accent':perfect?'#ffe09a':meta.color, '--mc-dark':meta.dark, '--mc-flare':String(pulse)} as CSSProperties;
  useEffect(()=>{
    const m=window.matchMedia('(prefers-reduced-motion: reduce)');const sync=()=>setPrefersReduced(m.matches);sync();m.addEventListener('change',sync);return()=>m.removeEventListener('change',sync);
  },[]);
  useEffect(()=>{if(!pending) localLock.current=null;},[pending,active?.slot,active?.slotResolved]);
  useEffect(()=>{
    let raf=0,last=0,stopped=false;
    function frame(ms:number){
      if(stopped)return;
      raf=requestAnimationFrame(frame);
      if(document.hidden)return;
      const v=live.current.view,t=live.current.now();
      const core=v?.phase==='core'?v:null;
      if(core){
        if(core.slotResolved){if(freeze.current?.slot!==core.slot)freeze.current={slot:core.slot,at:BAD.includes(core.lastEvent)?t:core.hitAt};}else freeze.current=null;
        const d=Math.max(0,Math.min(core.slotEndAt-core.slotStartAt,(freeze.current?.at??t)-core.slotStartAt));
        for(const [i,r] of core.rings.entries()) refs.current[i]?.setAttribute('transform',`rotate(${magicCoreRingAngle(r,d)} ${CENTER} ${CENTER})`);
        const remain=Math.max(0,Math.min(1,(core.slotEndAt-t)/(core.slotEndAt-core.slotStartAt||1)));
        const near=!core.slotResolved&&Math.abs(t-core.hitAt)<=650;
        const open=Math.abs(t-core.hitAt)<=core.toleranceMs&&!core.slotResolved;
        root.current?.setAttribute('data-hit-window',open?'open':'closed');
        svg.current?.setAttribute('data-near',near?'true':'false');
        if(radial.current)radial.current.setAttribute('stroke-dasharray',`${Math.max(0,remain)*1410} 1410`);
        if(breath.current){const radius=40+Math.max(0,Math.min(1.43,(t-core.slotStartAt)/(core.hitAt-core.slotStartAt||1)))*69;
          breath.current.setAttribute('r',String(radius));breath.current.setAttribute('opacity',core.kind==='parry'&&!core.slotResolved?String(open?1:near?.85:.22):'0');}
        const key=`${core.slot}:${core.slotResolved}:${core.lastEvent}:${core.stage}`;
        if(key!==slotEvent.current){
          if(slotEvent.current && (core.slotResolved || core.lastEvent==='phase' || core.lastEvent==='overdrive')) pulseAt.current=ms;
          slotEvent.current=key;
        }
      } else if(v?.phase==='done'&&slotEvent.current!=='done') {slotEvent.current='done';pulseAt.current=ms;}
      if(ms-last>65){last=ms;setClock(t);setPulse(Math.max(0,1-(ms-pulseAt.current)/900));}
    }
    raf=requestAnimationFrame(frame);return()=>{stopped=true;cancelAnimationFrame(raf);};
  },[]);
  const send=useCallback((kind:'hit'|'parry',ring?:number)=>{
    const {view:v,onAct:act,pending:busy,now:stamp}=live.current;
    if(v?.phase!=='core'||v.slotResolved||busy||localLock.current===v.slot||document.hidden||stamp()>=v.slotEndAt||stamp()<v.slotStartAt)return;
    localLock.current=v.slot;
    if(kind==='hit'){
      if(ring===undefined||!v.rings.some(r=>r.index===ring)){localLock.current=null;return;}
      act({slot:v.slot,type:'hit',ring});
    }else act({slot:v.slot,type:'parry'});
  },[]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||live.current.view?.phase!=='core')return;
      if(e.target instanceof HTMLElement&&(e.target.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)||e.target.closest('[data-testid=magic-low-mode]')||e.target.closest('button')&&!root.current?.contains(e.target)))return;
      const n=/^(Digit|Numpad)[1-3]$/.test(e.code)?Number(e.code.slice(-1))-1:/^[1-3]$/.test(e.key)?Number(e.key)-1:null;
      if(n!==null){e.preventDefault();send('hit',n);}
      else if(e.code==='Space'||e.key===' '){e.preventDefault();send('parry');}
    };window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[send]);
  const buttonPointer=(e:ReactPointerEvent<HTMLButtonElement>,kind:'hit'|'parry',i?:number)=>{
    if(e.button!==0)return;e.preventDefault();send(kind,i);
  };
  const disabled=!active||active.slotResolved||pending;
  const checkingInput=!!active&&!active.slotResolved&&pending&&localLock.current===active.slot;
  const flash=active?eventFlash(active.lastEvent):restored?'good':perfect?'perfect':won?'good':lost?'bad':'none';
  const mood:CoreMood={stage,color:restored?'#83efff':perfect?'#ffcd76':lost?(exhausted?'#54465a':'#ad465e'):stage===3?'#e93656':stage===4?'#e5e9f4':meta.color,flash,intensity:pulse,won:!!won,lost:!!lost&&!restored,perfect:!!perfect,overdrive:active?.overdrive,parryActive:active?.kind==='parry'&&!active.slotResolved};
  const ringCount=active?.rings.length??(stage===1?1:stage===2?2:3);
  const status=active?.slotResolved?'Действие зафиксировано':active?.kind==='parry'?'Разряд — приготовься парировать':active?.overdrive?'Форсаж: ядро замедлено':EVENT_TEXT[active?.lastEvent??'ready'];
  const showOutcome=!!won||!!lost;
  return <section ref={root} className={styles.arena} style={colors} data-testid="magic-core-arena" data-core-stage={stage} data-current-slot={active?.slot??''} data-hit-window="closed" data-exhausted={lost&&exhausted?'true':undefined} data-result={restored?'restored':perfect?'perfect':won?'won':lost?'lost':undefined} data-reduced={reduced?'true':'false'} data-low={low?'true':'false'} aria-label="Магическое ядро" tabIndex={0}>
    <header className={styles.hud}>
      <div className={styles.phaseTitle}><span className={styles.chapter}>06 · {practice?'ТРЕНИРОВКА':'СЕРДЦЕ ГОРОДА'}</span><strong>Магическое ядро</strong><span className={styles.phaseName}>{ROMAN[stage-1]} · {meta.name}</span></div>
      <div className={styles.steps} aria-label={`Фаза ${stage} из 4`}>{PHASES.map((p,i)=><div key={p.name} className={styles.step} data-state={won||i+1<stage?'complete':i+1===stage?'active':'locked'}><span>{i+1<stage?'✓':ROMAN[i]}</span><small className={styles.stepFull}>{p.name}</small><small className={styles.stepShort}>{COMPACT[i]}</small></div>)}</div>
      <div className={styles.integrity}>{showOutcome?<><span>РЕЗУЛЬТАТ</span><strong className={styles.terminalState}>{restored?'Готово':won?'Победа':'Поражение'}</strong></>:<><span>ПРОЧНОСТЬ</span><div className={styles.lives} aria-label={`Ошибок ${active?.errors??0} из 4`}>{[0,1,2,3].map(i=><i key={i} data-alive={i<4-(active?.errors??0)} />)}</div><small>{active?Math.max(0,3-active.errors):3} допустимых ошибок</small></>}</div>
    </header>
    <div className={styles.stage}>
      <div className={styles.backdrop}/><div className={styles.stageTint}/>
      <div className={styles.stageMeta}><span>СОСТОЯНИЕ ЯДРА</span><strong>{showOutcome?restored?'Восстановлено':won?'Стабилизировано':'Разрушено':active?.overdrive?'ФОРСАЖ':meta.sub}</strong><p>{showOutcome?(restored?'Новая серия доступна.':perfect?'Ни одной ошибки.':won?'Город снова в безопасности.':'Энергия вышла из-под контроля.'):meta.detail}</p></div>
      <div className={styles.rightMeta}>{!showOutcome&&<><span>{stage===4?'ФИНАЛЬНАЯ СЕРИЯ':'ЦЕЛЬ ФАЗЫ'}</span><strong data-testid="magic-phase-hits">{active?.hits??0}<small> / {active?.goal??(stage===4?3:5)}</small></strong><div className={styles.completion}><i style={{width:`${active?Math.min(100,active.hits/(active.goal||1)*100):won?100:0}%`}}/></div><span className={styles.clockLabel}>ВРЕМЯ</span><b data-testid="magic-core-time" className={styles.timer}>{active?(clock?timeText(active.deadlineAt-clock):'—:—'):view?.phase==='countdown'&&clock?String(Math.max(1,Math.ceil((view.playAt-clock)/1000))):'—:—'}</b></>}<button type="button" className={styles.quality} data-testid="magic-low-mode" aria-pressed={low} onClick={()=>setLow(v=>!v)}>{low?'◈ Облегчённый':'◈ 3D'}<small> · Графика</small></button></div>
      <div className={styles.atmosphere}/><div className={styles.distortion} aria-hidden="true" data-energized={active?.kind==='parry'&&!active.slotResolved?'true':'false'} />
      <MagicCoreThree mood={mood} low={low} reduced={reduced} onUnavailable={()=>setLow(true)}/>
      <div className={styles.instrument}>
        <svg ref={svg} viewBox="0 0 480 480" className={styles.rings} aria-label="Кольца магического ядра" data-near="false">
          <defs><filter id={`${scope}-g`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><pattern id={`${scope}-fake`} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(40)"><path d="M0 0V6" stroke="#e8b8bf" strokeWidth="2" opacity=".8"/></pattern></defs>
          <circle cx="240" cy="240" r="225" className={styles.outerTrack}/><circle ref={radial} cx="240" cy="240" r="225" transform="rotate(-90 240 240)" className={styles.slotTrack} strokeDasharray="0 1410"/>
          {Array.from({length:48},(_,i)=>{const a=point(217,i*7.5),b=point(i%4===0?222:220,i*7.5);return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={styles.ticks}/>;})}
          {(active?.rings??[]).map((ring,i)=>{
            const r=RADII[i]??RADII[2]!, angle=magicCoreRingAngle(ring,Math.max(0,clock-(active?.slotStartAt??clock)));
            const target=!!active&&active.targetRing===ring.index;
            const width=Math.min(45,Math.max(2,Math.abs(ring.degreesPerSecond)*(active?.toleranceMs??100)/1000));
            const perfectWidth=Math.min(width,Math.max(1,Math.abs(ring.degreesPerSecond)*(active?.perfectMs??50)/1000));
            return <g key={ring.index} data-ring={ring.index} data-target={target?'true':'false'} data-valid={ring.valid?'true':'false'} className={styles.ringGroup}>
              <circle cx={CENTER} cy={CENTER} r={r} className={styles.ringShadow}/><circle cx={CENTER} cy={CENTER} r={r-7} className={styles.innerRing}/><circle cx={CENTER} cy={CENTER} r={r+6} className={styles.innerRing}/>
              {Array.from({length:12},(_,k)=>{const p=point(r,k*30+(i*7));return <Rune key={k} index={k+i} x={p[0]} y={p[1]} large={k%3===0}/>;})}
              {ring.fakeAngle!==null&&<g className={styles.fakeZone}><path d={arc(r,ring.fakeAngle,width)} stroke={`url(#${scope}-fake)`} strokeWidth="15" fill="none"/><path className={styles.fakeOutline} d={arc(r,ring.fakeAngle,width+.8)}/><text x={point(r-18,ring.fakeAngle)[0]} y={point(r-18,ring.fakeAngle)[1]} textAnchor="middle" dominantBaseline="middle">×</text></g>}
              {ring.valid&&active?.kind!=='parry'&&<g className={styles.targetZone} data-real-zone="true"><path d={arc(r,ring.targetAngle,width+2)} className={styles.targetHalo}/><path d={arc(r,ring.targetAngle,width)} className={styles.targetArc}/><path d={arc(r,ring.targetAngle,perfectWidth)} className={styles.perfectArc}/><path d={arc(r+10,ring.targetAngle,width+1)} className={styles.targetBracket}/><path d={arc(r-10,ring.targetAngle,width+1)} className={styles.targetBracket}/></g>}
              <g ref={el=>{refs.current[i]=el;}} transform={`rotate(${angle} ${CENTER} ${CENTER})`} className={styles.pointer}>
                <path d={`M240 ${CENTER-r-14} l8 10 -8 12 -8 -12 Z`} className={styles.pointerMarker} filter={`url(#${scope}-g)`}/><path d={`M240 ${CENTER-r-17}v-9`} className={styles.pointerBeam}/>
                <path d={`M236 ${CENTER-r-5}h8l-4 9Z`} fill="white"/>
              </g>
              <circle cx={CENTER} cy={CENTER} r={r} stroke="transparent" strokeWidth="31" fill="none" className={styles.ringClick} data-testid={`magic-ring-${ring.index}`} onPointerDown={(e)=>{if(e.button!==0)return;e.preventDefault();send('hit',ring.index);}}/>
            </g>;
          })}
          <circle ref={breath} className={styles.parryWave} cx={CENTER} cy={CENTER} r="40" opacity="0"/>
          {active?.kind==='parry'&&<g className={styles.parryShield}><circle cx="240" cy="240" r="109" strokeDasharray="7 5" fill="none"/><path d="M240 128l17 11-2 17-15 12-15-12-2-17Z"/></g>}
        </svg>
      </div>
      {active?.overdrive&&<span className={styles.overdrive}>OVERDRIVE <small>ФОРСАЖ</small></span>}
      <div className={styles.feedback} data-event={checkingInput?'none':flash} data-pulse={pulse>.04?'true':'false'} aria-live="polite">{checkingInput?'СВЕРЯЕМ ДЕЙСТВИЕ…':active?.lastEvent==='overdrive'?'ФОРСАЖ АКТИВИРОВАН':active?.slotResolved?EVENT_TEXT[active.lastEvent]:active?.kind==='parry'?'ПОДГОТОВЬ ПАРИРОВАНИЕ':active?status:null}</div>
      {(!view||view.phase==='countdown')&&<div className={styles.countdown}><span>ЯДРО ПРОБУЖДАЕТСЯ</span><strong>{view?.phase==='countdown'&&clock?Math.max(1,Math.ceil((view.playAt-clock)/1000)):'…'}</strong><small>Смотри на кольца</small></div>}
      {showOutcome&&<div className={styles.outcome} role="status" data-testid="magic-core-outcome"><small>{restored?'МАГИЯ ВЕРНУЛАСЬ':perfect?'БЕЗУПРЕЧНОЕ ПРОХОЖДЕНИЕ':won?'ЯДРО СТАБИЛИЗИРОВАНО':'ЯДРО РАЗРУШЕНО'}</small><strong>{restored?'Ядро восстановлено':perfect?'Золотой резонанс':won?'Город пробудился':exhausted?'Ядро исчерпано':'Энергия потеряна'}</strong>{perfect&&<blockquote>«Так… А ты точно кубокрут? Или тебя из другой игры занесло?» <cite>Кубыч</cite></blockquote>}<span>{restored?'Три новых шанса ждут тебя.':view?.phase==='done'?view.result.score:''}</span>{lost&&!restored&&<small className={styles.lossReason}>{view?.phase==='done'?view.result.reason:''}</small>}</div>}
      <div className={styles.cornerTL}/><div className={styles.cornerBR}/>
    </div>
    {!showOutcome&&<div className={styles.controls}>
      <div className={styles.legend}><span><i/> Цель</span><span><i/> Ложная</span><span><i/> Указатель</span>{active?.overdrive&&<span>Замедление активно</span>}</div>
      <div className={styles.inputRow}>
        {(active?.rings??Array.from({length:ringCount},(_,index)=>({index}))).map(r=><button type="button" key={r.index} data-testid={`magic-hit-${r.index}`} className={styles.hitButton} disabled={disabled} onPointerDown={e=>buttonPointer(e,'hit',r.index)} onClick={e=>{if(e.detail===0)send('hit',r.index);}}><kbd>{r.index+1}</kbd><span>{ringName(r.index)}</span></button>)}
        <button className={styles.parryButton} type="button" data-testid="magic-parry" data-active={active?.kind==='parry'?'true':'false'} disabled={disabled} onPointerDown={e=>buttonPointer(e,'parry')} onClick={e=>{if(e.detail===0)send('parry');}}><kbd>Пробел</kbd><span>Парировать</span></button>
      </div>
      <p className={styles.help}>{pending?'Сверяем действие…':showOutcome?'Результат завершён.':active?.slotResolved?'Дождись следующего импульса.':active?.kind==='parry'?'Нажми «Парировать», когда волна достигнет защитного кольца.':'Выбери кольцо мышью, касанием или клавишей 1–3, когда указатель войдёт в цель.'}</p>
    </div>}
  </section>;
}
export default MagicCoreArena;
