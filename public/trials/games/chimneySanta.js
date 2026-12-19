import {markPresented} from './present-trial.js';
const WIDTH=6
const GOAL_COL=2
const img=name=>new URL('../assets/game/puzzles-'+name+'.webp',import.meta.url).href
const SPRITE={santa:'santa',stone:'stone',crate:'crate',gift:'parcel',pine:'pine',iron:'iron'}
const assets=Object.values(SPRITE).map(img)
// Hand-filtered authored bank. Each layout is solved independently by BFS in QA.
const LAYOUT=[
 [["V",2,2,"santa",4],["H",1,2,"gift",1],["V",0,3,"crate",0],["V",3,2,"iron",1],["H",0,2,"gift",2],["V",5,2,"gift",2],["V",4,2,"crate",2],["H",2,2,"stone",1],["H",5,2,"stone",0],["H",1,2,"iron",4]],
 [["V",2,2,"santa",3],["H",1,3,"iron",0],["V",0,2,"iron",4],["H",5,2,"gift",2],["V",5,2,"iron",4],["H",3,2,"pine",4],["H",0,2,"gift",2],["V",4,2,"crate",1],["H",2,2,"pine",2]],
 [["V",2,2,"santa",3],["H",1,2,"iron",1],["V",0,3,"pine",3],["H",0,3,"crate",0],["V",5,3,"crate",0],["H",3,2,"crate",4],["H",4,2,"gift",4],["V",4,3,"gift",0],["V",1,2,"gift",3]],
 [["V",2,2,"santa",3],["V",3,2,"crate",1],["H",0,2,"gift",0],["H",1,3,"stone",0],["V",4,2,"crate",3],["V",1,2,"gift",3],["V",4,2,"iron",0],["H",5,2,"crate",3],["V",5,3,"pine",0],["H",0,2,"pine",2]],
 [["V",2,2,"santa",4],["H",3,2,"pine",0],["H",3,3,"pine",3],["H",1,3,"crate",0],["V",0,2,"pine",4],["H",0,3,"gift",3],["V",5,2,"pine",1],["H",2,3,"iron",1],["H",4,2,"iron",3],["H",5,2,"iron",4]],
 [["V",2,2,"santa",3],["H",2,3,"iron",1],["V",0,2,"pine",3],["H",0,2,"crate",4],["H",5,3,"crate",3],["V",1,2,"gift",0],["V",4,3,"pine",2],["V",1,2,"iron",4],["H",0,2,"pine",2],["H",1,2,"iron",2]],
 [["V",2,2,"santa",4],["H",1,3,"iron",2],["H",5,2,"crate",3],["H",2,3,"gift",3],["H",3,2,"iron",1],["H",3,2,"gift",4],["H",1,2,"pine",0],["V",0,2,"gift",4],["V",5,2,"pine",0]],
 [["V",2,2,"santa",4],["V",0,3,"crate",1],["H",4,2,"stone",3],["H",2,2,"iron",2],["H",1,2,"stone",3],["V",4,2,"crate",2],["V",1,2,"iron",1],["H",0,2,"gift",4],["H",0,2,"iron",1],["V",5,2,"stone",4],["H",3,3,"iron",1]],
 [["V",2,2,"santa",4],["H",1,3,"gift",1],["H",0,2,"crate",1],["H",0,2,"crate",4],["V",4,2,"gift",1],["H",3,3,"iron",3],["V",0,2,"gift",0],["V",0,2,"stone",2],["V",5,2,"iron",1]],
 [["V",2,2,"santa",4],["H",0,3,"crate",2],["H",4,2,"iron",4],["H",3,2,"stone",2],["V",0,2,"stone",4],["H",1,3,"pine",1],["V",1,2,"crate",2],["V",5,3,"gift",1],["V",3,2,"crate",4],["H",2,2,"pine",3]],
 [["V",2,2,"santa",4],["H",1,2,"gift",1],["H",3,2,"gift",0],["H",0,2,"crate",3],["V",0,2,"stone",1],["V",1,2,"stone",4],["H",3,2,"gift",2],["V",5,3,"crate",0],["V",4,2,"stone",1],["H",2,2,"pine",2],["H",5,3,"pine",3]],
 [["V",2,2,"santa",3],["H",0,3,"crate",0],["H",1,3,"gift",0],["V",1,2,"iron",4],["H",2,2,"gift",4],["H",5,2,"pine",2],["V",3,2,"iron",3],["H",4,2,"crate",4],["V",3,2,"iron",0],["V",0,2,"pine",3],["V",4,2,"crate",0]],
 [["V",2,2,"santa",4],["H",3,2,"iron",1],["H",5,2,"crate",4],["H",5,2,"crate",0],["V",4,3,"stone",2],["H",0,2,"pine",0],["V",0,3,"iron",1],["H",2,3,"stone",1],["H",0,2,"iron",4],["H",1,2,"crate",4]],
 [["V",2,2,"santa",3],["V",3,2,"crate",1],["H",0,3,"gift",0],["H",5,2,"iron",2],["H",1,3,"crate",0],["V",5,3,"gift",0],["V",0,2,"pine",4],["H",3,2,"iron",4],["V",0,2,"iron",2]],
]
// Additive 10–13-slide seeds. Structural collision and exact BFS are checked in QA.
const ADVANCED=[
 [["V",2,2,"santa",4],["H",1,2,"iron",1],["V",0,2,"iron",3],["V",4,2,"gift",2],["V",3,2,"pine",4],["V",1,2,"gift",4],["V",0,2,"pine",1],["V",5,2,"crate",4],["V",4,2,"iron",0],["V",5,3,"crate",1],["H",0,3,"iron",0],["H",3,3,"crate",1]],
 [["V",2,2,"santa",3],["V",5,2,"iron",0],["V",1,3,"crate",1],["H",3,2,"stone",3],["H",0,3,"iron",1],["H",2,2,"gift",4],["H",5,2,"iron",0],["V",0,3,"pine",0],["V",3,2,"pine",4],["H",1,2,"stone",2],["H",2,2,"iron",2]],
 [["V",2,2,"santa",4],["H",1,2,"gift",1],["V",5,2,"crate",3],["V",4,3,"iron",3],["V",0,2,"crate",1],["H",0,2,"crate",3],["H",0,2,"pine",0],["V",0,2,"stone",3],["V",3,2,"iron",1],["H",3,2,"pine",2],["H",5,2,"iron",0],["V",1,2,"stone",3]],
 [["V",2,2,"santa",3],["V",5,2,"stone",1],["H",5,3,"pine",2],["V",1,2,"stone",3],["H",2,2,"pine",1],["H",1,3,"pine",1],["H",0,2,"stone",3],["V",3,3,"iron",2],["V",4,2,"crate",1],["H",3,2,"crate",4]],
 [["V",2,2,"santa",4],["H",3,3,"iron",2],["V",5,2,"crate",2],["V",4,2,"crate",4],["H",0,3,"stone",0],["V",3,2,"crate",0],["V",0,2,"iron",2],["H",2,3,"iron",2],["H",1,2,"pine",1],["V",1,2,"crate",3]],
 [["V",2,2,"santa",4],["H",3,3,"iron",0],["H",0,3,"gift",1],["V",5,2,"stone",0],["V",0,2,"pine",0],["V",4,3,"gift",3],["H",1,2,"gift",1],["V",3,2,"iron",2],["H",5,2,"stone",0],["H",2,2,"pine",1],["V",5,2,"crate",4],["V",3,2,"pine",4]],
 [["V",2,2,"santa",3],["H",2,2,"pine",1],["V",4,2,"stone",3],["V",4,2,"pine",0],["V",3,2,"iron",4],["V",0,3,"iron",0],["H",3,2,"stone",0],["H",5,2,"pine",4],["H",0,2,"pine",2],["H",2,3,"gift",3]],
 [["V",2,2,"santa",4],["V",0,2,"stone",0],["H",2,2,"iron",0],["V",4,2,"crate",2],["V",5,3,"crate",0],["V",3,2,"pine",2],["H",1,2,"crate",2],["V",0,2,"crate",3],["V",4,2,"pine",4],["H",5,2,"gift",0],["V",5,3,"crate",3],["H",3,2,"crate",1]],
 [["V",2,2,"santa",4],["H",3,3,"stone",1],["V",4,2,"iron",4],["H",2,2,"iron",4],["V",1,2,"gift",4],["V",3,2,"pine",0],["H",2,2,"iron",2],["H",0,2,"pine",0],["V",0,2,"iron",2],["H",1,2,"gift",1],["V",0,2,"stone",4],["V",5,2,"iron",3]],
]
const idx=(x,y)=>x+y*WIDTH
function axisCoordinates(piece,axis){return piece.axis==='V'?[piece.fixed,axis]:[axis,piece.fixed]}
function board(parts,pos){
 const b=new Int8Array(WIDTH*WIDTH);b.fill(-1)
 for(let i=0;i<parts.length;i++){
  const p=parts[i],k=pos[i],coords=axisCoordinates(p,k)
  if(!Number.isInteger(k)||k<0||k+p.size>WIDTH||!Number.isInteger(p.fixed)||p.fixed<0||p.fixed>=WIDTH||!(p.axis==='H'||p.axis==='V')||![2,3].includes(p.size))return null
  for(let n=0;n<p.size;n++){
   const j=idx(coords[0]+(p.axis==='H'?n:0),coords[1]+(p.axis==='V'?n:0))
   if(b[j]!==-1)return null
   b[j]=i
  }
 }
 return b
}
function available(piece,at,b){
 const moves=[]
 const [x,y]=axisCoordinates(piece,at),vertical=piece.axis==='V'
 for(let i=at-1;i>=0;i--){
  const cell=vertical?idx(x,i):idx(i,y)
  if(b[cell]!==-1)break
  moves.push(i-at)
 }
 for(let i=at+piece.size;i<WIDTH;i++){
  const cell=vertical?idx(x,i):idx(i,y)
  if(b[cell]!==-1)break
  moves.push(i-piece.size+1-at)
 }
 return moves
}
const decode=rows=>({parts:rows.map(([axis,fixed,size,type])=>({axis,fixed,size,type})),pos:rows.map(r=>r[4])})
export const santaLayouts=({advanced}={})=>(advanced===undefined?[...LAYOUT,...ADVANCED]:advanced?ADVANCED:LAYOUT).map(decode)
export function solveSanta(parts,pos,limit=120000){
 if(!Array.isArray(parts)||!Array.isArray(pos)||parts.length!==pos.length||parts.length>14||parts[0]?.axis!=='V'||parts[0]?.fixed!==GOAL_COL||!board(parts,pos))return null
 const base=Array.from({length:parts.length},(_,i)=>WIDTH**i)
 const hash=state=>state.reduce((v,p,i)=>v+p*base[i],0)
 const key=hash(pos),prev=new Map([[key,null]]),queued=[pos.slice()]
 for(let cursor=0;cursor<queued.length&&cursor<limit;cursor++){
  const current=queued[cursor],ch=hash(current)
  if(current[0]===0){
   const moves=[];let reverse=ch;let q
   while((q=prev.get(reverse))){moves.push({piece:q[1],delta:q[2]});reverse=q[0]}
   return {distance:moves.length,moves:moves.reverse(),explored:cursor+1}
  }
  const b=board(parts,current)
  for(let i=0;i<parts.length;i++)for(const d of available(parts[i],current[i],b)){
   const h=ch+d*base[i]
   if(prev.has(h))continue
   const c=current.slice();c[i]+=d;queued.push(c);prev.set(h,[ch,i,d])
  }
 }
 return null
}
function time(cfg){return Math.max(1,Math.round((cfg?.round??120000)*(cfg?.time??1)))}
function start(rng,cfg){
 const rate=Math.max(0,Math.min(1,cfg?.advancedRate??.45))
 const roll=Math.max(0,Math.min(1-Number.EPSILON,rng()))
 const advanced=roll<rate
 const bank=advanced?ADVANCED:LAYOUT
 const position=advanced?roll/rate:(roll-rate)/(1-rate)
 const i=Math.max(0,Math.min(bank.length-1,Math.floor(position*bank.length)))
 const build=decode(bank[i])
 return {...build,initialPos:[...build.pos],moveLog:[],layout:advanced?LAYOUT.length+i:i,profile:advanced?'deduction':'classic',selected:0,history:[],moves:0,undos:0,slide:null,deadline:time(cfg),result:null}
}
function move(s,piece,delta){
 if(!Number.isInteger(piece)||!Number.isInteger(delta)||!s.parts[piece])return false
 const b=board(s.parts,s.pos)
 if(!available(s.parts[piece],s.pos[piece],b).includes(delta))return false
 s.history.push({piece,delta})
 if(s.moveLog&&s.moveLog.length<240)s.moveLog.push({type:'move',piece,delta})
 s.pos[piece]+=delta;s.selected=piece;s.moves++;s.slide={piece,delta}
 return true
}
function step(s,a,t){
 if(s.result)return false
 if(t>=s.deadline){s.result={won:false,reason:'Время вышло. Санта всё ещё в дымоходе.',score:`${s.moves} ходов`,at:s.deadline};return true}
 const type=a?.type
 if(type==='select'){
  if(!Number.isInteger(a.piece)||!s.parts[a.piece]||s.selected===a.piece)return false
  s.selected=a.piece;s.slide=null;return true
 }
 if(type==='undo'){
  if(!s.history.length)return false
  const p=s.history.pop();if(s.moveLog&&s.moveLog.length<240)s.moveLog.push({type:'undo',piece:p.piece,delta:-p.delta});s.pos[p.piece]-=p.delta;s.selected=p.piece;s.undos++;s.slide={piece:p.piece,delta:-p.delta}
  return true
 }
 if(type!=='move'||!move(s,a.piece??s.selected,a.delta))return false
 if(s.pos[0]===0)s.result={won:true,reason:'Санта свободен!',score:`${s.moves} ходов · отмен: ${s.undos}`,at:t}
 return true
}
const LABEL={santa:'Санта',stone:'Кирпич',crate:'Деревянный ящик',gift:'Подарок',pine:'Ёлка',iron:'Стальная балка'}

