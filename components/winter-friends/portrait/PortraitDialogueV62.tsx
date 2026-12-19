import {useEffect,useId,useRef,useState,type CSSProperties,type RefObject} from 'react'
import type {ResidentId} from '../../winter-master/map-residents/catalog'
import {portraitRigs} from './rigs'
import {readPortraitEmotion,type PortraitEmotion} from '../../winter-master/visual-v61/portraits/motion'
import {SpeechMorph,LABELS,type NativePortraitMotion,type Mouth,type VisemeScore} from './morph'
import './portraits.css'
import './portrait-v62.css'

export type PortraitDialogueV62Props={id:ResidentId;serial:number;text:string;reduced:boolean;active:boolean;viseme?:boolean;mimic?:boolean;voice?:(id:ResidentId)=>NativePortraitMotion|null}
type ActingMood=PortraitEmotion|'amused'|'tired'|'resolved'
type StyleBank=Readonly<Record<string,readonly [ActingMood,number,number]>>
let score:VisemeScore={}, profiles:StyleBank={}
let loading:Promise<void>|undefined
// Approved mode never needs the experimental timing chunk. On slow/cold hardware
// the same audio-clock fallback renders immediately; it never gates playback.
function loadScore(){
 loading??=import('./visemes.generated.json').then(asset=>{
  const data=asset.default as unknown as {score?:VisemeScore; profiles?:StyleBank}
  score=data.score??{};profiles=data.profiles??{}
 }).catch(()=>{})
}
const base='/art/map/residents-anime/'
const accentById:Record<ResidentId,readonly [number,number,number]>={malder:[.98,.93,.12],klyk:[1.02,1.08,-.06],fazzy:[.93,.89,.06],proxy:[1.04,.98,-.09],serge:[.91,1.08,.14]}
const mood:Record<ActingMood,readonly [number,number,number,number]>={calm:[.08,0,.03,0],laugh:[.68,.48,.21,.23],irritated:[-.53,.31,-.27,-.15],ironic:[.29,.17,-.09,.29],surprised:[.72,-.25,.25,-.13],amused:[.45,.38,.28,.19],tired:[-.31,.46,.02,.22],resolved:[.17,-.03,.22,-.13]}
const clamp=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
const setPose=(e:SVGElement|null,attr:string,n:string)=>{if(e&&e.getAttribute(attr)!==n)e.setAttribute(attr,n)}
const f=(n:number)=>n.toFixed(1)

function artistMouth(pose:Mouth,id:ResidentId,reaction:ActingMood){
 const [raw,width,round,smile,teeth,pressure]=pose,[a,b,slant]=accentById[id]
 const open=clamp(raw*a,0,1.15),w=clamp((width-.16*round)*49*b,20,56)
 const smileLift=(smile*9+(reaction==='laugh'||reaction==='amused'?7:reaction==='ironic'?4:reaction==='irritated'?-3:0))*open
 const lift=open*(10+round*10),depth=open*(23+round*15)
 const l=-w,r=w,cy=2, skew=slant*20+smileLift
 const left=cy+skew*.6,right=cy-skew
 const a0=f(l),a1=f(r)
 const outline=`M ${a0} ${f(left)} C ${f(l*.72)} ${f(-lift*.45)} ${f(l*.33)} ${f(-lift)} 0 ${f(-lift)} C ${f(r*.30)} ${f(-lift)} ${f(r*.75)} ${f(-lift*.48)} ${a1} ${f(right)} C ${f(r*.76)} ${f(depth*.55)} ${f(r*.32)} ${f(depth)} 0 ${f(depth)} C ${f(l*.33)} ${f(depth)} ${f(l*.77)} ${f(depth*.55)} ${a0} ${f(left)} Z`
 const teethY=-lift*.45+4+pressure*2
 const teethPath=`M ${f(l*.74)} ${f(-lift*.83)} Q 0 ${f(-lift*1.10)} ${f(r*.80)} ${f(-lift*.82)} L ${f(r*.66)} ${f(teethY)} Q 0 ${f(teethY+3)} ${f(l*.63)} ${f(teethY)} Z`
 return {open,outline,teethPath,teeth:clamp(teeth*open*2),lip:clamp(open*5),seal:pressure>.82&&open<.08}
}

