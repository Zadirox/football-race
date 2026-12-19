'use client'

import {useEffect,useRef,useState,type PointerEvent,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {CHRISTMAS_THIEF_TIMES as T,THIEF_SIGILS,reverseThiefPhase,type ChristmasThiefSession} from './session'
import '../../winter-scenes/fonts.css'
import './reveal.css'

const REWARD_SCORE_GAIN = 0.76
type AudioOutput={context:AudioContext;destination:AudioNode}
type Props={
 session:ChristmasThiefSession;reduced?:boolean;sound?:boolean;audioOutput?:()=>AudioOutput|null;preview?:boolean;
 onPersonalize:()=>void;onContinue:()=>void;
}
const AMBIENT='/art/reward/christmas-thief/audio/reveal.mp3'
type IconName='arrow'|'star'|'reset'|'mute'|'sound'
function Icon({kind}: {kind:IconName}){
 const paths={arrow:'M3 8h14m-6-5 5 5-5 5',star:'M8 1.2 9.7 6.3l5.2 1.7L9.7 9.7 8 14.8 6.3 9.7 1.1 8l5.2-1.7z',reset:'M4 5a5 5 0 1 1-1 5M3 2v4h4',mute:'M3 6h2l3-3v10l-3-3H3zm8 1 4 4m0-4-4 4',sound:'M3 6h2l3-3v10l-3-3H3zm8-1a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10'}
 return <svg viewBox={kind==='arrow'?'0 0 20 16':'0 0 16 16'} width="18" height="18" fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.25" aria-hidden="true"><path d={paths[kind]}/></svg>
}
function Modal({children}:{children:ReactNode}){return typeof document==='undefined'?null:createPortal(children,document.body)}
export function ChristmasThiefReveal({session,reduced=false,sound=true,audioOutput,preview=false,onPersonalize,onContinue}:Props){
 const [frame,setFrame]=useState({activeCount:0,phase:reverseThiefPhase(0),final:false})
 const [muted,setMuted]=useState(false),[blocked,setBlocked]=useState(false)
 const overlay=useRef<HTMLDivElement>(null),skipButton=useRef<HTMLButtonElement>(null),title=useRef<HTMLHeadingElement>(null)
 const active=useRef(true), gesture=useRef<{id:number,x:number,y:number}|null>(null)
 const callbacks=useRef({onContinue,onPersonalize});callbacks.current={onContinue,onPersonalize}
 const audio=useRef<HTMLAudioElement|null>(null)
 const routing=useRef<MediaElementAudioSourceNode|null>(null)
 const outputRef=useRef(audioOutput);outputRef.current=audioOutput
 const score=()=>{
  if(audio.current&&routing.current)return {el:audio.current,ctx:routing.current.context as AudioContext}
  const out=outputRef.current?.()
  if(!out)return null // Respect master, category and limiter; visual fallback never bypasses the host.
  try{
   const el=new Audio(AMBIENT)
   el.preload='auto';el.loop=false;el.volume=REWARD_SCORE_GAIN
   const source=out.context.createMediaElementSource(el)
   source.connect(out.destination)
   routing.current=source;audio.current=el
   return {el,ctx:out.context}
  }catch{return null}
 }
 const last=useRef('')
 const markSkip=()=>{session.skip();audio.current?.pause();setFrame({activeCount:8,phase:'final',final:true});requestAnimationFrame(()=>title.current?.focus({preventScroll:true}))}
 useEffect(()=>{
  let raf=0
  active.current=true
  const before=document.activeElement
  const focus=requestAnimationFrame(()=>skipButton.current?.focus({preventScroll:true}))
  const tick=()=>{
   const elapsed=session.read()
   const count=T.symbols.filter(s=>elapsed>=s).length,p=reverseThiefPhase(elapsed),complete=elapsed>=T.final
   const token=count+':'+p+':'+complete
   if(token!==last.current){last.current=token;setFrame({activeCount:count,phase:p,final:complete});if(complete&&document.activeElement===skipButton.current)requestAnimationFrame(()=>title.current?.focus({preventScroll:true}))}
   if(!complete)raf=requestAnimationFrame(tick)
  }
  raf=requestAnimationFrame(tick)
  return ()=>{active.current=false;cancelAnimationFrame(raf);cancelAnimationFrame(focus);if(before instanceof HTMLElement&&before.isConnected)before.focus({preventScroll:true})}
 },[session])
 useEffect(()=>{
  if(!sound||muted||session.skipped)return
  let raf=0,dead=false,releaseSeek=()=>{}
  const follow=()=>session.followScore(()=>{
   const el=audio.current
   return el?.ended?T.final:el&&routing.current?.context.state==='running'&&el.readyState>=2&&!el.paused&&!el.seeking?Math.min(T.final-.001,el.currentTime):null
  })
  follow()
  const start=()=>{
   if(dead||session.skipped||document.hidden||session.read()>=T.final)return
   if(session.startAt<0){raf=requestAnimationFrame(start);return}
   const port=score()
   if(!port){session.followScore(null);setBlocked(true);return}
   const {el,ctx}=port
   void ctx.resume().catch(()=>{})

   const seek=()=>{
    const t=session.read()
    if(dead||session.skipped||document.hidden||t>=T.final)return
    if(Math.abs(el.currentTime-t)>.28)try{el.currentTime=t}catch{/* Media may not yet be seekable. */}
   }
   releaseSeek()
   if(el.readyState>=1)seek()
   else {el.addEventListener('loadedmetadata',seek,{once:true});releaseSeek=()=>el.removeEventListener('loadedmetadata',seek)}
   void el.play().then(()=>{if(dead||session.skipped||document.hidden||session.read()>=T.final)el.pause();else {follow();setBlocked(false)}},()=>{if(!dead){session.followScore(null);setBlocked(true)}})
  }
  const visibility=()=>{
   cancelAnimationFrame(raf)
   if(document.hidden){audio.current?.pause();session.followScore(null);return}
   if(session.read()<T.final){follow();raf=requestAnimationFrame(start)}
  }
  raf=requestAnimationFrame(start)
  document.addEventListener('visibilitychange',visibility)
  return ()=>{dead=true;cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',visibility);releaseSeek();session.followScore(null);audio.current?.pause()}
 },[sound,muted,session])
 useEffect(()=>{
  return ()=>{
   const el=audio.current
   if(el){el.pause();el.removeAttribute('src');el.load();audio.current=null}
   routing.current?.disconnect();routing.current=null
  }
 },[])
 useEffect(()=>{
  const box=overlay.current
  if(!box)return
  const activeInputs=()=>[...box.querySelectorAll<HTMLElement>('button:not([disabled]),[tabindex="0"]')].filter(e=>e.getClientRects().length>0)
  const keyboard=(e:KeyboardEvent)=>{
   if(!active.current)return
   if(e.key==='Escape'){
    e.stopPropagation();e.preventDefault()
    if(session.read()<T.final)markSkip();else callbacks.current.onContinue()
    return
   }
   if(e.key==='Tab'){
    const nodes=activeInputs(), index=nodes.indexOf(document.activeElement as HTMLElement)
    if(!nodes.length)return
    if(index<0||(!e.shiftKey&&index===nodes.length-1)||(e.shiftKey&&index===0)){e.preventDefault();nodes[e.shiftKey?nodes.length-1:0]?.focus()}
   }
  }
  document.addEventListener('keydown',keyboard,true)
  const body=document.body
  const focus=(event:FocusEvent)=>{
   if(box.contains(event.target as Node)||!document.hasFocus())return
   if(active.current){const el=activeInputs()[0];el?.focus({preventScroll:true})}
  }
  body.addEventListener('focusin',focus)
  return ()=>{document.removeEventListener('keydown',keyboard,true);body.removeEventListener('focusin',focus)}
 },[session])
 const down=(e:PointerEvent<HTMLDivElement>)=>{
  if(!frame.final||e.button!==0)return
  e.currentTarget.setPointerCapture(e.pointerId)
  gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY}
 }
 const move=(e:PointerEvent<HTMLDivElement>)=>{
  const g=gesture.current;if(!g||g.id!==e.pointerId)return
  session.camera((e.clientX-g.x)*.006,(e.clientY-g.y)*.005);g.x=e.clientX;g.y=e.clientY
 }
 const scoreClick=()=>{
  if(blocked&&!document.hidden&&session.read()<T.final){
   const port=score()
   if(!port)return
   const {el,ctx}=port
   void ctx.resume().catch(()=>{})
   try{if(el.readyState>=1)el.currentTime=session.read()}catch{}
   void el.play().then(()=>{if(!active.current||session.skipped||document.hidden||session.read()>=T.final){el.pause();return}session.followScore(()=>el.ended?T.final:ctx.state==='running'&&el.readyState>=2&&!el.paused&&!el.seeking?Math.min(T.final-.001,el.currentTime):null);setBlocked(false);setMuted(false)},()=>setBlocked(true))
   return
  }
  setMuted(v=>!v)
 }
 return <Modal><div ref={overlay} className="ct-cinema" role="dialog" aria-modal="true" aria-labelledby="ct-cinema-title" data-testid="christmas-thief-reveal" data-phase={frame.phase} data-final={String(frame.final)} data-reduced={String(reduced)} data-sigils={frame.activeCount}>
  <header className="ct-cinema-bar"><div><strong>FR<span>✦</span></strong><span>ЗИМНЯЯ СТОЛИЦА</span></div>
   <div className="ct-cinema-nav">
    {sound&&!frame.final&&<button type="button" className="ct-cinema-icon" onClick={scoreClick} aria-pressed={muted||blocked} aria-label={muted||blocked?'Включить музыку':'Выключить музыку'} title={muted||blocked?'Включить музыку':'Выключить музыку'}><Icon kind={muted||blocked?'mute':'sound'}/></button>}
    {!frame.final&&<button ref={skipButton} type="button" className="ct-cinema-skip" data-testid="christmas-thief-skip" onClick={markSkip}>Пропустить <Icon kind="arrow"/></button>}
   </div>
  </header>
  <div className="ct-cinema-seal" aria-hidden="true"><i/> 08 <i/></div>
  {frame.final&&<div className="ct-cinema-gesture" tabIndex={0} role="group" aria-label="Вращение ауры. Стрелки меняют ракурс, плюс и минус приближают." data-testid="christmas-thief-orbit"
   onPointerDown={down} onPointerMove={move} onLostPointerCapture={()=>{gesture.current=null}}
   onWheel={e=>session.camera(0,0,e.deltaY>0?-.055:.055)}
   onKeyDown={e=>{const key=e.key;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0'].includes(key)){e.preventDefault();e.stopPropagation();session.camera(key==='ArrowLeft'?-.13:key==='ArrowRight'?.13:0,key==='ArrowUp'?-.1:key==='ArrowDown'?.1:0,key==='+'||key==='='?.075:key==='-'?-.075:0);if(key==='0')session.resetCamera()}}}
  />}
  <div className="ct-cinema-bottom">
   {frame.phase==='final'?<section className="ct-cinema-result">
    <p className="ct-cinema-eyebrow"><Icon kind="star"/> ВОСЕМЬ ТАЙН РАСКРЫТЫ</p>
    <h2 id="ct-cinema-title" ref={title} tabIndex={-1}>ПОХИТИТЕЛЬ<br/> РОЖДЕСТВА</h2>
    <p className="ct-cinema-tier">Эксклюзивная награда</p>{preview&&<p className="ct-cinema-demo">Демонстрация · награда не выдаётся</p>}
    <p className="ct-cinema-story">Гринч пытался украсть Рождество. Клык его опередил. Но только ты раскрыл все восемь тайн.</p>
    {frame.final&&<div className="ct-cinema-actions">
     <button type="button" className="ct-cinema-primary" data-testid="christmas-thief-personalize" onClick={()=>callbacks.current.onPersonalize()}><Icon kind="star"/> В персонализацию</button>
     <button type="button" className="ct-cinema-secondary" data-testid="christmas-thief-continue" onClick={()=>callbacks.current.onContinue()}>Продолжить <Icon kind="arrow"/></button>
    </div>}
   </section>:<section className="ct-cinema-storycard">
    <p className="ct-cinema-eyebrow">{frame.phase==='sigils'?'СЕКРЕТЫ ЗИМНЕЙ СТОЛИЦЫ':frame.phase==='gift'?'ВОСЕМЬ ТАЙН · ОДНА НАГРАДА':'ЗИМНИЙ АРТЕФАКТ'}</p>
    <h2 id="ct-cinema-title" ref={title} tabIndex={-1}>{frame.phase==='sigils'?'Восемь печатей':frame.phase==='gift'?'Последний подарок':'Печать снята'}</h2>
    <div className="ct-cinema-pips" aria-label={frame.activeCount+' активных символов из восьми'}>{THIEF_SIGILS.map(([symbol,name],idx)=><span key={name} data-lit={String(idx<frame.activeCount)} title={name} aria-hidden="true">{symbol}</span>)}</div>
   </section>}
  </div>
  {frame.final&&<aside className="ct-cinema-camera"><span>Поверни ауру</span><button type="button" className="ct-cinema-icon" data-testid="christmas-thief-reset-camera" onClick={()=>session.resetCamera()} aria-label="Сбросить ракурс" title="Сбросить ракурс"><Icon kind="reset"/></button></aside>}
 </div></Modal>
}
export const christmasThiefScorePath=AMBIENT
