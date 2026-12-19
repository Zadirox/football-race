// Master source: source/public/trials/games/chimneySanta.js; source SHA-256: ef006f273406a3a885c58fa4a1f6ccfa1ab5bbdaa4e73ff26620d9afd2a383c6
const WIDTH=6
const GOAL_COL=2
const SPRITE={santa:'santa',stone:'stone',crate:'crate',gift:'parcel',pine:'pine',iron:'iron'}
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
export { start, step, review };
