import {useEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from 'react'
import type {EggActivation} from '../winter-master/easter-eggs/types'
import type {KlykConfig} from '../winter-master/easter-eggs/klyk'
import {RevealFrame} from './RevealFrame'
import './klyk-reveal.css'
import {EGG_COPY68} from './egg-copy68'

type Props={play:EggActivation;config:KlykConfig;base:string;reduced:boolean;onClose:()=>void;onSkip?:()=>void;live:boolean;sharp?:boolean;offer?:ReactNode}
type KlykPhase={kind:'omen'|'countdown'|'phone'|'card';warning:number;phone:number;stats:number;final:boolean;finale:boolean}
const pad=(n:number)=>String(n).padStart(2,'0')
const seconds=(started:number)=>Math.max(0,performance.now()/1000-started)
const countdownAt=(times:KlykConfig['times'])=>'countdownAt' in times&&typeof times.countdownAt==='number'?times.countdownAt:Infinity
function getPhase(t:number,times:KlykConfig['times']):KlykPhase{
 const warning=times.warningsAt.filter((at:number)=>t>=at).length
 const phone=t>=times.voiceAt?2:t>=times.pickupAt?1:0
 const kind=t>=times.reactionAt?'card':t>=times.ringAt?'phone':t>=countdownAt(times)?'countdown':t>=times.revealAt?'card':'omen'
 return {kind,warning,phone,stats:times.statAt.filter((at:number)=>t>=at).length,final:t>=times.finalAt,finale:t>=times.reactionAt}
}
const frameStyle={
 '--reveal-accent':'#eed4a1','--reveal-rgb':'232,193,131','--reveal-metal':'#a98b59','--reveal-glow':'#ebc584',
 '--reveal-plate':'#16272c','--reveal-width':'660px',
} as CSSProperties

// Only a configured same-origin file inside the egg folder is accepted.
function safePortrait(base:string,photo:string|null){
 if(!photo||typeof window==='undefined'||!/^[a-zA-Z0-9._/-]+\.(?:png|webp|avif|jpe?g)$/i.test(photo))return null
 try{
  const path=new URL(base.endsWith('/')?base:base+'/',window.location.href)
  const file=new URL(photo,path)
  if(path.origin!==window.location.origin||file.origin!==path.origin||!file.pathname.startsWith(path.pathname))return null
  return file.href
 }catch{return null}
}

function PhoneIcon(){
 return <svg viewBox="0 0 64 64" aria-hidden="true" fill="none">
  <path d="M47 42c-3.1 3.8-7.9 6.1-15 2.4-5.3-2.7-12.1-9.5-14.9-14.8-3.7-7.1-1.4-12 2.4-15l3-2.4a3 3 0 0 1 4.4.8l5 8.4a3 3 0 0 1-.7 3.8l-3.5 2.8c1.9 3.7 5.3 7 8.9 8.8l2.7-3.4a3 3 0 0 1 3.8-.7l8.4 5a3 3 0 0 1 .8 4.3Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"/>
  <path d="M37 18a11 11 0 0 1 10 10M39 10A19 19 0 0 1 55 27" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".66"/>
 </svg>
}
const motes=Array.from({length:10},(_,i)=>({left:(13+i*19)%96,top:(28+i*23)%100,x:(i*17)%47-23,y:-17-(i*7)%29,delay:(i%7)*51}))
function Motes(){
 return <div className="kx-motes" aria-hidden="true">{motes.map((p,i)=><i key={i} style={{
  left:p.left+'%',top:p.top+'%','--kx-x':p.x+'px','--kx-y':p.y+'px','--kx-delay':p.delay+'ms',
 } as CSSProperties}/>)}</div>
}

export function KlykReveal({play,config,base,reduced,onClose,onSkip,live,sharp=false,offer}:Props){
 const {times}=config
 const [natural,setNatural]=useState(()=>getPhase(seconds(play.started),times))
 const [skipped,setSkipped]=useState(false)
 const skippedGuard=useRef(false)
 const [badPortrait,setBadPortrait]=useState<string|null>(null)
 const heading=useRef<HTMLHeadingElement>(null),rail=useRef<HTMLDivElement>(null)
 const result=useRef<HTMLElement>(null),readManually=useRef(false)
 const portrait=useMemo(()=>safePortrait(base,config.portrait),[base,config.portrait])
 const showPortrait=!!portrait&&badPortrait!==portrait
 const phase=skipped?getPhase(Infinity,times):natural
 useEffect(()=>{
  if(skipped){const h=heading.current;h?.closest('.cr-content')?.scrollTo({top:0});h?.focus({preventScroll:true});return}
  let timer:number|undefined
  const checkpoints=Array.from(new Set([...times.warningsAt,times.ringAt,times.pickupAt,times.voiceAt,countdownAt(times),times.revealAt,...times.statAt,times.finalAt,times.reactionAt])).filter(Number.isFinite).sort((a,b)=>a-b)
  const update=()=>{
   const age=seconds(play.started)
   const next=getPhase(age,times)
   setNatural(prev=>prev.kind===next.kind&&prev.warning===next.warning&&prev.phone===next.phone&&prev.stats===next.stats&&prev.final===next.final&&prev.finale===next.finale?prev:next)
   if(timer!==undefined)window.clearTimeout(timer)
   const future=checkpoints.find(i=>i>age)
   if(future!==undefined)timer=window.setTimeout(update,Math.max(12,(future-age)*1000+5))
  }
  update()
  document.addEventListener('visibilitychange',update)
  return ()=>{if(timer!==undefined)clearTimeout(timer);document.removeEventListener('visibilitychange',update)}
 },[play.started,times,skipped])
 useEffect(()=>{
  if(skipped||phase.kind==='omen'||(!phase.stats&&!phase.final))return
  const section=result.current, pane=section?.closest('.cr-content')
  const row=section?.querySelector(phase.final?'.kx-denied':phase.kind==='phone'?'.kx-phone':phase.kind==='countdown'?'.kx-countdown':phase.finale?'.kx-finale':`[data-stat="${phase.stats}"]`)
  if(!(pane instanceof HTMLElement)||!row)return
  // Follow each new beat in the small map pane, without moving the page or
  // overriding anyone who started reading/scrolling the dossier manually.
  if(phase.kind==='phone'||phase.kind==='countdown'){
   // Keep the new call in view immediately; the pinned title stays above it.
   pane.scrollTo({top:rail.current?.offsetHeight??0});return
  }
  if(readManually.current)return
  const gap=row.getBoundingClientRect().bottom-(pane.getBoundingClientRect().bottom-5)
  if(gap>0)pane.scrollBy({top:Math.ceil(gap),behavior:reduced?'auto':'smooth'})
 },[phase.kind,phase.stats,phase.final,phase.finale,skipped,reduced])

 const skip=()=>{
  if(skippedGuard.current)return
  skippedGuard.current=true;setSkipped(true);onSkip?.()
 }
 const warning=config.warnings[phase.warning-1]??''
 const {kind}=phase
 // Card lifetime is independent of the map-world scene and audio cues.
 return <>
  {live&&!skipped&&<div className="kx-map-veil" aria-hidden="true" data-reduced={String(reduced)} data-veil={kind}/>}
  <RevealFrame scene={play.definition.id} reduced={reduced} live={live&&!skipped} onClose={onClose} label={config.title}
    className="reveal-klyk" style={frameStyle} offer={offer}>
   <div className="kx-scenario" data-testid="klyk-reveal" data-stage={kind} data-reduced={String(reduced)}
    data-sharp={String(sharp&&!reduced&&!skipped)} data-complete={String(phase.finale)} data-final={String(phase.final)}
    data-stats={phase.stats} data-skipped={String(skipped)}
    onWheel={()=>{readManually.current=true}} onTouchStart={()=>{readManually.current=true}}
    onKeyDown={e=>{if(['Home','End','PageUp','PageDown','ArrowUp','ArrowDown'].includes(e.key))readManually.current=true}}>
    
    <div className="kx-rail" ref={rail}>
     <span><i/> Архив Зимней столицы</span>
     {onSkip&&!phase.final&&<button type="button" className="kx-skip" data-testid="klyk-skip" onClick={skip}>Пропустить вступление <span aria-hidden="true">→</span></button>}
    </div>
    {kind==='omen'&&<section className="kx-omen" aria-label="Закрытое расследование">
     <div className="kx-ritual">
      <div className="kx-seal" aria-hidden="true"><span>847</span><small>УЛИКИ</small></div>
      <div className="kx-kicker">Зимнее расследование · Дело 847</div>
      <h2>{config.title}</h2>
      <ol className="kx-warnings">
       {config.warnings.map((value,i)=><li data-warning={i+1}
        className={i+1===phase.warning?'kx-current':i+1<phase.warning?'kx-past':''}
        aria-hidden={i+1>phase.warning} key={i}>
        <span>{pad(i+1)} /</span><strong>{i+1<=phase.warning?value:'—'}</strong>
       </li>)}
      </ol>
      <div className="kx-sr" role="status">{warning}</div>
     </div>
    </section>}
    {kind!=='omen'&&<section className="kx-card" ref={result} aria-label={config.name}>
       <div className="kx-nameplate">
        <p className="kx-kicker">{config.rarity}</p>
        <h2 ref={heading} tabIndex={-1}>{config.name}</h2>
        <p className="kx-epithet">{config.epithet}</p>
       </div>
    {kind==='countdown'&&<section className="kx-countdown" data-testid="klyk-countdown" role="status"><strong>…</strong><span>Гринч связывается с подозреваемым</span></section>}
    {kind==='phone'&&<section className="kx-phone" data-phone={String(phase.phone)}>
     <div className="kx-phone-art" aria-hidden="true"><PhoneIcon/><span>ЛИЧНАЯ ЛИНИЯ</span></div>
     <div className="kx-phone-copy">
      <p className="kx-kicker">{phase.phone===0?'Входящий вызов:':'Соединение установлено'}</p>
      <h2>{config.caller}</h2>
      <div className="kx-phone-meter" aria-hidden="true">{Array.from({length:15},(_,i)=><i key={i} style={{'--kx-i':i,'--kx-height':(4+((i*3+i*i)%12))+'px'} as CSSProperties}/>)}</div>
      <div className="kx-phone-quote" role="status">{phase.phone===2?<q>{config.phrase}</q>:phase.phone===1?'Вызов принят':'Сигнал удерживается…'}</div>
     </div>
    </section>}
     <div className="kx-dossier">
      <div className="kx-hero">
       <div className="kx-portrait" data-portrait={showPortrait?'ready':'missing'}>
        {showPortrait
         ?<img src={portrait!} onError={()=>setBadPortrait(portrait)} alt={config.name} draggable={false} fetchPriority="high"/>
         :<div className="kx-sealed" role="img" aria-label="Художественный портрет не подключён"><span>Портрет не подключён</span></div>}
       </div>
       <Motes/>
      </div>
      <div className="kx-file">
       <dl className="kx-stats" aria-label="Характеристики">
        {config.stats.map((stat,i)=>{
         const colon=stat.indexOf(':')
         const revealed=i<phase.stats
         return <div className={revealed?'kx-unsealed':'kx-file-blank'} key={i} data-stat={i+1} data-index={pad(i+1)} data-revealed={String(revealed)} aria-hidden={!revealed}>
          {revealed
           ?<><dt>{colon<0?pad(i+1):stat.slice(0,colon)}</dt><dd>{colon<0?stat:stat.slice(colon+1).trim()}</dd></>
           :<><dt>—</dt><dd/></>}
         </div>
        })}
       </dl>
      </div>
     </div>
     <div className="kx-denied" role="status" data-shown={String(phase.final)}>{phase.final&&<>
      <span aria-hidden="true">ДЕЛО ЗАКРЫТО</span><strong>{config.closing}</strong>
     </>}</div>
     <p className="kx-finale" role="status" data-shown={String(phase.finale)}>{phase.finale?config.finale:''}</p>
     {phase.finale&&<p className="kx-story68">{EGG_COPY68.grinch.teaser}</p>}
    </section>}
   </div>
  </RevealFrame>
 </>
}