const roof='<svg class="fr66-roof" viewBox="0 0 760 510" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="fr66-hours" x2="0" y2="1"><stop stop-color="#05142e"/><stop offset="1" stop-color="#537b9e"/></linearGradient><radialGradient id="fr66-moon"><stop stop-color="#c5e1fc" stop-opacity=".85"/><stop offset="1" stop-color="#a1cfff" stop-opacity="0"/></radialGradient><pattern id="fr66-timber" width="72" height="47" patternUnits="userSpaceOnUse"><path d="M0 0h72v47H0z" fill="#1e222b"/><path d="M0 12h72M0 32h72M21 0v12m33 0v20M12 32v15" fill="none" stroke="#938894" stroke-opacity=".18"/></pattern></defs><rect width="760" height="510" fill="url(#fr66-hours)"/><circle cx="602" cy="106" r="115" fill="url(#fr66-moon)"/><circle cx="602" cy="106" r="36" fill="#e1effc"/><path fill="#102037" d="M0 260l63-89 109 94 96-114 66 44 117-43 54 75 78-14 41 85 47-31 89-92v335H0z"/><path fill="#181921" d="M0 294l93-40 152-115 141 75 73 4 139 98 77-41 85-16v251H0z"/><path fill="url(#fr66-timber)" d="M0 317l89-49 155-111 121 65 93 9 140 104 82-45 80-19v239H0z"/><path stroke="#b9ddf6" stroke-width="9" stroke-linecap="round" fill="none" d="M-3 297l96-42 151-115 142 75 73 4 138 97 78-42 88-16"/><path stroke="#f9ae56" stroke-width="3" stroke-linecap="round" fill="none" d="M1 316l90-44 152-113 147 74 66 5 142 100 80-48 83-16"/><path stroke="#ffd088" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 12" fill="none" d="M1 321l90-44 152-113 147 74 66 5 142 100 80-48 83-16"/><g fill="#e4f2ff" opacity=".8"><circle cx="71" cy="72" r="2"/><circle cx="183" cy="95" r="2"/><circle cx="199" cy="21" r="1.5"/><circle cx="288" cy="71" r="1.4"/><circle cx="348" cy="28" r="1.8"/><circle cx="471" cy="81" r="2.1"/><circle cx="511" cy="44" r="1.4"/><circle cx="688" cy="85" r="2.1"/><circle cx="708" cy="137" r="1.4"/><circle cx="652" cy="31" r="1.5"/><circle cx="32" cy="134" r="1.8"/></g><path fill="#e5a56a" d="M61 375h29v39H61zm607-31h35v44h-35z" opacity=".65"/><path stroke="#362633" stroke-width="3" d="M75 375v39m-14-19h29m595-51v44m-17-23h35"/></svg>';
// DOM-only drag state; the saved game still receives one integer move on release.
const releasePose=new WeakMap()
const cancelDrag=new WeakMap()
function render(host,s,api,send,tute=false){
 const prior=host.ownerDocument.activeElement,focus=host.contains(prior)?prior?.getAttribute('data-p-focus'):null
 const b=board(s.parts,s.pos),who=s.parts[s.selected],vertical=who.axis==='V'
 const slide=available(who,s.pos[s.selected],b),arrows=vertical?['↑','↓']:['←','→']
 const pose=releasePose.get(host)
 releasePose.delete(host)
 cancelDrag.get(host)?.()
 const exit='<div class="fr-santa-exit" style="--column:'+GOAL_COL+'" aria-label="Выход сверху">↑ ВЫХОД</div>'
 const boxes=s.parts.map((piece,i)=>{
  const tutorialTarget=tute&&!s.result?.won&&(s.pos[1]>=3?i===0:i===1);
  const [x,y]=axisCoordinates(piece,s.pos[i]),v=piece.axis==='V'
  const shift=s.slide?.piece===i?s.slide.delta:0
  const settle=shift&&pose?.piece===i&&pose?.delta===shift?pose.remainder:null
  const offset=settle===null?(-100*shift/piece.size)+'%':settle+'px'
  const mobile=available(piece,s.pos[i],b).length>0
  return '<button type="button" class="fr-santa-piece t-'+piece.type+' '+(v?'v':'h')+(i===s.selected?' is-picked':'')+(tutorialTarget?' fr66-target':'')+(shift?' is-sliding':'')+'" style="--slides-x:'+(v?'0px':offset)+';--slides-y:'+(v?offset:'0px')+';grid-area:'+(y+1)+' / '+(x+1)+' / span '+(v?piece.size:1)+' / span '+(v?1:piece.size)+'" data-piece="'+i+'" data-movable="'+mobile+'" data-p-focus="p'+i+'" aria-pressed="'+(i===s.selected)+'" aria-label="'+LABEL[piece.type]+' '+(i===0?'':i+' ')+(v?'движется вертикально':'движется горизонтально')+'; строка '+(y+1)+', столбец '+(x+1)+'"><span class="fr-santa-token"><img src="'+img(SPRITE[piece.type])+'" alt="" draggable="false" decoding="async"></span><span class="fr-santa-axis" aria-hidden="true">'+(v?'↕':'↔')+'</span></button>'
 }).join('')
 const note=tute?(s.result?.won?'Отлично, проход свободен!':s.pos[1]>=3?'Перетащи Санту вверх до выхода.':'Сдвинь подарок на две клетки вправо.'):
  'Перетаскивай предметы вдоль стрелок. Освободи путь Санте.';
 const chosen=LABEL[who.type];
 const hint=slide.length?'Перетащи вдоль стрелок':'Предмет зажат';
 const undo=s.result?.won&&tute?'<button type="button" class="featured" data-do="done" data-p-focus="done">Дальше</button>':'<button type="button" class="fr-santa-undo" data-do="undo" data-p-focus="undo" '+(s.history.length?'':'disabled')+'><i aria-hidden="true">↶</i> Отменить ход</button>';
 host.innerHTML='<section class="fr-puzzle-panel fr-santa-panel fr66-chimney'+(tute?' fr-puzzle-tutorial':'')+(s.result?.won?' fr-puzzle-won':'')+'">'+roof+'<div class="fr66-chimney-caption"><span>'+(tute?'ТРЕНИРОВКА · 2 ХОДА':'КРЫША · ПУТЬ НАВЕРХ')+'</span><p aria-live="polite">'+note+'</p></div><div class="fr-santa-stage"><div class="fr-santa-gridbox"><div class="fr-santa-masonry" aria-hidden="true"></div><div class="fr-santa-smoke" aria-hidden="true"></div>'+exit+'<div class="fr-santa-grid" aria-label="Игровое поле: шесть на шесть">'+boxes+'<i class="fr-santa-drop-guide" aria-hidden="true" hidden></i></div><div class="fr-santa-hearth" aria-hidden="true"></div></div></div><div class="fr66-chimney-controls"><div class="fr66-chimney-selected"><b aria-live="polite">'+chosen+'</b><span>'+arrows.join(' ')+'</span></div><small class="fr-santa-input-hint">'+hint+' · клавиатура: стрелки</small><div class="fr-santa-footer">'+undo+'<span>Ходы: '+s.moves+'</span></div></div></section>';
 const panel=host.firstElementChild
 if(api.reduced)panel.classList.add('fr-puzzle-reduced')
 const grid=panel.querySelector('.fr-santa-grid')
 const guide=panel.querySelector('.fr-santa-drop-guide')
 let drag=null,suppressClick=null
 const go=(piece,delta)=>{
  if(s.result||!available(s.parts[piece],s.pos[piece],b).includes(delta))return
  const type=s.parts[piece].type
  api.sound(type==='santa'?'santa-slide':type==='gift'?'santa-gift':'santa-brick',Math.abs(delta))
  send({type:'move',piece,delta})
 }
 const reset=()=>{
  if(!drag)return
  const {button,pointer}=drag
  drag=null
  button.classList.remove('is-dragging')
  button.style.translate=''
  guide.hidden=true
  if(button.hasPointerCapture?.(pointer))button.releasePointerCapture(pointer)
 }
 cancelDrag.set(host,reset)
 const sample=e=>{
  const d=drag
  if(!d)return
  const dx=e.clientX-d.x,dy=e.clientY-d.y
  if(Math.max(Math.abs(dx),Math.abs(dy))>=5)d.travelled=true
  if(!d.travelled)return
  const p=d.v?dy:dx
  const clamped=Math.max(d.min*d.size,Math.min(d.max*d.size,p))
  // Crossing half a cell selects the nearest legal destination.
  const delta=Math.sign(clamped)*Math.floor(Math.abs(clamped)/d.size+.5)
  d.offset=clamped;d.delta=delta
  d.button.classList.add('is-dragging')
  d.button.style.translate=d.v?'0 '+clamped+'px':clamped+'px 0'
  guide.hidden=delta===0
  if(delta!==0){
   const part=s.parts[d.i]
   const [x,y]=axisCoordinates(part,s.pos[d.i]+delta)
   guide.style.gridArea=(y+1)+' / '+(x+1)+' / span '+(d.v?part.size:1)+' / span '+(d.v?1:part.size)
  }
 }
 for(const button of panel.querySelectorAll('button')){
  if(s.result&&button.dataset.do!=='done'){button.disabled=true;continue}
  button.addEventListener('click',e=>{
   const {piece,do:op}=button.dataset
   if(piece!==undefined){
    if(suppressClick===button&&(e.detail!==0||e.pointerType)){suppressClick=null;return}
    send({type:'select',piece:Number(piece)})
   }else send({type:op})
  })
  if(button.dataset.piece===undefined||s.result)continue
  const i=Number(button.dataset.piece),v=s.parts[i].axis==='V'
  const directions=available(s.parts[i],s.pos[i],b)
  button.addEventListener('pointerdown',e=>{
   if(e.button!==0||e.isPrimary===false||drag)return
   const size=(v?grid.clientHeight:grid.clientWidth)/WIDTH
   if(size<=0)return
   // End any previous slide animation before attaching the image to the pointer.
   button.classList.remove('is-sliding')
   suppressClick=null
   drag={button,i,v,pointer:e.pointerId,x:e.clientX,y:e.clientY,size,min:Math.min(0,...directions),max:Math.max(0,...directions),travelled:false,offset:0,delta:0}
   try{button.setPointerCapture?.(e.pointerId)}catch{}
  })
  button.addEventListener('pointermove',e=>{if(drag?.pointer===e.pointerId)sample(e)})
  const cancel=e=>{
   if(drag?.pointer!==e.pointerId)return
   if(drag.travelled)suppressClick=button
   reset()
  }
  button.addEventListener('pointercancel',cancel)
  button.addEventListener('lostpointercapture',cancel)
  button.addEventListener('pointerup',e=>{
   if(drag?.pointer!==e.pointerId)return
   sample(e)
   const {delta,offset,size,travelled}=drag
   if(travelled)suppressClick=button
   reset()
   if(!delta)return
   releasePose.set(host,{piece:i,delta,remainder:offset-delta*size})
   go(i,delta)
   // Synchronous render consumes the pose; trim stale visual state if no move was sent.
   releasePose.delete(host)
  })
 }
 panel.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||s.result)return
  if(e.key==='Escape'&&drag){e.preventDefault();e.stopPropagation();suppressClick=drag.button;reset();return}
  const p=e.target?.dataset?.piece===undefined?s.selected:Number(e.target.dataset.piece)
  const isV=s.parts[p].axis==='V'
  const d=e.key===(isV?'ArrowUp':'ArrowLeft')?-1:e.key===(isV?'ArrowDown':'ArrowRight')?1:0
  if(d){e.preventDefault();reset();go(p,d)}
 })
 if(tute&&s.result?.won){panel.querySelector('[data-do="done"]')?.focus({preventScroll:true});return}
 if(!s.result&&focus){
  const wanted=panel.querySelector('[data-p-focus="'+focus+'"]')
  const target=wanted&&!wanted.disabled?wanted:panel.querySelector('[data-p-focus="p'+s.selected+'"]')
  target?.focus({preventScroll:true})
 }
}
function view(host,s,api){render(host,s,api,api.send)}
export function startTraining(){
 // Slide gift +2 in row 1, then Santa -3. Third piece clarifies legal axes without obstruction.
 return {...decode([['V',2,2,'santa',3],['H',1,2,'gift',1],['V',0,2,'stone',0]]),selected:1,history:[],moves:0,undos:0,slide:null,deadline:Infinity,result:null}
}
function tutorial(host,api){
 const s=startTraining()
 const draw=()=>render(host,s,api,send,true)
 function send(a){
  if(a.type==='done'&&s.result?.won){api.done();return}
  if(step(s,a,0))draw()
 }
 draw()
}
function outro(host,s,api){if(s?.result?.won)view(host,s,api)}
const cells=n=>n===1?'клетку':n<5?'клетки':'клеток'
function review(s){
 if(!s?.result||(!s.presented?.includes('santa:board')&&!s.moves)||!Array.isArray(s.initialPos))return null
 const position=[...s.initialPos], found=solveSanta(s.parts,position)
 if(!found)return null
 const pieces=()=>s.parts.map((p,id)=>{
  const [x,y]=axisCoordinates(p,position[id]), vertical=p.axis==='V'
  return {id:String(id),label:LABEL[p.type],x,y,w:vertical?1:p.size,h:vertical?p.size:1,
   image:'assets/game/puzzles-'+SPRITE[p.type]+'.webp',role:id===0?'target':'block'}
 })
 const steps=[{label:'Начало. Выход сверху, в третьей колонке.',pieces:pieces()}]
 for(const {piece,delta} of found.moves){
  const p=s.parts[piece], direction=p.axis==='V'?(delta<0?'вверх':'вниз'):(delta<0?'влево':'вправо')
  const n=Math.abs(delta)
  position[piece]+=delta
  steps.push({label:LABEL[p.type]+': '+direction+' на '+n+' '+cells(n)+(piece===0&&position[piece]===0?'. Выход свободен.':'.'),pieces:pieces(),moved:String(piece)})
 }
 return {version:1,game:'chimneySanta',
  summary:'Сдвиг на любое число клеток считается одним ходом. Отмены посчитаны отдельно.',
  stats:[{label:'Ходов игрока',value:s.moves},{label:'Отмен',value:s.undos},{label:'Ходов в показанном решении',value:found.distance}],
  actions:s.moveLog??[],board:{width:WIDTH,height:WIDTH,steps}}
}
export default {start,step,view,tutorial,outro,review,suspend:host=>cancelDrag.get(host)?.(),present:s=>markPresented(s,'santa:board'),assets,css:'chimney-v66.css'}
