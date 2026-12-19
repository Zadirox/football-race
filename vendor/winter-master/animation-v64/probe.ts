import {ACTING, sampleActing,newActingPose,type ActingId} from '../anime-v63/acting'
import type {ActorCue} from '../anime-v63/Director'
export type ProbeDirection=-1|1
export type AnimationFrame64={actor:ActingId;clip:string|null;cue:ActorCue|null;phase:number;direction:ProbeDirection;serial:number}
let active:AnimationFrame64|null=null, serial=0
const ids=new Set(['malder','klyk','fazzy','proxy','serge'])
const environmentAllows=false // Workbench-only animation probes are not shipped on the live map.
const table=new Map(ACTING.map(x=>[x.id,x]))
export const animationCatalog64=()=>ACTING.map(({id,resident,label,duration,tier})=>({id,resident,label,duration,tier}))
export function animationFrame64(actor:ActingId,clip:string|null,value:number,direction:ProbeDirection){
 if(!environmentAllows||!ids.has(actor)||!Number.isFinite(value)||![1,-1].includes(direction))return false
 const source=clip===null?null:table.get(clip)
 if(clip!==null&&(!source||source.resident!==actor))return false
 const phase=Math.min(1,Math.max(0,value))
 const cue=source?{clip:source,phase,envelope:sampleActing(source,phase,newActingPose())}:null
 active={actor,clip,cue,phase,direction,serial:++serial}
 return true
}
export function animationClear64(){active=null;serial++}
export function animationProbe64(actor:ActingId){return environmentAllows&&active?.actor===actor?active:null}
export const animationSnapshot64=()=>{
 const x=active
 return x?{actor:x.actor,resident:x.actor,clip:x.clip,phase:x.phase,direction:x.direction,serial:x.serial}:null
}
