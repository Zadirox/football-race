import {useCallback,useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react'
import './reveal-frame.css'
import './fonts.css'

export type RevealFrameProps={
 scene:string;reduced:boolean;live:boolean;label:string;onClose:()=>void;children:ReactNode
 className?:string;style?:CSSProperties;focus?:boolean;onEntered?:()=>void;offer?:ReactNode
}
export function RevealFrame({scene,reduced,live,label,onClose,children,className='',style,focus=true,onEntered,offer}:RevealFrameProps){
 const [leaving,setLeaving]=useState(false)
 const closing=useRef(false),timer=useRef<number|undefined>(undefined)
 const closeRef=useRef<HTMLButtonElement>(null),root=useRef<HTMLElement>(null)
 const originFocus=useRef<Element|null>(null)
 const callbacks=useRef({onClose,onEntered,reduced})
 useEffect(()=>{callbacks.current={onClose,onEntered,reduced}},[onClose,onEntered,reduced])
 const close=useCallback(()=>{
  if(closing.current)return
  closing.current=true
  const finish=()=>{
   const before=originFocus.current
   if(root.current?.contains(document.activeElement)&&before instanceof HTMLElement&&before.isConnected)before.focus({preventScroll:true})
   callbacks.current.onClose()
  }
  if(callbacks.current.reduced||window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return}
  setLeaving(true)
  timer.current=window.setTimeout(finish,470)
 },[])
 useEffect(()=>{
  const prev=document.activeElement;originFocus.current=focus?prev:null
  const mounted=root.current
  if(focus)closeRef.current?.focus({preventScroll:true})
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!document.querySelector('.fr-trial-dialog[open]')){event.preventDefault();event.stopPropagation();close()}}
  document.addEventListener('keydown',escape,true)
  const entered=window.setTimeout(()=>callbacks.current.onEntered?.(),callbacks.current.reduced?0:590)
  return ()=>{
   document.removeEventListener('keydown',escape,true);clearTimeout(entered);clearTimeout(timer.current)
   if(focus&&mounted?.contains(document.activeElement)&&prev instanceof HTMLElement&&prev.isConnected)prev.focus({preventScroll:true})
  }
 },[close,focus])
 return <aside ref={root} className={`cinematic-reveal ${className}`} aria-label={label} data-testid="egg-panel" data-scene={scene} data-live={String(live)} data-reduced={String(reduced)} data-leaving={String(leaving)} data-trial-offer={offer?'true':undefined} style={style}>
  <div className="cr-backplate" aria-hidden="true"/>
  <div className="cr-cutlines" aria-hidden="true"><i/><i/></div>
  <button type="button" ref={closeRef} className="cr-close" data-testid="egg-close" onClick={close} aria-label="Закрыть раскрытие">
   <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
  </button>
  <div className="cr-content" tabIndex={0}>{children}</div>
  {offer}
 </aside>
}
