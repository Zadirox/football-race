'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {FutCard, type FutCardVariant, type FutCardPalette} from '../FutCard';
import type {OwnedCardView} from '@/lib/types';
import {positionTitleRu,RARITY_LABEL_RU,ROLE_LABEL_RU} from '@/lib/game/cards-ui';
import {acquirePackAudio} from '@/lib/ui/pack-audio-ownership';
import {CLUBS,REVEAL_SOUNDS,legendVideo} from './registry';
import {directorPlan,makeDirector} from './director.js';
import {makeVfx} from './vfx.js';
import {makeStadium04} from './stadium04.js';
import type {Cue,Run} from './engine';
import cues from './cues.json';
import * as SFX from './reveal-sfx';
import './walkout.css';

type Props={card:OwnedCardView;slug:string;variant?:FutCardVariant;palette?:FutCardPalette;onClose:()=>void};
type Scene=Awaited<ReturnType<typeof import('./scene.js').makeScene>>;
type Control={skip():void;resume():void;silent():void;clip():void;closeClip():void;gain():void};
let lastTrack='';
const recent=new Map<string,string>();
let serial=0;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const fmt=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0');
const pick=(arr:string[])=>arr[Math.floor(Math.random()*arr.length)]!;
const noop=()=>{};
/** Не запускаем тяжёлую стартовую 3D-сцену на программном WebGL. */
function hasHardwareWebGL(){
  try{
    const gl=document.createElement('canvas').getContext('webgl2');
    if(!gl)return false;
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    const renderer=String(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|software|softpipe|lavapipe/i.test(renderer);
  }catch{return false}
}
const inertControl:Control={skip:noop,resume:noop,silent:noop,clip:noop,closeClip:noop,gain:noop};

export default function Walkout({card,slug,variant,palette,onClose}:Props){
 const arena=useRef<HTMLDivElement>(null),directorHost=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),vfxCanvas=useRef<HTMLCanvasElement>(null),sceneHost=useRef<HTMLDivElement>(null),clipEl=useRef<HTMLVideoElement>(null),clockEl=useRef<HTMLSpanElement>(null),fill=useRef<HTMLDivElement>(null),steps=useRef<HTMLOListElement>(null);
 const control=useRef<Control>(inertControl),closing=useRef(false),closeRef=useRef(onClose),vol=useRef({mute:false,bg:.65,fx:.8});
 closeRef.current=onClose;
 const [revealed,setRevealed]=useState(false),[clipOpen,setClipOpen]=useState(false),[notice,setNotice]=useState('Подготовка ресурсов…'),[paused,setPaused]=useState(false),[settings,setSettings]=useState(false),[muted,setMuted]=useState(false),[music,setMusic]=useState(.65),[fx,setFx]=useState(.8);
 const [failedVideo,setFailedVideo]=useState(false),[trackLabel,setTrackLabel]=useState('Подготовка');
 const videoUrl=legendVideo(card), clubName=card.clubName||CLUBS[slug]||card.nationalTeam;
 const position=card.position||ROLE_LABEL_RU[card.roleGroup]||card.roleGroup;
 const close=()=>{if(closing.current)return;closing.current=true;closeRef.current()};
 useEffect(()=>{vol.current={mute:muted,bg:music,fx};control.current.gain()},[muted,music,fx]);
 useEffect(()=>{
  if(!arena.current||!directorHost.current||!canvas.current||!vfxCanvas.current||!sceneHost.current||!clipEl.current)return;
  const a:HTMLDivElement=arena.current,h:HTMLDivElement=directorHost.current,can:HTMLCanvasElement=canvas.current,sceneNode:HTMLDivElement=sceneHost.current,video:HTMLVideoElement=clipEl.current;
  const release=acquirePackAudio(), doc=document.documentElement;
  const previouslyFocused=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const previous=doc.getAttribute('data-pack-opening');doc.setAttribute('data-pack-opening','true');
  const oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
  let alive=true,raf=0,scene:Scene|null=null,playing=false,ready=false,blocked=false,skip=false,shown=false,clipActive=false,finalSound=false,pausedAt=0,phase='',lastRoll=-Infinity,torn=false,startedSound=false,mode:'media'|'silent'='media',start=0,progressAt=0,prevTime=0,endAt=0;
  let clock=0,clipTimer:ReturnType<typeof setTimeout>|undefined,mediaTimer:ReturnType<typeof setTimeout>|undefined;
  const rmQuery=matchMedia('(prefers-reduced-motion: reduce)');let rm=rmQuery.matches;
  const hardware=!rm&&innerWidth>=760&&hasHardwareWebGL();let previousPaint=-Infinity;
  const lite=()=>innerWidth<760||rm||!hardware;
  const effects=makeVfx(vfxCanvas.current,a),graphics=makeStadium04(can,a),director=makeDirector(h,a,t=>{if(t-lastRoll>.24){SFX.playRollTick(.48);lastRoll=t}});
  const bg=new Audio(),reaction=new Audio();bg.preload='auto';reaction.preload='none';
  const track=pick(Object.keys(cues).filter(k=>k!=='bg-10'&&k!==lastTrack));lastTrack=track;
  const base=(cues as Record<string,Cue>)[track]!;
  const plan={...directorPlan(base,true),tuned:true},cue={...base,club:plan.club,position:plan.position,rating:plan.rating,rarity:plan.rarity};
  const run:Run={id:++serial,player:{clubSlug:slug,clubNameRu:clubName,mainPos:position,overall:card.rating,rarity:card.rarity},cue,plan,time:0};
  a.querySelector<HTMLButtonElement>('.header-actions button:last-child')?.focus({preventScroll:true});
  a.dataset.motion=rm?'reduce':'full';a.dataset.direction='hybrid';a.dataset.walkoutVersion='04';a.dataset.revealTune='05';a.dataset.phase='pack';a.dataset.rarity='mystery';a.dataset.fallback='true';a.dataset.stadiumActive='false';a.dataset.skip='false';
  const gain=()=>{const v=vol.current;bg.volume=v.mute?0:v.bg;reaction.volume=v.mute?0:v.fx;video.volume=v.mute?0:v.fx;SFX.setRevealMuted(v.mute);SFX.setRevealLevel(v.fx*.66)};
  gain();bg.src='/sounds/packs/bg/'+track+'.mp3';setTrackLabel('Музыкальная постановка');
  const onMotion=()=>{rm=rmQuery.matches;a.dataset.motion=rm?'reduce':'full';if(rm){scene?.dispose();scene=null;a.dataset.fallback='true'}};
  rmQuery.addEventListener('change',onMotion);
  function safely(fn:()=>void){try{fn()}catch{/* Необязательный эффект не блокирует выдачу. */}}
  function stopMedia(m:HTMLMediaElement){m.pause();m.removeAttribute('src');m.load()}
  function phaseAt(t:number){return t>=plan.reveal?'final':t>=plan.rating?'rarity':t>=plan.position?'position':t>=plan.club?'club':t>=plan.reel?'tunnel':'pack'}
  function showFinal(t:number,skipped=false){
   if(shown)return;shown=true;a.dataset.phase='final';a.dataset.rarity=card.rarity;a.dataset.skip=String(skipped);h.hidden=true;
   if(skipped)safely(()=>graphics.frame(plan.reveal+2,rm,true));
   setRevealed(true);setNotice('');setPaused(false);
   if(!skipped){safely(()=>SFX.playRarityReveal(card.rarity));safely(()=>effects.burst(t,card.rarity))}
   // Карта уже выдана сервером; это только отображение результата.
   if(scene){scene.dispose();scene=null} a.dataset.fallback='true';
  }
  function advance(t:number){
   run.time=t;clock=t;a.dataset.mediaTime=t.toFixed(3);
   const next=phaseAt(t);
   a.style.setProperty('--tear',String(clamp((t-cue.tear)/.85)));a.style.setProperty('--pack-sway',Math.sin(t*1.65)*1.5+'deg');a.style.setProperty('--travel',String(clamp((t-cue.tear-1.05)/Math.max(.5,cue.reveal-cue.tear-1.05))));
   a.style.setProperty('--stage-flare',String(Math.max(0,1-Math.abs(t-cue.reveal)*2)));
   a.style.setProperty('--blackout',String(!rm&&(card.rarity==='legend'||card.rarity==='epic')&&t<cue.reveal?clamp((t-cue.reveal+.50)/.40):0));
   if(t>.06&&!startedSound){startedSound=true;safely(()=>SFX.playRevealStart())}
   if(t>=cue.tear&&!torn){torn=true;safely(()=>SFX.playPackTear());safely(()=>effects.burst(t,'rare',false))}
   if(next!==phase){phase=next;a.dataset.phase=phase;
    if(phase==='rarity'){a.dataset.rarity=card.rarity;safely(()=>SFX.playRatingHit());safely(()=>effects.burst(t,card.rarity,false))}
    else if(phase==='club'||phase==='position')safely(()=>SFX.playStepTick());
    const idx=phase==='final'?5:phase==='rarity'?3:phase==='position'?2:phase==='club'?1:0;
    Array.from(steps.current?.children||[]).forEach((el,i)=>{el.classList.toggle('done',i<idx);el.classList.toggle('active',i===idx)});
   }
   if(!shown)safely(()=>director.update(t,rm));
   const paint=performance.now();if(!lite()||paint-previousPaint>=33||t>=plan.reveal&&!shown){previousPaint=paint;safely(()=>graphics.frame(t,rm,lite()));safely(()=>effects.frame(t+(endAt?Math.max(0,(paint-endAt)/1000):0),rm,lite()))}
   if(scene&&t<plan.reel&&!rm){try{scene.frame(t,cue,'pack',card.rarity);a.dataset.fallback='false'}catch{scene.dispose();scene=null;a.dataset.fallback='true'}}
   else if(scene){scene.dispose();scene=null;a.dataset.fallback='true'}
   if(t>=plan.reveal)showFinal(t);
   if(fill.current)fill.current.style.transform='scaleX('+clamp(t/cue.duration)+')';
   if(clockEl.current)clockEl.current.textContent=fmt(t)+' / '+fmt(cue.duration);
  }
  function playReaction(){
   if(!alive||skip||!shown)return;
   const pool=REVEAL_SOUNDS[card.rarity],remaining=pool.filter(x=>x!==recent.get(card.rarity)),src=pick(remaining.length?remaining:pool);
   recent.set(card.rarity,src);reaction.src=src;gain();void reaction.play().catch(()=>{});
  }
  function closeClip(failed=false){
   if(!clipActive)return;clipActive=false;clearTimeout(clipTimer);stopMedia(video);a.dataset.stadiumClip='false';setClipOpen(false);
   if(failed){setFailedVideo(true);playReaction()}
  }
  function openClip(){
   if(!alive||!shown||!videoUrl||clipActive||document.hidden)return;
   finalSound=true;bg.pause();reaction.pause();SFX.stopRevealSounds();
   clipActive=true;a.dataset.stadiumClip='true';setClipOpen(true);video.src=videoUrl;gain();
   clipTimer=setTimeout(()=>{if(clipActive&&video.readyState<2)closeClip(true)},8000);
   void video.play().catch(()=>{if(alive)closeClip(true)});
  }
  function finishSound(){if(finalSound||skip)return;finalSound=true;if(videoUrl)openClip();else playReaction()}
  function tick(now:number){
   if(!alive||!playing||skip)return;
   if(document.hidden){pause();return}
   let t=mode==='media'?bg.currentTime:Math.min(cue.duration,(now-start)/1000);
   if(mode==='media'&&bg.ended)t=cue.duration;
   if(mode==='media'&&t>prevTime+.025){prevTime=t;progressAt=now}
   if(mode==='media'&&!bg.ended&&now-progressAt>8000){toSilent();return}
   if(!Number.isFinite(t))t=clock;
   try{advance(Math.max(clock,t))}catch{doSkip();return}
   if(t>=cue.duration-.02||bg.ended){
    if(!endAt){endAt=now;finishSound()}
    if(now-endAt>1800){playing=false;return}
   }
   raf=requestAnimationFrame(tick);
  }
  function startTick(){if(!alive||skip)return;cancelAnimationFrame(raf);playing=true;progressAt=performance.now();raf=requestAnimationFrame(tick)}
  function toSilent(){
   if(!alive||skip||!ready)return;clearTimeout(mediaTimer);bg.pause();mode='silent';blocked=false;start=performance.now()-clock*1000;setNotice('');setPaused(false);startTick();
  }
  async function play(){
   if(!alive||skip||!ready)return;blocked=false;setNotice('');setPaused(false);if(mode==='silent'){toSilent();return}
   clearTimeout(mediaTimer);mediaTimer=setTimeout(()=>{if(alive&&!skip&&!playing)toSilent()},8000);
   try{await bg.play();clearTimeout(mediaTimer);if(!alive||skip||document.hidden||String(mode)==='silent'){bg.pause();if(alive&&!skip&&document.hidden)setPaused(true);return}startTick()}
   catch{clearTimeout(mediaTimer);if(!alive||skip||String(mode)==='silent')return;blocked=true;setNotice('Нажмите, чтобы начать открытие со звуком, или продолжите без музыки.')}
  }
  function pause(){
   if(!alive||skip||(!playing&&!clipActive&&reaction.paused))return;playing=false;pausedAt=performance.now();cancelAnimationFrame(raf);bg.pause();reaction.pause();video.pause();SFX.pauseRevealSounds();setPaused(true)
  }
  function resume(){
   if(!alive||skip)return;setPaused(false);SFX.resumeRevealSounds();
   if(clipActive){void video.play().catch(()=>closeClip(true));return}
   if(finalSound){if(!reaction.ended&&reaction.src)void reaction.play().catch(()=>{});return}
   if(pausedAt&&mode==='silent')start+=performance.now()-pausedAt;
   if(blocked||mode==='media')void play();else startTick()
  }
  function doSkip(){
   if(!alive||skip)return;skip=true;playing=false;clearTimeout(mediaTimer);cancelAnimationFrame(raf);stopMedia(bg);stopMedia(reaction);closeClip();SFX.stopRevealSounds();effects.frame(cue.duration+10,true,true);
   if(!shown)showFinal(plan.reveal,true);else {a.dataset.skip='true';setNotice('');setPaused(false)}
   if(fill.current)fill.current.style.transform='scaleX(1)';if(clockEl.current)clockEl.current.textContent='Пропущено';
  }
  const visibility=()=>{if(document.hidden)pause()};
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Tab'){const nodes=Array.from(a.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),[tabindex="0"]')).filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden');const first=nodes[0],last=nodes[nodes.length-1];if(first&&last&&((e.shiftKey&&document.activeElement===first)||(!e.shiftKey&&document.activeElement===last)||!a.contains(document.activeElement))){e.preventDefault();(e.shiftKey?last:first).focus();return}}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(clipActive)closeClip();else if(!shown)doSkip();else if(!closing.current){closing.current=true;closeRef.current()}}};
  document.addEventListener('visibilitychange',visibility);document.addEventListener('keydown',onKey,true);
  video.onloadedmetadata=()=>{a.dataset.stadiumClipAspect=video.videoWidth/Math.max(1,video.videoHeight)<.85?'portrait':video.videoWidth/video.videoHeight>1.3?'landscape':'square'};
  video.onended=()=>closeClip();video.onerror=()=>{if(clipActive)closeClip(true)};
  bg.onerror=()=>{if(ready&&!skip)toSilent()};
  control.current={skip:doSkip,resume,silent:toSilent,clip:()=>{if(shown)openClip()},closeClip:()=>closeClip(),gain};
  if(hardware){void import('./scene.js').then(m=>m.makeScene(sceneNode,'full')).then(s=>{if(!alive||skip||shown||clock>=plan.reel||rm){s.dispose();return}scene=s;s.renderer.domElement.addEventListener('webglcontextlost',()=>{scene?.dispose();scene=null;a.dataset.fallback='true'},{once:true})}).catch(()=>{a.dataset.fallback='true'})}
  void Promise.allSettled([director.preload(),graphics.preload()]).then(result=>{
   if(!alive||skip)return;
   if(result[0]?.status==='rejected'){doSkip();return}
   ready=true;try{director.start(run);a.dataset.stadiumActive=String(graphics.begin(run))}catch{doSkip();return}safely(()=>graphics.frame(0,rm,true));safely(()=>SFX.preloadRevealSfx());
   if(document.hidden){blocked=true;setNotice('Продолжите открытие, когда будете готовы.');return}void play()
  });
  return()=>{alive=false;control.current=inertControl;cancelAnimationFrame(raf);clearTimeout(clipTimer);clearTimeout(mediaTimer);rmQuery.removeEventListener('change',onMotion);document.removeEventListener('visibilitychange',visibility);document.removeEventListener('keydown',onKey,true);bg.onerror=null;video.onended=null;video.onerror=null;video.onloadedmetadata=null;stopMedia(bg);stopMedia(reaction);stopMedia(video);SFX.stopRevealSounds();scene?.dispose();director.reset();graphics.reset();effects.dispose();document.body.style.overflow=oldOverflow;if(previous===null)doc.removeAttribute('data-pack-opening');else doc.setAttribute('data-pack-opening',previous);release();if(previouslyFocused?.isConnected)previouslyFocused.focus({preventScroll:true})};
 },[card.instanceId,slug]); // Новый экземпляр на каждый результат очереди. Результат карточки неизменяем.
 return createPortal(<div className="fr-walkout-root" role="dialog" aria-modal="true" aria-label="Открытие клубного пака"><div ref={arena} className="arena">
  <div className="stadium" aria-hidden="true"/><canvas ref={canvas} className="stadium04-canvas" hidden aria-hidden="true"/><div className="tunnel-art" aria-hidden="true"/><div className="walk-light" aria-hidden="true"/><div ref={sceneHost} className="scene3d" aria-hidden="true"/><canvas ref={vfxCanvas} id="frwo-vfx" aria-hidden="true"/><div className="grade" aria-hidden="true"/><div className="flash" aria-hidden="true"/>
  <header className="frwo-topbar"><div className="frwo-brand"><div className="monogram">FR</div><div><b>FOOTBALLRACE</b><small>КЛУБНЫЙ ПАК</small></div></div><div className="header-actions"><button type="button" className="quiet" onClick={()=>setSettings(v=>!v)} aria-expanded={settings}>Звук</button><button type="button" className="quiet" onClick={()=>revealed?close():control.current.skip()}>{revealed?'В коллекцию':'Пропустить'}</button></div></header>
  {settings&&<div className="frwo-settings"><button type="button" onClick={()=>setMuted(v=>!v)}>{muted?'Включить звук':'Выключить звук'}</button><label>Музыка<input type="range" min="0" max="1" step=".05" value={music} onChange={e=>setMusic(+e.target.value)}/></label><label>Эффекты<input type="range" min="0" max="1" step=".05" value={fx} onChange={e=>setFx(+e.target.value)}/></label></div>}
  <main><section className="show" aria-label="Кинематографическое открытие"><div className="fallback-pack" aria-hidden="true"><img className="foil-body" src="/assets/walkout/packs/club-body.webp" alt=""/><img className="foil-flap" src="/assets/walkout/packs/club-flap.webp" alt=""/><span className="tear-seam"/></div>
   <div className="opening-copy" aria-hidden="true"><span>FOOTBALLRACE / CLUB SERIES</span><h2>Путь начинается</h2><p>Открытие пака</p></div>
   <div ref={directorHost} className="director" hidden/><div className="stage-content"/>
   {revealed&&<div id="frwo-final" className="final"><div className="final-side"><div className="grade-label">{RARITY_LABEL_RU[card.rarity]} карточка</div><div className="final-name">{card.playerName}</div><p>{clubName} · {positionTitleRu(card.position,card.roleGroup)}</p><p className="final-foot">Карточка в вашей коллекции</p></div><div className="card-wrap"><FutCard card={card} variant={variant} palette={palette} size="lg" interactive className="fr-walkout-card"/></div><div className="hero-light-gates" aria-hidden="true"><i/><i/><i/><i/></div><div className="side-actions"><p>Нажмите на карточку, чтобы перевернуть</p><button className="primary" type="button" onClick={close}>В коллекцию</button>{videoUrl&&!failedVideo&&<button className="quiet" type="button" onClick={()=>control.current.clip()}>Персональный ролик</button>}</div></div>}
   <div id="frwo-clip-cover" className="clip-cover" hidden={!clipOpen}><div className="clip-stage"><div className="clip-card-mirror"><div className="clip-card-copy">{clipOpen&&<FutCard card={card} variant={variant} palette={palette} size="lg" interactive={false} className="fr-walkout-card"/>}</div><div className="clip-player">{clipOpen?card.playerName:''}</div></div><div className="clip-jumbotron"><div className="clip-board-label"><span>FOOTBALLRACE</span><span>{clipOpen?clubName:''}</span></div><div className="clip-video-bed"><video ref={clipEl} id="frwo-clip" playsInline preload="none"/></div><div className="clip-board-foot">ПЕРСОНАЛЬНЫЙ МОМЕНТ</div></div></div><div className="clip-actions"><button className="quiet" type="button" onClick={()=>control.current.closeClip()}>К карточке</button><button className="quiet" type="button" onClick={close}>В коллекцию</button></div></div>
   {notice&&<div className="frwo-notice" role="status">{notice}{!notice.startsWith('Подготовка')&&<><br/><button className="quiet" type="button" onClick={()=>control.current.resume()}>Начать со звуком</button><button className="quiet" type="button" onClick={()=>control.current.silent()}>Без музыки</button></>}</div>}
   {paused&&<div className="pause-overlay"><button type="button" className="primary" onClick={()=>control.current.resume()}>Продолжить</button></div>}
   <footer className="telemetry"><ol id="frwo-steps" ref={steps}><li>Пак</li><li>Клуб</li><li>Позиция</li><li>Рейтинг / редкость</li><li>Редкость</li><li>Игрок</li></ol><div className="timeline"><div ref={fill} id="frwo-timeline-fill"/></div><div className="timeline-text"><span>{trackLabel}</span><span ref={clockEl}>00:00</span></div></footer>
  </section></main>
 </div></div>,document.body)
}
