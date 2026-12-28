'use client';

import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useSecretWishAudio} from './secret-wish-audio';
import {WISH_MIDNIGHT_AT} from '../../lib/secret-wish/model';
import {SHOW_DURATION_MS,REDUCED_SHOW_DURATION_MS,showActAt,eligibleNewYearShow,showStorageKey,SHOW_SFX_ONSETS,residentAt,personalizedGreeting} from './midnight-show-score';
import styles from './midnight-city.module.css';
import {createCityChoreographer} from './midnight-city-choreography';

// World-space positions mapped to the original 1774×887 night city photograph.
// This layer is independent of route cells, camera/pan/zoom, secret hotspots and reward state.
const WORLD_W=1774,WORLD_H=887;
const WARM='rgb(255,191,92)';
type RGB=readonly[number,number,number];
const CHAMPAGNE=[255,215,145] as const;
const BRASS=[255,181,70] as const;
const PEARL=[255,244,218] as const;
const CRIMSON=[255,95,89] as const;
const ICE=[126,202,255] as const;
const EMERALD=[104,235,184] as const;
const rgb=(c:RGB)=>`rgb(${c.join(',')})`;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>{const a=clamp(v);return a*a*(3-2*a);};
function rng(seed:number){let x=seed|0;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)/4294967296;};}

type Building={x:number;y:number;radius:number;delay:number;windows:readonly(readonly[number,number])[]};
// Hand-placed against the stable map atlas (displayed reference: 1500×750).
// Lights belong to existing windows, not floating lights on roofs.
function house(x:number,y:number,radius:number,delay:number,windows:Building['windows']):Building{
 return {x:x/1500*WORLD_W,y:y/750*WORLD_H,radius:radius/1500*WORLD_W,delay,
 windows:windows.map(([px,py])=>[px/1500*WORLD_W,py/750*WORLD_H])};
}
const BUILDINGS=[
 house(307,202,98,.1,[[280,183],[288,183],[296,189],[301,199],[318,197],[328,194],[336,170],[349,200],[360,213],[378,209],[395,199],[412,195]]),
 house(159,306,55,.48,[[137,316],[144,301],[156,305],[168,311],[177,319],[183,332]]),
 house(210,486,95,1.12,[[174,417],[183,445],[191,472],[203,481],[213,513],[240,472],[254,450],[265,440],[174,555],[191,565]]),
 house(351,564,85,1.64,[[303,558],[317,549],[340,551],[350,554],[377,548],[394,551],[405,563],[412,576]]),
 house(529,551,55,1.9,[[508,543],[515,557],[533,540],[545,552],[551,567],[530,583],[519,575]]),
 house(416,407,54,1.02,[[393,399],[407,402],[417,405],[439,412],[450,415],[456,433],[432,433],[408,425]]),
 house(550,299,65,.66,[[529,296],[540,307],[549,304],[570,284],[582,288],[590,307],[608,295],[620,282],[631,276]]),
 house(773,335,116,1.3,[[741,293],[766,269],[778,287],[786,310],[739,315],[811,330],[735,348],[778,373],[809,356],[751,391]]),
 house(813,159,61,.38,[[778,171],[795,160],[812,145],[814,164],[827,160],[839,171],[845,188],[863,176]]),
 house(935,330,56,1.5,[[902,307],[912,320],[927,329],[936,338],[950,342],[966,360],[980,360],[994,347]]),
 house(1177,197,105,.65,[[1057,194],[1094,209],[1121,206],[1167,223],[1187,224],[1203,238],[1238,216],[1282,194]]),
 house(1240,274,53,1.15,[[1211,261],[1220,278],[1238,264],[1247,280],[1254,295],[1270,291],[1283,277]]),
 house(1204,402,76,1.55,[[1187,398],[1207,405],[1217,411],[1225,394],[1241,436],[1247,448],[1262,466],[1275,447],[1293,456]]),
 house(1029,568,60,2.1,[[984,547],[1000,556],[1011,550],[1032,578],[1044,584],[1063,595],[1071,582]]),
] as const;

