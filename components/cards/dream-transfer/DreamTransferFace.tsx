'use client';
import {useEffect,useRef,useState} from 'react';
import {resolveDreamTransferArt,type CardInput} from './registry';
import {signatureSVG} from './signatures';
import styles from './dream-transfer.module.css';

/** Overlay above native front only. The native card remains mounted for accessibility,
 * fallback, sizing, interaction and the original reverse side. */
export function DreamTransferFace({card,active=true,size='md',animationsEnabled=true}:{card:CardInput;active?:boolean;size?:'sm'|'md'|'lg';animationsEnabled?:boolean}){
 const art=resolveDreamTransferArt(card);
 if(!card.christmasIcon||card.setKind!=='club')return null;
 if(!art)return <span className={styles.genericTrim} aria-hidden="true"/>;
 return <LiveArt key={art.poster} card={card} active={active} size={size} animationsEnabled={animationsEnabled} art={art}/>;
}
function LiveArt({card,active,size,animationsEnabled,art}:{card:CardInput;active:boolean;size:'sm'|'md'|'lg';animationsEnabled:boolean;art:NonNullable<ReturnType<typeof resolveDreamTransferArt>>}){
 const host=useRef<HTMLSpanElement>(null),video=useRef<HTMLVideoElement>(null);
 const [visible,setVisible]=useState(false),[docVisible,setDocVisible]=useState(false),[reduced,setReduced]=useState(true);
 const [posterReady,setPosterReady]=useState(false),[clipReady,setClipReady]=useState(false),[failed,setFailed]=useState(false),[mediaFailed,setMediaFailed]=useState(false);
 const play=active&&visible&&docVisible&&!reduced&&animationsEnabled&&posterReady&&!mediaFailed;
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const update=()=>setReduced(media.matches),updateVisibility=()=>setDocVisible(!document.hidden);
  update();updateVisibility();media.addEventListener('change',update);document.addEventListener('visibilitychange',updateVisibility);
  const el=host.current;let observer:IntersectionObserver|undefined;
  if(el&&typeof IntersectionObserver!=='undefined'){observer=new IntersectionObserver(([entry])=>setVisible(!!entry?.isIntersecting),{threshold:.12});observer.observe(el)}else setVisible(true);
  return()=>{observer?.disconnect();media.removeEventListener('change',update);document.removeEventListener('visibilitychange',updateVisibility)};
 },[]);
 useEffect(()=>{
  const v=video.current;if(!v)return;
  if(play){v.play().catch(()=>{setClipReady(false)})}
  else {v.pause();setClipReady(false)}
  return()=>{v.pause()};
 },[play,art.poster,size]);
 if(failed)return null;
 return <span ref={host} className={styles.overlay} data-art={posterReady?'ready':'loading'} aria-hidden="true">
  <img src={art.poster} alt="" draggable={false} loading="lazy" decoding="async" className={styles.poster} onLoad={()=>setPosterReady(true)} onError={()=>setFailed(true)}/>
  {posterReady&&play&&<video ref={video} className={clipReady?styles.clipReady:styles.clip} playsInline muted loop preload="none" autoPlay={false} poster={art.poster} onPlaying={()=>setClipReady(true)} onError={()=>{setClipReady(false);setMediaFailed(true)}}>
   {size==='lg'?<><source src={art.webm} type="video/webm"/><source src={art.mp4} type="video/mp4"/></>:<source src={art.mini} type="video/mp4"/>}
  </video>}
  {posterReady&&<span className={styles.position}>{card.position??'—'}</span>}
  {play&&clipReady&&<span className={styles.signatureHost} data-cycling="true" dangerouslySetInnerHTML={{__html:signatureSVG(art.effect)}}/>}
 </span>
}
