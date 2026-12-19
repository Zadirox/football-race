'use client';
import { useEffect, useRef, type RefObject } from 'react';
import { GIFT_TIMING } from '../winter-master/easter-eggs/gift-timing';
import type { EggActivation } from '../winter-master/easter-eggs/types';

// The accepted Master snow impact (eggs-ui.tsx). Only the host bounds are
// adapted: the frozen simulation, snow atlas and impact timestamp are intact.
const rnd=(i:number)=>{const a=Math.sin(i*12.9898+78.233)*43758.5453;return a-Math.floor(a)}
const snowImpactAt=1.02, giftBurstAt=GIFT_TIMING.burst, snowPower=.82
const particles=Array.from({length:78},(_,i)=>{
 const a=rnd(i+1)*Math.PI*2, power=.18+.82*rnd(i+81)
 return {x:Math.cos(a)*power,y:Math.sin(a)*power,spin:(rnd(i+720)-.5)*12,angle:a,
  r:.19+.81*rnd(i+40),life:.37+1.23*rnd(i+301),variant:i%6,dust:i%5===0,grav:.12+rnd(i+412)*.27}
})
const gold=['#ffd064','#f24550','#4af6cd','#95b8ff','#ffc6de']
let snowAtlas:HTMLCanvasElement|undefined
function prepareSnowAtlas(){
 if(snowAtlas)return snowAtlas
 const atlas=document.createElement('canvas');atlas.width=288;atlas.height=192
 const g=atlas.getContext('2d')
 if(!g)return
 for(let i=0;i<6;i++){
  const ox=32+i%3*64,oy=32+Math.floor(i/3)*64
  g.save();g.translate(ox,oy)
  const core=g.createRadialGradient(-4,-6,3,0,0,30)
  core.addColorStop(0,'#fff');core.addColorStop(.45,'#eefaff');core.addColorStop(.74,'#c7e4f7');core.addColorStop(1,'#85a9bc00')
  g.fillStyle=core;g.beginPath()
  for(let n=0;n<16;n++){const a=n*Math.PI/8,r=23+7*rnd(i*42+n+161);g.lineTo(Math.cos(a)*r,Math.sin(a)*r*(.5+.23*rnd(i+57)))}
  g.closePath();g.fill()
  for(let n=0;n<31;n++){
   const k=i*200+n,a=rnd(k+716)*Math.PI*2,r=25*rnd(k+116)
   g.fillStyle=n%4===0?'#99bfd480':n%3===0?'#e4f7ffb0':'#fffaf3'
   g.globalAlpha=.14+.36*rnd(k+88);g.beginPath();g.arc(Math.cos(a)*r,Math.sin(a)*r*.55,.6+2.6*rnd(k+37),0,Math.PI*2);g.fill()
  }
  g.restore()
 }
 const dust=g.createRadialGradient(240,48,3,240,48,46)
 dust.addColorStop(0,'#fff');dust.addColorStop(.16,'#edfaffed');dust.addColorStop(.47,'#d7f0ff95');dust.addColorStop(.74,'#a8c9ea29');dust.addColorStop(1,'#a8c9ea00')
 g.fillStyle=dust;g.fillRect(192,0,96,96)
 snowAtlas=atlas;return atlas
}
export function MasterSnowImpact({play,reduced,origin}:{play:EggActivation;reduced:boolean;origin:RefObject<HTMLButtonElement|null>}){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  if(!ref.current||reduced)return
  const obj=ref.current
  let g:CanvasRenderingContext2D|null=null
  const viewport=origin.current?.closest('.map-viewport')
  const projection=origin.current?.closest('.map-canvas')
  if(!viewport)return
  const snow=play.definition.animation==='snowman'
  const atlas=snow?prepareSnowAtlas():undefined
  let frame=0,width=1,height=1,dpr=1,cx=0,cy=0,dirty=false,stageSize=1,x0=0,y0=0,x1=0,y1=0
  let budget=particles.length
  const resize=()=>{
   const bounds=viewport.getBoundingClientRect();width=Math.max(1,bounds.width);height=Math.max(1,bounds.height)
   Object.assign(obj.style,{left:bounds.left+'px',top:bounds.top+'px',width:width+'px',height:height+'px'})
   dpr=Math.min(snow?1.12:1.28,devicePixelRatio,Math.sqrt((snow?510000:640000)/(width*height)))
   obj.width=Math.round(width*dpr);obj.height=Math.round(height*dpr)
   stageSize=Math.min(width,height)
   budget=snow?(stageSize<460?53:78):62
   cx=width*.5;cy=height*.5;dirty=false
   if(!snow){
    const map=projection?.getBoundingClientRect()
    if(map){
     cx=Math.max(width*.10,Math.min(width*.92,map.left-bounds.left+map.width*play.definition.u))
     cy=Math.max(height*.14,Math.min(height*.80,map.top-bounds.top+map.height*play.definition.v))
    }
   }
  }
  resize()
  const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(resize)
  observer?.observe(viewport)
  window.addEventListener('scroll',resize,{passive:true,capture:true})
  function region(x:number,y:number,r:number){
   x0=Math.min(x0,x-r);y0=Math.min(y0,y-r);x1=Math.max(x1,x+r);y1=Math.max(y1,y+r);dirty=true
  }
  function render(now:number){
   const t=now/1000-play.started-(snow?snowImpactAt:giftBurstAt)
   if(t<0){frame=requestAnimationFrame(render);return}
   if(!g)return
   if(dirty){g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(x0-3,y0-3,x1-x0+6,y1-y0+6);dirty=false}
   if(t>(snow?1.58:2.1))return
   x0=width;y0=height;x1=0;y1=0
   if(snow&&atlas&&t<.62){
    const r=stageSize*(.11+t*.40),a=Math.max(0,1-t/.62)
    g.setTransform(dpr,0,0,dpr,0,0);g.globalAlpha=a*a*snowPower
    g.drawImage(atlas,192,0,96,96,cx-r,cy-r,r*2,r*2)
    region(cx,cy,r)
   }
   const blast=1-Math.exp(-t*5.7),peel=1-Math.exp(-t*2.15)
   for(let i=0;i<budget;i++){
    const p=particles[i]!, life=snow?p.life:Math.min(2.1,p.life+.45)
    if(t>=life)continue
    const a=1-t/life,drift=snow?blast:peel
    const x=cx+p.x*drift*stageSize*(snow?.53:.40)
    const y=cy+p.y*drift*stageSize*(snow?.40:.33)+t*t*stageSize*p.grav*(snow?.87:1.2)
    const r=snow?stageSize*(p.dust?.038+p.r*.083:.009+p.r*.034)*(1+t*.23):1.8+p.r*6.8
    if(x+r<0||x-r>width||y+r<0||y-r>height)continue
    const angle=p.angle+t*p.spin, c=Math.cos(angle)*dpr, sn=Math.sin(angle)*dpr
    g.setTransform(c,sn,-sn,c,x*dpr,y*dpr)
    g.globalAlpha=snow?Math.pow(a,.76)*(p.dust?.37:.97):a*.91
    if(snow&&atlas){
     const u=p.variant%3*64,v=Math.floor(p.variant/3)*64
     if(p.dust)g.drawImage(atlas,192,0,96,96,-r,-r,r*2,r*2)
     else g.drawImage(atlas,u,v,64,64,-r,-r,r*2,r*2)
    }else if(!snow){
     g.fillStyle=gold[i%gold.length]!;g.fillRect(-r*.64,-r*.23,r*1.28,r*.46)
    }
    region(x,y,r)
   }
   g.globalAlpha=1
   frame=requestAnimationFrame(render)
  }
  const delay=Math.max(0,(play.started+(snow?snowImpactAt:giftBurstAt)-.044)*1000-performance.now())
  const timer=window.setTimeout(()=>{
   g=obj.getContext('2d',{alpha:true})
   if(g)frame=requestAnimationFrame(render)
  },delay)
  return ()=>{clearTimeout(timer);cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('scroll',resize,true)}
 },[play,reduced,origin])
 return reduced?null:<canvas style={{position:'fixed',pointerEvents:'none',zIndex:6}} aria-hidden="true" ref={ref}/>
}