function useNativeFace(ref:RefObject<HTMLDivElement|null>, props:PortraitDialogueV62Props, ready:boolean, emotion:PortraitEmotion){
 const read=useRef(props.voice);read.current=props.voice
 const {id,active,reduced,serial,viseme=true,mimic=true}=props
 useEffect(()=>{
  if(!ref.current||!ready||reduced)return
  if(viseme||mimic)loadScore()
  const e=ref.current,engine=new SpeechMorph()
  const svg=(sel:string)=>e.querySelector<SVGElement>(sel)
  const lip=svg('[data-lip]'), inner=svg('[data-teeth]'), cut=svg('[data-mouth-cut]'), shadow=svg('[data-jaw-shade]')
  let last=-1,epoch=0,frame=0,blinkAt=0,blinkEnd=-1,previous='',peak=0,turn=0
  const clear=()=>{
   engine.reset();e.dataset.blink='false';e.dataset.talking='false';e.dataset.sync='idle';e.dataset.viseme='rest'
   e.style.setProperty('--v62-talk','0')
   e.style.setProperty('--v62-brow','0')
   e.style.setProperty('--v62-squint','0')
   e.style.setProperty('--v62-cheek','0')
   e.style.setProperty('--v62-roll','0')
   setPose(lip,'opacity','0');setPose(inner,'opacity','0');setPose(shadow,'opacity','0')
  }
  const tick=(at:number)=>{
   if(document.hidden)return
   if(last<0){last=at;epoch=at;blinkAt=at+1050+serial%7*112}
   const d=(at-last)*.001
   if(d>=.026){
    last=at
    const actual=active?read.current?.(id):null
    const vis=engine.update(actual,d,viseme?score:{})
    const profile=mimic&&actual?profiles[actual.file]:undefined
    const expression=mimic?(profile?.[0]??emotion):'calm'
    const p=artistMouth(vis.mouth,id,expression)
    setPose(lip,'d',p.outline);setPose(cut,'d',p.outline);setPose(lip,'opacity',p.lip.toFixed(2))
    setPose(inner,'d',p.teethPath);setPose(inner,'opacity',p.teeth.toFixed(2))
    setPose(shadow,'opacity',(p.open*.18).toFixed(2))
    const [brow,squint,cheek,roll]=mood[expression]
    const age=actual?.position??Math.min(4,(at-epoch)*.001)
    peak+=(clamp(p.open*1.32)-peak)*(1-Math.exp(-Math.min(.09,d)/.121))
    const onset=profile?profile[1]/100:.10
    const accent=profile?Math.exp(-((age-profile[2]/100)**2)/.095)*.35:0
    turn+=((age>onset?(1-Math.exp(-(age-onset)*7))*Math.exp(-(age-onset)*.68)+accent:0)-turn)*.21
    e.style.setProperty('--v62-talk',(mimic?peak:0).toFixed(3))
    e.style.setProperty('--v62-brow',(mimic?turn*brow+peak*.20:0).toFixed(3))
    e.style.setProperty('--v62-squint',(mimic?turn*squint+peak*.09:0).toFixed(3))
    e.style.setProperty('--v62-cheek',(mimic?Math.max(0,turn*cheek)+peak*.25:0).toFixed(3))
    e.style.setProperty('--v62-roll',(mimic?turn*roll+Math.sin(age*3.1)*peak*.13:0).toFixed(3))
    if(at>=blinkAt){blinkEnd=at+112;blinkAt=at+1900+((serial*211+Math.floor(age*71))%2200)}
    const blink=at<blinkEnd
    const state=[p.seal?'seal':LABELS[vis.pose],actual?(vis.aligned?'aligned':'envelope'):'idle',vis.voice,blink,expression]
    const key=state.join(':')
    if(key!==previous){
     previous=key;e.dataset.viseme=String(state[0]);e.dataset.sync=String(state[1]);e.dataset.talking=String(state[2]);e.dataset.blink=String(state[3]);e.dataset.emotion=String(state[4])
    }
   }
   frame=requestAnimationFrame(tick)
  }
  const restart=()=>{
   cancelAnimationFrame(frame);last=-1;peak=turn=0;previous='';blinkEnd=-1;clear()
   if(!document.hidden)frame=requestAnimationFrame(tick)
  }
  restart();document.addEventListener('visibilitychange',restart)
  return ()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',restart);clear()}
 },[id,serial,ready,reduced,active,emotion,viseme,mimic,ref])
}

