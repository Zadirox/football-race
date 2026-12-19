export const CHRISTMAS_THIEF_TIMES={symbols:[.90,1.52,2.14,2.76,3.38,4,4.62,5.24],gather:5.85,gift:6.05,seam:9.40,crack:10.25,crown:10.45,aura:12.35,title:13.95,final:17.60} as const
export const THIEF_SIGILS=[['♛','Украденное Рождество'],['✳','Снежная перестрелка'],['◇','Ебучий автомат'],['⬡','Футбольный гений'],['⇥','Санта устроился на Wildberries'],['✦','Сердце города'],['♟','Спасательная операция'],['⛨','Подземный ультрас']] as const
export type ThiefPhase='sigils'|'gift'|'release'|'final'
export type ThiefQuality='low'|'medium'|'high'|'ultra'
export type ChristmasThiefSession={
 startAt:number;lastFrame:number;skipped:boolean;orbit:number;pitch:number;scale:number;
 start:(now?:number)=>void;skip:()=>void;read:(now?:number)=>number;
 followScore:(reader:(()=>number|null)|null)=>void;resetCamera:()=>void;camera:(x:number,y:number,dolly?:number)=>void;
}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
export function createChristmasThiefSession():ChristmasThiefSession{
 let visible=0,score:(()=>number|null)|null=null,lastSample=-1,sampledAt=-1
 const s:ChristmasThiefSession={startAt:-1,lastFrame:-1,skipped:false,orbit:0,pitch:0,scale:1,
  start(now=performance.now()){
   if(s.startAt<0)s.startAt=now
   const gap=s.lastFrame<0?0:Math.max(0,now-s.lastFrame)
   s.lastFrame=now
   if(s.skipped||visible>=CHRISTMAS_THIEF_TIMES.final)return
   const sample=score?.()??null
   if(sample!==null){
    if(sample!==lastSample||sampledAt<0){lastSample=sample;sampledAt=now}
    if(now-sampledAt>3800)score=null
    else {
     // Native audio leads. Permit at most one seal boundary per painted frame
     // after missed frames, then converge on the score before the release.
     const limit=visible<5.24?.54:visible<CHRISTMAS_THIEF_TIMES.crack?.64:.86
     visible=Math.max(visible,Math.min(CHRISTMAS_THIEF_TIMES.final,sample,visible+limit))
     return
    }
   } else if(score){
    if(sampledAt<0)sampledAt=now
    if(now-sampledAt<=3800){visible=Math.max(visible,Math.min(.72,visible+Math.min(gap,105)/1000));return}
    score=null
   }
   visible=Math.min(CHRISTMAS_THIEF_TIMES.final,visible+(gap>255?105:gap)/1000)
  },
  followScore(reader){score=reader;lastSample=-1;sampledAt=-1},
  skip(){s.skipped=true;score=null},
  read(){return s.skipped?CHRISTMAS_THIEF_TIMES.final:visible},
  resetCamera(){s.orbit=s.pitch=0;s.scale=1},
  camera(x,y,dolly=0){s.orbit+=clamp(x,-.2,.2);s.pitch=clamp(s.pitch+y,-.45,.62);s.scale=clamp(s.scale+dolly,.72,1.36)},
 }
 return s
}
export function reverseThiefPhase(t:number):ThiefPhase{
 return t>=CHRISTMAS_THIEF_TIMES.title?'final':t>=CHRISTMAS_THIEF_TIMES.crack?'release':t>=CHRISTMAS_THIEF_TIMES.gift?'gift':'sigils'
}