type Burst={at:number;x:number;y:number;sourceX:number;sourceY:number;color:RGB;size:number;shape:'peony'|'willow'|'chrysanthemum';seed:number};
// Original cue's transients at .64, 1.43, 2.37, 3.21, 4.15 sec; delay = 1.18.
// Wider salutes descend with gravity and drag instead of flat geometric circles.
const INTRO_BURSTS:Burst[]=[
 {at:1.636,x:.39,y:.25,sourceX:.34,sourceY:.51,color:CHAMPAGNE,size:162,shape:'chrysanthemum',seed:2141},
 {at:2.774,x:.73,y:.23,sourceX:.68,sourceY:.49,color:ICE,size:142,shape:'peony',seed:8770},
 {at:3.263,x:.49,y:.38,sourceX:.45,sourceY:.57,color:CRIMSON,size:147,shape:'peony',seed:1872},
 {at:4.101,x:.84,y:.36,sourceX:.84,sourceY:.58,color:EMERALD,size:151,shape:'chrysanthemum',seed:9518},
 {at:5.298,x:.605,y:.25,sourceX:.57,sourceY:.58,color:BRASS,size:212,shape:'willow',seed:9726},
];
// Finite choreography, not a repeating particle loop. Each act has a distinct
// rhythm, colour and silhouette. Times are measured spectral-flux peaks in the owner-supplied recording. Bounded overlaps; no continuous GPU effects.
const BURSTS:Burst[]=[...INTRO_BURSTS,
 ...([
 [12.611,.23,.27,CHAMPAGNE,166,'chrysanthemum'],[13.968,.42,.24,ICE,148,'peony'],[16.642,.52,.23,BRASS,248,'willow'],[17.361,.29,.26,CHAMPAGNE,172,'chrysanthemum'],[18.209,.78,.26,ICE,170,'peony'],
 [20.234,.34,.24,EMERALD,205,'peony'],[21.361,.68,.22,BRASS,220,'chrysanthemum'],[22.040,.52,.20,PEARL,176,'chrysanthemum'],[25.602,.75,.22,CRIMSON,145,'peony'],[29.633,.48,.29,BRASS,208,'willow'],
 [36.587,.74,.24,ICE,175,'chrysanthemum'],[38.582,.57,.34,PEARL,140,'peony'],[40.378,.87,.30,EMERALD,162,'chrysanthemum'],[43.960,.66,.23,ICE,212,'willow'],
 [48.440,.76,.17,CHAMPAGNE,172,'peony'],[50.006,.56,.27,ICE,166,'peony'],[54.706,.82,.22,PEARL,220,'willow'],
 [64.553,.38,.26,CRIMSON,165,'chrysanthemum'],[67.018,.63,.24,EMERALD,146,'peony'],[69.921,.49,.32,CHAMPAGNE,210,'willow'],
 [74.401,.31,.25,BRASS,175,'peony'],[77.534,.68,.22,CRIMSON,164,'chrysanthemum'],[79.998,.48,.18,PEARL,220,'willow'],[85.146,.58,.31,EMERALD,175,'peony'],
 [91.861,.40,.23,CHAMPAGNE,185,'chrysanthemum'],[92.310,.73,.23,CHAMPAGNE,185,'chrysanthemum'],[94.565,.56,.16,PEARL,248,'willow'],
 [98.586,.27,.25,CRIMSON,166,'peony'],[99.474,.82,.24,ICE,172,'peony'],[101.270,.53,.27,BRASS,221,'chrysanthemum'],
 [105.740,.39,.19,BRASS,205,'willow'],[106.418,.73,.19,BRASS,205,'willow'],[107.985,.26,.26,CRIMSON,160,'chrysanthemum'],[108.424,.56,.23,CHAMPAGNE,256,'chrysanthemum'],[109.771,.83,.24,ICE,180,'chrysanthemum'],[110.220,.44,.17,PEARL,205,'willow'],[112.015,.65,.19,BRASS,200,'willow'],
 ] as const).map(([at,x,y,color,size,shape],i)=>({at,x,y,sourceX:x+(i%2?.025:-.025),sourceY:.58,color,size,shape,seed:5243+i*9751}))
];
interface Spark{vx:number;vy:number;drag:number;life:number;phase:number;color:RGB;radius:number;trail:number;gravity:number;flicker:boolean;}
function sparksFor(b:Burst,reducedBudget:boolean){
 const random=rng(b.seed);const n=reducedBudget?65:100;
 const list:Spark[]=[];
 for(let i=0;i<n;i++){
  // Spherical shell projected onto the image plane; overlapping cores and trails
  // receive the same ballistic motion. No repeated identical radial CSS vectors.
  const angle=i*2.39996323+random()*.18;
  const sphere=Math.sqrt(Math.max(.04,1-(2*random()-1)**2));
  const radial=b.size*(b.shape==='willow'?1.26:1.43)*sphere*(.74+.32*random());
  const pale=random()<.35;const tail=b.shape==='willow'?.19+.22*random():b.shape==='chrysanthemum'?.095+.13*random():.045+.08*random();
  list.push({vx:Math.cos(angle)*radial,vy:Math.sin(angle)*radial*.95,drag:.75+.42*random(),life:(b.shape==='willow'?3.75:2.65)+random()*.85,phase:random()*7,color:pale?PEARL:b.color,radius:1.32+random()*1.7,trail:tail,gravity:25+20*random(),flicker:i%7===0});
 }
 // Short, denser central coals in an independent warm tint.
 for(let i=0;i<(reducedBudget?8:15);i++){const angle=random()*Math.PI*2,v=b.size*(.12+random()*.36);list.push({vx:Math.cos(angle)*v,vy:Math.sin(angle)*v,drag:.9,life:.65+random()*.78,phase:random()*6,color:PEARL,radius:1.15+random(),trail:.056,gravity:36,flicker:false});}
 return list;
}
function halo(color:RGB){const c=document.createElement('canvas');c.width=c.height=160;const g=c.getContext('2d')!;const gradient=g.createRadialGradient(80,80,0,80,80,80);gradient.addColorStop(0,`rgba(${color.join(',')},.96)`);gradient.addColorStop(.15,`rgba(${color.join(',')},.4)`);gradient.addColorStop(.52,`rgba(${color.join(',')},.11)`);gradient.addColorStop(1,`rgba(${color.join(',')},0)`);g.fillStyle=gradient;g.fillRect(0,0,160,160);return c;}
function point(s:Spark,t:number,x:number,y:number){const d=(1-Math.exp(-s.drag*t))/s.drag;return[x+s.vx*d,y+s.vy*d+s.gravity*t*t] as const;}
function drawWindows(ctx:CanvasRenderingContext2D,glow:HTMLCanvasElement,time:number,staticFrame:boolean){
 ctx.globalCompositeOperation='screen';
 const end=staticFrame?1:1-ease((time-113)/7);
 for(const b of BUILDINGS){const delay=b.delay*4.8;const travel=time-16.642-Math.hypot(b.x-910,b.y-447)/270;const wave=travel>=0&&travel<2.1?Math.sin(travel/2.1*Math.PI)*.44:0;const finale=time>=91?(.20+.20*Math.sin(time*5.6+b.delay)):0;const lit=(staticFrame?.85:ease((time-delay)/1.8))*(1+wave+finale)*end;if(lit<=0)continue;
  ctx.globalAlpha=Math.min(.76,.31*lit);const radius=b.radius*1.6;ctx.drawImage(glow,b.x-radius,b.y-radius*.8,radius*2,radius*1.6);
  for(let i=0;i<b.windows.length;i++){const[x,y]=b.windows[i]!;const level=lit*(staticFrame?1:ease((time-delay-i*.085)/.55));
   ctx.globalAlpha=.28*level;ctx.drawImage(glow,x-9,y-9,18,18);ctx.globalAlpha=Math.min(1,.8*level);ctx.fillStyle=WARM;ctx.fillRect(x-1.25,y-1.6,2.5,3.2);
  }
 }
 ctx.globalAlpha=1;
}
function launchPoint(b:Burst,t:number){const k=clamp(t),yCurve=1-Math.pow(1-k,1.36);return [(b.sourceX+(b.x-b.sourceX)*k)*WORLD_W,(b.sourceY+(b.y-b.sourceY)*yCurve)*WORLD_H] as const;}
function drawStadiumBeams(ctx:CanvasRenderingContext2D,t:number){
 const strength=ease((t-35)/3)*(1-ease((t-59)/4))+.45*ease((t-91)/2)*(1-ease((t-112)/3));if(strength<=0)return;
 ctx.globalCompositeOperation='screen';
 for(let i=0;i<3;i++){const x=(.696+i*.037)*WORLD_W,y=(.237+i*.017)*WORLD_H;
  const angle=-Math.PI/2+.38*Math.sin(t*.38+i*1.35);const width=.038,length=295;
  const ex=x+Math.cos(angle)*length,ey=y+Math.sin(angle)*length;
  const gradient=ctx.createLinearGradient(x,y,ex,ey);gradient.addColorStop(0,'rgba(189,224,255,.25)');gradient.addColorStop(1,'rgba(189,224,255,0)');
  ctx.globalAlpha=Math.min(1,strength*.85);ctx.fillStyle=gradient;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(angle-width)*length,y+Math.sin(angle-width)*length);ctx.lineTo(x+Math.cos(angle+width)*length,y+Math.sin(angle+width)*length);ctx.closePath();ctx.fill();
 }ctx.globalAlpha=1;
}
function drawLaunch(ctx:CanvasRenderingContext2D,b:Burst,glow:HTMLCanvasElement,time:number){
 const span=.58,k=(time-(b.at-span))/span;if(k<0||k>=1)return;
 const[x,y]=launchPoint(b,k);const[x0,y0]=launchPoint(b,k-.14);
 ctx.globalAlpha=.42;ctx.drawImage(glow,x-19,y-19,38,38);
 ctx.globalAlpha=.78;ctx.strokeStyle=rgb(CHAMPAGNE);ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x,y);ctx.stroke();
 ctx.globalAlpha=.9;ctx.fillStyle=rgb(PEARL);ctx.fillRect(x-1,y-1,2,2);
}
function drawBurst(ctx:CanvasRenderingContext2D,b:Burst,sparks:Spark[],glow:HTMLCanvasElement,time:number){
 const t=time-b.at;if(t<0||t>4.5)return;const x=b.x*WORLD_W,y=b.y*WORLD_H;
 // A brief airborne reflection falls onto the snowy roofs below each shell.
 const flash=Math.exp(-t*3.1);ctx.globalAlpha=.33*flash;ctx.drawImage(glow,x-b.size*1.55,y-b.size*.55,b.size*3.1,b.size*2.2);
 ctx.globalAlpha=.85*Math.exp(-t*10);ctx.drawImage(glow,x-32,y-32,64,64);
 ctx.lineCap='round';
 for(const s of sparks){if(t>=s.life)continue;
  const fade=Math.pow(1-t/s.life,.91)*Math.min(1,t/.045+.25);const flicker=s.flicker&&t>.6?.7+.3*Math.sin(t*21+s.phase):1;const a=clamp(fade*flicker);if(a<.018)continue;
  const[px,py]=point(s,t,x,y),[bx,by]=point(s,Math.max(0,t-s.trail),x,y);
  ctx.globalAlpha=a*.34;ctx.lineWidth=s.radius*3.1;ctx.strokeStyle=rgb(s.color);ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(px,py);ctx.stroke();
  ctx.globalAlpha=a*.97;ctx.lineWidth=s.radius*.93;ctx.strokeStyle=rgb(s.color);ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(px,py);ctx.stroke();
  ctx.globalAlpha=a*.65;ctx.drawImage(glow,px-6,py-6,12,12);ctx.globalAlpha=a;ctx.fillStyle=rgb(s.color);ctx.fillRect(px-s.radius*.68,py-s.radius*.68,s.radius*1.36,s.radius*1.36);
  ctx.globalAlpha=a*.72;ctx.fillStyle=rgb(PEARL);ctx.fillRect(px-.63,py-.63,1.26,1.26);
 }
 ctx.globalAlpha=1;
}