export function PortraitDialogueV62(props:PortraitDialogueV62Props){
 const {id,text,reduced}=props, rig=portraitRigs[id], holder=useRef<HTMLDivElement>(null)
 const [decoded,setDecoded]=useState(false),emotion=readPortraitEmotion(text),uid=useId()
 const shade=uid+'-skin',cut=uid+'-mouth'
 useNativeFace(holder,props,decoded,emotion)
 if(!rig)return null
 const [x,y,w,h,ang=0]=rig.mouth,ratio=rig.ratio??1,src=base+rig.file
 const style={'--portrait-accent':rig.accent,'--portrait-aspect':ratio,'--portrait-focus':rig.focus??'50%'} as CSSProperties
 return <div ref={holder} className="v61-dialogue-portrait v62-dialogue-portrait" style={style} aria-hidden="true" data-testid="v62-dialogue-portrait"
  data-ready={String(decoded)} data-mimic={String(props.mimic!==false)} data-emotion={emotion} data-reduced={String(reduced)} data-talking="false" data-blink="false" data-sync="idle" data-viseme="rest">
   <div className="v61-portrait-backlight"/>
   <div className="v61-portrait-rig v62-portrait-bust">
    <img className="v61-portrait-paint" src={src} alt="" decoding="async" draggable={false}
      onLoad={event=>setDecoded(event.currentTarget.naturalWidth>0)} onError={()=>setDecoded(false)}/>
    <div className="v62-portrait-shoulder" aria-hidden="true"><img src={src} alt="" draggable={false}/></div>
    <svg className="v61-portrait-face" viewBox={`0 0 1000 ${1000/ratio}`} aria-hidden="true">
     <defs>
      <radialGradient id={shade}><stop offset=".62" stopColor={rig.skin}/><stop offset="1" stopColor={rig.skin} stopOpacity="0"/></radialGradient>
      <clipPath id={cut}><path data-mouth-cut/></clipPath>
     </defs>
     {rig.eyes.map(([ex,ey,ew,eh,angle=0],i)=><g key={i} transform={`translate(${ex} ${ey}) rotate(${angle}) scale(${ew/100} ${eh/48})`}>
      <path className="v62-eye-brow" d={i===0?"M-48 -25 Q-1 -43 45 -33":"M-47 -29 Q2 -43 45 -28"} stroke={rig.ink} fill="none" strokeWidth="5.6" strokeLinecap="round"/>
      <path className="v62-eye-squint" d="M-40 8 Q0 16 39 5" stroke={rig.ink} fill="none" strokeWidth="3.3" strokeLinecap="round"/>
      <ellipse className="v62-cheek" cx={i===0?-38:41} cy="54" rx="40" ry="15" fill={rig.lip}/>
      <g className="v61-portrait-blink">
       <ellipse cx="0" cy="0" rx="63" ry="31" fill={`url(#${shade})`}/>
       <path d="M-44 2 Q-5 25 43 4" fill="none" stroke={rig.ink} strokeWidth="6.8" strokeLinecap="round"/>
      </g>
     </g>)}
     <g transform={`translate(${x} ${y}) rotate(${ang}) scale(${w/100} ${h/53})`}>
      <path data-jaw-shade opacity="0" d="M-40 20 Q0 46 42 17 Q22 63 -13 58 Q-35 47-40 20Z" fill={rig.ink}/>
      <path data-lip opacity="0" fill={rig.ink} stroke={rig.lip} strokeWidth="3.1" strokeLinejoin="round"/>
      <g clipPath={`url(#${cut})`}><path data-teeth opacity="0" fill="#ffe5d9"/></g>
     </g>
    </svg>
   </div>
  </div>
}
