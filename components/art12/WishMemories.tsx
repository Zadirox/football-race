'use client';
import React,{useEffect,useRef,useState} from 'react';
import { WISH_CATEGORIES, type WishView, type WishProfile } from '../../lib/secret-wish/model';
import { postcardProjection,senderEnvelope } from './wish-memories';
import './wish-memories.css';

const ART='/art/secret-wish/';
const W=1800,H=1200;
const GOLD='#f0d7a2',INK='#f9eed1';
function localImage(src?:string):Promise<HTMLImageElement|null>{
 if(!src||! /^(\/[^/]|https?:\/\/)/i.test(src))return Promise.resolve(null);
 try{
  const path=new URL(src,window.location.href);if(path.origin!==window.location.origin)return Promise.resolve(null);
  return new Promise(resolve=>{const img=new Image();let done=false;const settle=(value:HTMLImageElement|null)=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;resolve(value)};const timer=window.setTimeout(()=>settle(null),2600);img.onload=()=>settle(img);img.onerror=()=>settle(null);img.src=path.href;});
 }catch{return Promise.resolve(null)}
}
function cover(ctx:CanvasRenderingContext2D,img:HTMLImageElement|null,x:number,y:number,w:number,h:number,fit:'cover'|'contain'='cover'){
 if(!img)return;
 const scale=(fit==='cover'?Math.max:Math.min)(w/img.width,h/img.height);
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(img,x+(w-img.width*scale)/2,y+(h-img.height*scale)/2,img.width*scale,img.height*scale);ctx.restore();
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,color=INK,font='Georgia',weight='normal',width?:number,align:CanvasTextAlign='left'){
 ctx.fillStyle=color;ctx.font=weight+' '+size+'px '+font;ctx.textAlign=align;ctx.textBaseline='alphabetic';if(width)ctx.fillText(value,x,y,width);else ctx.fillText(value,x,y);
}
function wrap(ctx:CanvasRenderingContext2D,value:string,width:number){
 const result:string[]=[];let line='';
 for(const word of value.split(/\s+/)){
  const next=line?line+' '+word:word;
  if(ctx.measureText(next).width<=width){line=next;continue;}
  if(line){result.push(line);line=''}
  for(const char of Array.from(word)){const n=line+char;if(line&&ctx.measureText(n).width>width){result.push(line);line=char}else line=n;}
 }
 if(line)result.push(line);return result.length?result:[''];
}
function line(ctx:CanvasRenderingContext2D,x:number,y:number,x2:number,y2:number,color:string,w=1){ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();}
function star(ctx:CanvasRenderingContext2D,x:number,y:number,r:number){ctx.fillStyle=GOLD;ctx.beginPath();ctx.moveTo(x,y-r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.quadraticCurveTo(x,y,x,y+r);ctx.quadraticCurveTo(x,y,x-r,y);ctx.quadraticCurveTo(x,y,x,y-r);ctx.fill();}
function fitBlock(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,width:number,desired:number,maxLines=2,color=INK,face='Georgia'){
 let font=desired,wrapped:string[]=[];for(;;){ctx.font='bold '+font+'px '+face;wrapped=wrap(ctx,value,width);if(wrapped.length<=maxLines||font<=16)break;font--;}
 const step=font*1.14;wrapped.forEach((v,i)=>text(ctx,v,x,y+i*step,font,color,face,'bold',width));return y+wrapped.length*step;
}
export async function renderWishPostcard(view:WishView,canvas=document.createElement('canvas')){
 const p=postcardProjection(view);if(!p)throw new Error('Открытка появится после подтверждённого получения подарка.');
 const hero=p.hero,athlete=hero.playerId?view.players.find(v=>v.id===hero.playerId):undefined;
 const [bg,heroImage,portrait,avatar,frame,aura,...groupArt]=await Promise.all([localImage(ART+'midnight.webp'),localImage(ART+(hero.collection?hero.collection+'-profile':hero.category+'-cinema')+'.webp'),localImage(athlete?.portrait),localImage(view.profile.avatar),localImage(view.profile.frame),localImage(view.profile.aura),...p.gifts.map(g=>localImage(ART+g.category+'.webp'))]);
 canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Создание открытки недоступно.');
 // Original event artwork, not a reconstruction; no personal message or sender identity on the shareable card.
 ctx.fillStyle='#102523';ctx.fillRect(0,0,W,H);cover(ctx,bg,0,0,W,H);
 const shade=ctx.createLinearGradient(0,0,W,H);shade.addColorStop(0,'#061b1f91');shade.addColorStop(.52,'#0b2228dc');shade.addColorStop(1,'#0b181eef');ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
 ctx.strokeStyle='#e3c587';ctx.lineWidth=3;ctx.strokeRect(36,36,W-72,H-72);ctx.strokeStyle='#e3c58755';ctx.lineWidth=1;ctx.strokeRect(49,49,W-98,H-98);
 for(const x of [70,W-70])for(const y of [70,H-70])star(ctx,x,y,15);
 text(ctx,'FOOTBALLRACE',100,114,30,GOLD,'Arial','bold');text(ctx,'НОЧЬ ЧУДЕС  /  2027',1700,114,27,GOLD,'Arial','bold',undefined,'right');
 line(ctx,100,142,1700,142,'#ecd39c77');
 text(ctx,'Моё новогоднее чудо',100,220,66,INK,'Georgia','bold');
 text(ctx,p.eventDate+' · ДАТА СОБЫТИЯ',1700,217,25,GOLD,'Arial','bold',undefined,'right');
 // Left: recipient identity and principal memory. Hero is a real earned player or approved category artwork.
 const leftX=100,leftY=268,leftW=655,leftH=777;
 cover(ctx,heroImage,leftX,leftY,leftW,leftH);
 const leftShade=ctx.createLinearGradient(0,leftY,0,leftY+leftH);leftShade.addColorStop(0,'#081f29b8');leftShade.addColorStop(.45,'#0b1c2244');leftShade.addColorStop(1,'#0a1c24fa');ctx.fillStyle=leftShade;ctx.fillRect(leftX,leftY,leftW,leftH);ctx.strokeStyle='#dfc381';ctx.strokeRect(leftX,leftY,leftW,leftH);
 if(aura)cover(ctx,aura,110,279,176,176,'contain');
 ctx.save();ctx.beginPath();ctx.arc(198,367,62,0,Math.PI*2);ctx.clip();ctx.fillStyle='#27514b';ctx.fillRect(136,305,124,124);
 if(avatar)cover(ctx,avatar,136,305,124,124);else text(ctx,p.nickname[0]?.toLocaleUpperCase('ru')||'✦',198,389,62,INK,'Georgia','bold',undefined,'center');ctx.restore();
 if(frame)cover(ctx,frame,126,295,144,144,'contain');else {ctx.strokeStyle=GOLD;ctx.lineWidth=3;ctx.beginPath();ctx.arc(198,367,64,0,Math.PI*2);ctx.stroke();}
 text(ctx,'ПАМЯТНАЯ ОТКРЫТКА ДЛЯ',290,338,22,GOLD,'Arial','bold',435);
 fitBlock(ctx,p.nickname,290,389,435,48,2);
 if(portrait){ctx.shadowColor='#efc66c99';ctx.shadowBlur=28;cover(ctx,portrait,142,445,570,410,'contain');ctx.shadowBlur=0}
 line(ctx,130,862,725,862,'#e1bd7c99');
 text(ctx,'ГЛАВНОЕ СОБЫТИЕ НОЧИ',130,903,22,GOLD,'Arial','bold');
 fitBlock(ctx,p.heroLabel,130,955,595,48,2,INK);
 // Right: each gift has its own receipt. Real quantities remain visible, including two maximum bundles.
 const rightX=785,rightW=915,top=268,areaH=777,gap=20;
 const columnW=(rightW-gap*(p.groups.length-1))/p.groups.length;
 for(let i=0;i<p.groups.length;i++){
  const group=p.groups[i]!,x=rightX+i*(columnW+gap),w=columnW;
  ctx.fillStyle='#10252be8';ctx.fillRect(x,top,w,areaH);ctx.strokeStyle='#d3b87c8d';ctx.lineWidth=1.5;ctx.strokeRect(x,top,w,areaH);
  cover(ctx,groupArt[i]??null,x,top,w,150);
  const grad=ctx.createLinearGradient(0,top,0,top+150);grad.addColorStop(0,'#091c27b0');grad.addColorStop(1,'#10252bf5');ctx.fillStyle=grad;ctx.fillRect(x,top,w,150);
  text(ctx,group.slot==='own'?'МОЁ ЖЕЛАНИЕ':'ПОДАРОК МНЕ',x+20,top+36,22,GOLD,'Arial','bold',w-40);
  fitBlock(ctx,group.title,x+20,top+91,w-40,34,2,INK);
  line(ctx,x+20,top+151,x+w-20,top+151,'#c6a86e77');
  const rows=group.rows,bodyHeight=areaH-185,rowWidth=w-40,amountW=w<500?82:125;
  let font=w<500?24:29,lines:string[][]=[],heights:number[]=[];
  for(;font>=12;font--){
   ctx.font=font+'px Arial';
   lines=rows.map(r=>wrap(ctx,r.name,rowWidth-amountW-10));
   heights=lines.map(r=>Math.max(28,r.length*(font+5)+9));
   if(heights.reduce((n,h)=>n+h,0)<=bodyHeight)break;
  }
  let y=top+168;
  const heightTotal=heights.reduce((n,h)=>n+h,0);
  const grow=rows.length?Math.min(18,Math.max(0,(bodyHeight-heightTotal)/rows.length)):0;
  rows.forEach((r,j)=>{
   const h=(heights[j]??28)+grow;
   ctx.fillStyle=j%2===0?'#d9b56c0b':'#00000012';ctx.fillRect(x+12,y,w-24,h-2);
   lines[j]?.forEach((v,k)=>text(ctx,v,x+20,y+font+4+k*(font+5),font,INK,'Arial'));
   text(ctx,'×'+r.amount.toLocaleString('ru-RU'),x+w-20,y+font+4,Math.min(font+3,28),GOLD,'Arial','bold',amountW,'right');
   y+=h;
  });
  if(!rows.length)text(ctx,'Список наград недоступен',x+20,top+210,22,GOLD,'Arial','normal',w-40);
 }
 line(ctx,100,1082,1700,1082,'#ecd39c77');
 text(ctx,'ПУСТЬ ЧУДО ОСТАНЕТСЯ С ТОБОЙ',100,1122,25,GOLD,'Arial','bold');
 text(ctx,view.demo?'ДЕМО · БЕЗ ИГРОВЫХ НАЧИСЛЕНИЙ':'С НОВЫМ 2027 ГОДОМ!',1700,1122,22,INK,'Arial','bold',undefined,'right');
 return canvas;
}
async function downloadCanvas(canvas:HTMLCanvasElement){
 const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('Не удалось создать открытку.');
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FootballRace-Новогоднее-чудо-2027.png';document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),5000);
}
export async function exportWishPostcard(view:WishView){await downloadCanvas(await renderWishPostcard(view));}

export function WishPostcard({view,busy,onSaved}:{view:WishView;busy:boolean;onSaved?:()=>void}){
 const mount=useRef<HTMLCanvasElement>(null),[status,setStatus]=useState<'rendering'|'ready'|'error'>('rendering'),[readyKey,setReadyKey]=useState(''),[saving,setSaving]=useState(false);
 const projection=postcardProjection(view);
 const heroPortrait=projection?.hero.playerId?view.players.find(p=>p.id===projection.hero.playerId)?.portrait:undefined;
 // Invalidation deliberately excludes receivedLetter and sender fields. No flicker on opening the seal.
 const key=projection?JSON.stringify([projection.groups,projection.hero.id,projection.heroLabel,heroPortrait,view.demo,view.profile.id,view.profile.nickname,view.profile.avatar,view.profile.frame,view.profile.aura]):'';
 const ready=status==='ready'&&readyKey===key;
 useEffect(()=>{if(!key)return;let disposed=false;setStatus('rendering');void renderWishPostcard(view).then(canvas=>{if(disposed||!mount.current)return;mount.current.width=W;mount.current.height=H;mount.current.getContext('2d')?.drawImage(canvas,0,0);setReadyKey(key);setStatus('ready')},()=>{if(!disposed)setStatus('error')});return()=>{disposed=true}},[key]);
 if(!projection)return null;
 async function save(){if(saving)return;setSaving(true);try{const canvas=mount.current;if(!canvas||!ready)throw new Error('Открытка ещё готовится.');await downloadCanvas(canvas);onSaved?.()}catch{setStatus('error')}finally{setSaving(false)}}
 return <section className="sw-memory-postcard" data-testid="wish-postcard" aria-label="Персональная памятная открытка">
   <div className="sw-memory-print" aria-busy={!ready&&status!=='error'}><canvas ref={mount} role="img" aria-label={`Персональная открытка: ${view.profile.nickname}, ${projection.eventDate}; ${projection.groups.map(g=>g.title+': '+g.rows.map(r=>r.name+' ×'+r.amount).join(', ')).join('; ')}`} style={{visibility:ready?'visible':'hidden'}}/><span className="sw-memory-print-status" hidden={ready}>{status!=='error'?'Создаём твою открытку…':'Не удалось создать открытку. Обнови статус почты.'}</span></div>
   <div className="sw-memory-postcard-copy"><div className="sw-eyebrow">ПАМЯТЬ О НОЧИ ЧУДЕС</div><h3>Сохрани своё чудо<span>.</span></h3><p>Твоя персональная открытка с уже полученными наградами. После второго подарка она дополнится автоматически.</p><small>1800 × 1200 px · PNG<br/>Имя отправителя и личные письма не попадут на открытку.</small><button type="button" className="sw-btn sw-btn-gold" data-testid="wish-postcard-export" onClick={()=>void save()} disabled={busy||saving||!ready}>{saving?'Сохраняем…':'Скачать открытку PNG'} <span aria-hidden>↓</span></button></div>
 </section>;
}
export function SenderEnvelope({view,busy,onReveal,archive=false,animate=false,renderProfile}:{view:WishView;busy:boolean;onReveal:()=>void;archive?:boolean;animate?:boolean;renderProfile:(p:WishProfile)=>React.ReactNode}){
 const envelope=senderEnvelope(view);if(!envelope)return null;
 const open=envelope.state==='revealed';
 return <section className={'sw-memory-envelope'+(open?' sw-memory-envelope-open':'')+(animate&&open?' sw-memory-envelope-animated':'')} data-testid="wish-sender-envelope" data-state={envelope.state} aria-label="Письмо отправителя">
  <div className="sw-memory-envelope-stage" aria-hidden="true">
   <div className="sw-memory-envelope-paper"><div className="sw-memory-envelope-stamp">01<small>JAN · 27</small></div><b>FOOTBALLRACE</b><i>Волшебная почта</i><span>✦</span></div>
   <div className="sw-memory-envelope-body"><span className="sw-memory-envelope-left"/><span className="sw-memory-envelope-right"/><span className="sw-memory-envelope-fold"/><span className="sw-memory-envelope-flap"/><span className="sw-memory-wax">✦</span></div>
  </div>
  <div className="sw-memory-envelope-copy"><div className="sw-eyebrow">ЛИЧНОЕ ПОСЛАНИЕ · 2027</div>
  {envelope.state==='sealed'?<><h3>У чуда есть имя<span>.</span></h3><p>Подарок уже твой. А имя тайного отправителя всё ещё хранит сургучная печать. Открывай, когда будешь готов.</p><button type="button" className="sw-btn sw-btn-gold" data-testid={archive?'wish-archive-sender':'wish-sender-reveal'} onClick={onReveal} disabled={busy}>{busy?'Открываем конверт…':'Сломать печать и узнать имя'} <span>✦</span></button></>:
  envelope.state==='fallback'?<><h3>От самого Деда Мороза<span>.</span></h3><p>Это резервный подарок волшебной почты. Участник не оставил подтверждённого письма; подпись и послание не придуманы.</p></>:
  <><div className="sw-memory-sender" data-testid="wish-sender">{renderProfile(envelope.sender)}<div><div className="sw-eyebrow">ТВОЙ ТАЙНЫЙ ДЕД МОРОЗ</div><h3>{envelope.sender.nickname}<span>.</span></h3><p>Вот кто загадал для тебя чудо!</p></div></div>{typeof envelope.letter==='string'&&envelope.letter.trim()?<article className="sw-memory-letter-paper" data-testid="wish-received-letter"><small>ОРИГИНАЛЬНОЕ ПОЗДРАВЛЕНИЕ</small><p>{envelope.letter}</p></article>:<p className="sw-help">Оригинальный текст поздравления недоступен.</p>}</>}
  </div>
 </section>;
}