function CityScene({reduced,onDone,onDismiss,nickname}:{reduced:boolean;onDone:()=>void;onDismiss:()=>void;nickname?:string|null}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const sound=useSecretWishAudio(true,false);
 const [second,setSecond]=useState(0);
 const startTime=useRef(performance.now());
 const [soundPrompt,setSoundPrompt]=useState(false);
 // Musical timeline is driven by actual decoded media time whenever audible;
 // the monotonic visual clock is a graceful fallback for muted/autoplay/IO.
 const elapsed=React.useCallback(()=>sound.getCueTime('new-year-show')??(performance.now()-startTime.current)/1000,[sound.getCueTime]);
 const clickSound=React.useCallback(()=>{sound.start();void sound.play('new-year-show',Math.min(119,elapsed())).then(ok=>setSoundPrompt(!ok));},[sound.play,sound.start,elapsed]);
 useEffect(()=>{
  let alive=true;
  if(reduced){void sound.play('chimes');return()=>sound.cancelCue('chimes');}
  sound.prepareCue('new-year-show');
  void sound.play('new-year-show').then(ok=>{if(alive)setSoundPrompt(!ok);});
  const fired=new Set<number>();
  const pulse=window.setInterval(()=>{
    const t=elapsed();if(t>=6.20&&t<6.65&&!fired.has(6.20)){fired.add(6.20);void sound.play('new-year-train');}for(const at of SHOW_SFX_ONSETS){if(t>=at-.60&&t<at+.35&&!fired.has(at)){fired.add(at);void sound.play('fireworks');}}
  },30);
  return()=>{alive=false;window.clearInterval(pulse);sound.cancelCue('new-year-show');sound.cancelCue('fireworks');sound.cancelCue('new-year-train');};
 },[reduced,sound.play,sound.prepareCue,sound.cancelCue,elapsed]);
 useEffect(()=>{if(reduced)return;const t=window.setInterval(()=>setSecond(Math.floor(Math.max(0,elapsed()))),180);return()=>window.clearInterval(t);},[reduced,elapsed]);
 useEffect(()=>{
  const el=canvas.current;if(!el)return;const ctx=el.getContext('2d',{alpha:true});if(!ctx)return;
  let frame=0;let alive=true;const start=performance.now();
  const warm=halo([255,191,92]),palette=new Map<string,HTMLCanvasElement>();const halos=BURSTS.map(b=>{const key=b.color.join(',');let value=palette.get(key);if(!value){value=halo(b.color);palette.set(key,value);}return value;});
  const lowBudget=window.innerWidth<=600||navigator.hardwareConcurrency<=4;
  const particles=BURSTS.map(b=>sparksFor(b,lowBudget));
  const choreographer=reduced?null:createCityChoreographer(lowBudget);
  const resize=()=>{const cssWidth=el.clientWidth,cssHeight=el.clientHeight;if(!cssWidth||!cssHeight)return;const dpr=Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(2_000_000/(cssWidth*cssHeight)));const w=Math.max(1,Math.floor(cssWidth*dpr)),h=Math.max(1,Math.floor(cssHeight*dpr));if(el.width!==w||el.height!==h){el.width=w;el.height=h;}};
  const draw=(now:number)=>{
   if(!alive)return;resize();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,el.width,el.height);ctx.setTransform(el.width/WORLD_W,0,0,el.height/WORLD_H,0,0);
   const time=elapsed();
   // Night air has a soft cool veil between the city and the airborne sparks.
   // Keep the map fully visible: no flash, no black cinematic overlay.
   if(!reduced){const alpha=ease((time-.5)/1.2)*(1-ease((time-113)/7));const mist=ctx.createLinearGradient(0,0,0,WORLD_H);mist.addColorStop(0,'rgba(4,13,31,.32)');mist.addColorStop(.63,'rgba(4,13,31,.17)');mist.addColorStop(1,'rgba(4,13,31,0)');ctx.globalAlpha=alpha;ctx.fillStyle=mist;ctx.fillRect(0,0,WORLD_W,WORLD_H);ctx.globalAlpha=1;}
   drawWindows(ctx,warm,time,reduced);if(!reduced)drawStadiumBeams(ctx,time);
   if(choreographer){choreographer.draw(ctx,time);el.dataset.actorsReady=String(choreographer.assetsReady());}
   if(!reduced){for(let i=0;i<BURSTS.length;i++){const b=BURSTS[i]!;if(b.at<16||(b.at>=64&&b.at<91&&![64.553,74.401,85.146].includes(b.at)))continue;drawLaunch(ctx,b,halos[i]!,time);drawBurst(ctx,b,particles[i]!,halos[i]!,time);}}
   else{ // static elegant stars above the city: no motion, no flashes.
    for(const i of [0,1,4]){const b=BURSTS[i]!,x=b.x*WORLD_W,y=b.y*WORLD_H;ctx.globalAlpha=.2;ctx.drawImage(halos[i]!,x-35,y-35,70,70);ctx.globalAlpha=.8;ctx.strokeStyle=rgb(b.color);ctx.lineWidth=1.25;ctx.beginPath();ctx.moveTo(x-6,y);ctx.lineTo(x+6,y);ctx.moveTo(x,y-6);ctx.lineTo(x,y+6);ctx.stroke();}
   }
   ctx.globalAlpha=1;if(!reduced&&time<SHOW_DURATION_MS/1000)frame=requestAnimationFrame(draw);
  };
  draw(start);
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{if(reduced)draw(performance.now());});observer?.observe(el);
  return()=>{alive=false;cancelAnimationFrame(frame);observer?.disconnect();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,el.width,el.height);};
 },[reduced,elapsed]);
 useEffect(()=>{const timer=window.setTimeout(onDone,reduced?REDUCED_SHOW_DURATION_MS:SHOW_DURATION_MS);return()=>window.clearTimeout(timer);},[reduced,onDone]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();onDismiss();}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[onDismiss]);
 const act=showActAt(second);
 const resident=residentAt(second);
 const mobilePan=act.at===36?-93:act.at===0?Math.max(28,Math.min(96,(.5-(375+570*ease(second/15.5)-145)/1774)*360)):act.at===64 ? Math.max(-66,Math.min(66,((.5-(-240+2250*Math.max(0,Math.min(1,(second-64)/26)))/1774)*170))) : (.5-act.focus)*170;
 const title=reduced?personalizedGreeting(nickname):act.at===113?personalizedGreeting(nickname):act.title;
 const timeLeft=Math.max(0,120-second);
 return createPortal(<div className={styles.fullShow} role="region" aria-label="Новогоднее шоу FootballRace" data-testid="midnight-city-celebration" data-reduced={reduced?'true':'false'} data-act={act.at} data-elapsed={second}>
  <div className={styles.backdrop} aria-hidden="true"/>
  <div className={styles.world} data-act={act.at} style={{'--show-focus':act.focus,'--show-zoom':act.zoom,'--show-pan-x':act.panX+'vw','--show-pan-y':act.panY+'vh','--show-mobile-pan':mobilePan+'vw'} as React.CSSProperties}>
   <div className={styles.worldPhoto}/><canvas ref={canvas} className={styles.art} data-testid="midnight-city-fireworks" aria-hidden="true"/>
  </div>
  <div className={styles.vignette}/>
  <div className={styles.upper}><span>FOOTBALLRACE <i/> ЗИМНЯЯ СТОЛИЦА</span><button type="button" className={styles.dismissNew} data-testid="midnight-city-dismiss" onClick={onDismiss}>Пропустить <b>×</b></button></div>
  <div className={styles.greeting} key={act.at} data-testid="midnight-city-clock" role="status" aria-live="polite"><div className={styles.eyebrow}>{act.tag}</div><h2>{title}</h2><p>{reduced?'Зимняя столица · Ночь чудес':act.caption}</p></div>
  {!reduced&&resident&&<aside key={resident.name} className={styles.resident} data-testid="midnight-resident-greeting" data-resident={resident.name} aria-live="polite"><div className={styles.residentPortrait}><img src={resident.portrait} alt=""/></div><div><span>ПОЗДРАВЛЕНИЕ ИЗ ГОРОДА</span><strong>{resident.name}</strong><p>{resident.text}</p></div></aside>}
  <footer className={styles.bottom}><div className={styles.progressInfo}><span>{reduced?'ПРАЗДНИК 2027':'НОВОГОДНЕЕ ШОУ'}</span>{!reduced&&<span>{Math.floor(timeLeft/60)}:{String(timeLeft%60).padStart(2,'0')}</span>}</div><div className={styles.progress}><i style={{transform:`scaleX(${reduced?1:Math.min(1,second/120)})`}}/></div>
  {soundPrompt&&<button type="button" className={styles.enableSound} data-testid="midnight-city-enable-audio" onClick={clickSound}>♫ Включить звук</button>}</footer>
 </div>,document.body);
}
export interface MidnightCityCelebrationProps{
 serverNow?:number|null; visible?:boolean; canStart?:boolean; canStartNow?:()=>boolean; replayKey?:number; storageScope?:string; roomFree?:()=>boolean; nickname?:string|null;
}
// Start only after a confirmed server time, once per event/profile/browser. A
// blocked or background tab does not consume the presentation. Web Locks
// coordinate simultaneous tabs where supported; localStorage is the fallback.
export function MidnightCityCelebration({serverNow,visible=true,canStart=true,canStartNow,replayKey=0,storageScope='live',roomFree,nickname}:MidnightCityCelebrationProps){
 const replayed=useRef(replayKey),seen=useRef(false),serial=useRef(0),pending=useRef(false);
 const [run,setRun]=useState<number|null>(null),[reduced,setReduced]=useState(false);
 const current=useRef({visible,canStart,canStartNow,roomFree,serverNow});current.current={visible,canStart,canStartNow,roomFree,serverNow};
 useEffect(()=>{const m=window.matchMedia('(prefers-reduced-motion: reduce)');const sync=()=>setReduced(m.matches);sync();m.addEventListener?.('change',sync);return()=>m.removeEventListener?.('change',sync);},[]);
 useEffect(()=>{
  let alive=true;const key=showStorageKey(storageScope);
  const eligible=()=>{const v=current.current;return alive&&v.visible&&v.canStart&&(!v.canStartNow||v.canStartNow())&&!document.hidden&&(!v.roomFree||v.roomFree())&&eligibleNewYearShow(v.serverNow,WISH_MIDNIGHT_AT);};
  const claim=()=>{if(!eligible()||seen.current)return;try{if(localStorage.getItem(key)){seen.current=true;return;}localStorage.setItem(key,'1');}catch{}seen.current=true;setRun(++serial.current);};
  const check=()=>{if(!eligible()||seen.current||pending.current)return;pending.current=true;if(navigator.locks){void navigator.locks.request(key,()=>claim()).catch(()=>claim()).finally(()=>pending.current=false);}else{try{claim();}finally{pending.current=false;}}};
  if(!eligibleNewYearShow(serverNow,WISH_MIDNIGHT_AT)||seen.current)return;
  check();const t=window.setInterval(()=>{if(seen.current)window.clearInterval(t);else check();},350);const onVisible=()=>{if(!document.hidden)check();};document.addEventListener('visibilitychange',onVisible);
  return()=>{alive=false;window.clearInterval(t);document.removeEventListener('visibilitychange',onVisible);};
 },[storageScope,serverNow]);
 useEffect(()=>{if(replayed.current===replayKey)return;replayed.current=replayKey;if(replayKey>0&&visible&&!document.hidden)setRun(++serial.current);},[replayKey,visible]);
 useEffect(()=>{if(!visible)setRun(null);},[visible]);
 useEffect(()=>{if(run===null||!roomFree)return;const t=window.setInterval(()=>{if(!roomFree())setRun(null);},400);return()=>window.clearInterval(t);},[run,roomFree]);
 useEffect(()=>{const hidden=()=>{if(document.hidden)setRun(null);};document.addEventListener('visibilitychange',hidden);return()=>document.removeEventListener('visibilitychange',hidden);},[]);
 const done=React.useCallback(()=>setRun(null),[]);
 return run!==null&&visible?<CityScene key={run} reduced={reduced} onDone={done} onDismiss={done} nickname={nickname}/>:null;
}
