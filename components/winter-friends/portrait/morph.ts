import type {PortraitVoiceMotion} from '../../winter-master/visual-v61/portraits/motion'
export type NativePortraitMotion = PortraitVoiceMotion & {file:string;duration?:number}
export type Mouth = readonly [open:number, width:number, round:number, smile:number, teeth:number, pressure:number]
export type VisemeId=0|1|2|3|4|5|6|7
export const LABELS=['rest','open','round','narrow','seal','teeth','gentle','sibilant'] as const
const shapes: readonly [Mouth, Mouth, Mouth, Mouth, Mouth, Mouth, Mouth, Mouth]=[
 [0,.82,0,0,0,.40], [1,.99,.14,.12,.58,.18], [.72,.49,.93,0,.20,.27],
 [.48,1.08,.04,.30,.67,.24], [.025,1.0,0,.04,0,1.0], [.35,.96,.04,.10,1,.65],
 [.45,.84,.16,.03,.35,.47], [.30,1.07,.08,.15,.68,.73],
]
export type VisemeScore=Readonly<Record<string,readonly number[]>>
const clamp=(n:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n))
const mix=(a:Mouth,b:Mouth,k:number):Mouth=>a.map((v,i)=>v+((b[i]??v)-v)*k) as unknown as Mouth
const smooth=(t:number)=>{const a=clamp(t);return a*a*(3-2*a)}
const asViseme=(n: number | undefined): VisemeId => typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=7?n as VisemeId:0;
export type SpeechPose={mouth:Mouth;pose:VisemeId;aligned:boolean;voice:boolean}
export function visemeAt(score:readonly number[], time:number):{id:VisemeId;mouth:Mouth}{
 const t=time*100
 let l=0,r=(score.length-1)>>1
 while(l<r){const i=(l+r)>>1;if((score[1+i*2]??Infinity)<=t)l=i+1;else r=i}
 const ix=l-1
 const curr=asViseme(ix<0?0:score[2+ix*2])
 const next=asViseme(l*2+2<score.length?score[l*2+2]:0)
 const begin=ix<0?0:(score[1+ix*2]??0), boundary=(l*2+1<score.length?score[l*2+1]:score[0])??Infinity
 const previous=asViseme(ix<1?0:score[2+(ix-1)*2])
 const fade=(a:VisemeId,b:VisemeId)=>a===4||b===4?2.3:4.4
 const pre=fade(previous,curr)
 if(t-begin<pre&&ix>=0)return {id:curr,mouth:mix(shapes[previous],shapes[curr],.5+.5*smooth((t-begin)/pre))}
 return {id:curr,mouth:mix(shapes[curr],shapes[next],.5*smooth(1-(boundary-t)/fade(curr,next)))}
}

export class SpeechMorph{
 private sound=0
 private fallback:VisemeId=0
 private age=0
 private file=''
 private lastTime=-1
 private mouth: Mouth=shapes[0]
 reset(){this.sound=0;this.fallback=0;this.age=0;this.file='';this.lastTime=-1;this.mouth=shapes[0]}
 update(m:NativePortraitMotion|null|undefined, delta:number,bank:VisemeScore):SpeechPose{
  const dt=clamp(delta,0,.095), incoming=m?.level??0
  if(m&&(m.file!==this.file||m.position+0.07<this.lastTime)){
   this.reset();this.file=m.file
  }
  if(m)this.lastTime=m.position
  this.sound+=(incoming-this.sound)*(1-Math.exp(-dt/(incoming>this.sound?.029:.055)))
  let requested:VisemeId=0, target:Mouth=shapes[0], aligned=false
  const score=m&&bank[m.file]
  if(m&&score&&(!m.duration||Math.abs(m.duration-(score[0]??Infinity)/100)<Math.max(.24,m.duration*.045))){
   const frame=visemeAt(score,m.position)
   target=frame.mouth;requested=frame.id;aligned=true
  }else if(m){
   this.age+=dt
   const proposed:VisemeId=this.sound<(this.fallback===0?.080:.043)?0:m.round>(this.fallback===2?.61:.75)&&this.sound<.71?2:this.sound>(this.fallback===1?.49:.64)?1:this.sound<.31?3:6
   if(proposed!==this.fallback&&(this.age>.058||proposed===0)){this.fallback=proposed;this.age=0}
   requested=this.fallback;target=shapes[requested]
  }
  // Soften the approximate transcription, but do not override the lip seal.
  const gate=requested===4?1:clamp((this.sound-.030)*4.7)
  const damp=requested===4?.76:1
  const [open,width,round,smile,teeth,pressure]=target
  target=[open*gate*damp,width,round*gate,smile*gate,teeth*gate,pressure]
  this.mouth=mix(this.mouth,target,1-Math.exp(-dt/(requested===4?.021:incoming>this.sound?.027:.048)))
  return {mouth:this.mouth,pose:requested,aligned,voice:!!m&&this.sound>.044}
 }
}
