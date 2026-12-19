import type {ResidentId} from '../winter-master/map-residents/catalog'

/** CSS screen fractions, origin = actual Canvas top left; wall or prop boxes are never included. */
export type Zone=readonly [left:number,top:number,right:number,bottom:number]
export type ResidentProjectedBounds={head:Zone|null;torso:Zone|null;legs:Zone|null;torsoAnchor:readonly [number,number]}
export type ResidentHitboxSource=Partial<Record<ResidentId,ResidentProjectedBounds|null>>
export type BodyPart='head'|'torso'|'legs'
export type Fragment={part:BodyPart;box:Zone}
const order:readonly BodyPart[]=['head','torso','legs']
const overlap=(a:Zone,b:Zone):Zone|null=>{
 const l=Math.max(a[0],b[0]),t=Math.max(a[1],b[1]),r=Math.min(a[2],b[2]),d=Math.min(a[3],b[3])
 return r-l>.02&&d-t>.02?[l,t,r,d]:null
}
/** Rectangular dissection: trim overlaps without ever making another entity unclickable. */
export function subtractHitRect(a:Zone,b:Zone):Zone[]{
 const o=overlap(a,b);if(!o)return [a]
 const out:Zone[]=[]
 const add=(l:number,t:number,r:number,d:number)=>{if(r-l>.35&&d-t>.35)out.push([l,t,r,d])}
 add(a[0],a[1],a[2],o[1]);add(a[0],o[3],a[2],a[3])
 add(a[0],o[1],o[0],o[3]);add(o[2],o[1],a[2],o[3])
 return out
}
export function normalizedToCss(rect:Zone,viewport:Zone):Zone{
 const [l,t,r,b]=viewport,w=r-l,h=b-t
 return [l+rect[0]*w,t+rect[1]*h,l+rect[2]*w,t+rect[3]*h]
}
export function fromBody(bounds:ResidentProjectedBounds,canvas:Zone,clip:Zone,blocked:readonly Zone[],touch:boolean):Fragment[]{
 const out:Fragment[]=[]
 for(const part of order){
  const base=bounds[part];if(!base||!base.every(Number.isFinite)||base[0]>=base[2]||base[1]>=base[3])continue
  const screen=normalizedToCss(base,canvas)
  // Modest edge forgiveness. Only torso gets a larger near-miss target; the outline
  // never fills the empty space around bent limbs or extends to detached props.
  const pad=touch?2.8:1.55
  const width=screen[2]-screen[0],height=screen[3]-screen[1]
  const [aimX,aimY]=bounds.torsoAnchor
  const ax=canvas[0]+aimX*(canvas[2]-canvas[0]),ay=canvas[1]+aimY*(canvas[3]-canvas[1])
  const w=Math.min(touch?34:24,Math.max(touch?26:18,width,height*1.35+6))
  const h=Math.min(touch?30:22,Math.max(touch?26:18,height,width*1.42+4))
  const focus=part==='torso'&&Number.isFinite(ax)&&Number.isFinite(ay)
  const expanded:Zone=[
   Math.min(screen[0]-pad,focus?ax-w*.5:Infinity),
   Math.min(screen[1]-pad,focus?ay-h*.5:Infinity),
   Math.max(screen[2]+pad,focus?ax+w*.5:-Infinity),
   Math.max(screen[3]+pad,focus?ay+h*.5:-Infinity),
  ]
  const visible=overlap(expanded,clip);if(!visible)continue
  let boxes=[visible]
  for(const blocker of blocked){
   if(!overlap(visible,blocker))continue
   boxes=boxes.flatMap(a=>subtractHitRect(a,blocker))
   if(!boxes.length)break
  }
  for(const box of boxes)out.push({part,box})
 }
 return out
}
export function fromFragments(parts:readonly Fragment[]):Zone|null{
 if(!parts.length)return null
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
 for(const {box:p} of parts){l=Math.min(p[0],l);t=Math.min(p[1],t);r=Math.max(p[2],r);b=Math.max(p[3],b)}
 return r-l>.5&&b-t>.5?[l,t,r,b]:null
}
const round=(x:number)=>Math.round(x*8)/8
export function toPath(parts:readonly Fragment[],left=0,top=0,part?:BodyPart):string{
 return parts.filter(f=>!part||f.part===part).map(({box:[l,t,r,b]})=>{
  const x=round(l-left),y=round(t-top),right=round(r-left),down=round(b-top)
  return `M${x},${y}H${right}V${down}H${x}Z`
 }).join('')
}
export function dragSlop(pointerType:string):number{return pointerType==='touch'?7:5}
