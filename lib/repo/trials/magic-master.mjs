// Winter Capital Master eight-trials/2.2.0, games/magic.js SHA-256: 89e9b550f0fe306448ff589d3ae7cb215aa14315020c37c6e72f6111932ef070
// The authoritative generator and state machine are kept server-side.
const RUNES=[
 {name:'Иней',ink:'#a7efff',slug:'frost'},
 {name:'Комета',ink:'#ffdd97',slug:'comet'},
 {name:'Грань',ink:'#bcb4ff',slug:'prism'},
 {name:'Прилив',ink:'#83f8e3',slug:'tide'},
 {name:'Месяц',ink:'#ece6ff',slug:'moon'},
 {name:'Жар',ink:'#ffb097',slug:'ember'},
]
export const MAGIC_LENGTHS=[4,6,8]
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
const tune=(val,fallback,lo,hi)=>typeof val==='number'&&Number.isFinite(val)?clamp(val,lo,hi):fallback
const scale=cfg=>tune(cfg?.time,1,.5,2)
const finish=(s,won,reason,at)=>{
 s.phase='done';s.deadline=null
 s.result={won,reason,score:`${s.completed} из 3 колец · ${s.hits} из 18 рун`,at}
}
function start(rng=Math.random,cfg={}){
 const q=scale(cfg)
 const glyph=Math.round(tune(cfg.visible,1200,700,4000)*q)
 const gap=Math.round(tune(cfg.gap,300,150,1800)*q)
 const prepare=Math.max(2000,Math.round(tune(cfg.prepare,2000,2000,6000)*q))
 const answerBase=tune(cfg.answerBase,5000,1000,9000),perSymbol=tune(cfg.answerPerSymbol,3000,650,4500)
 const rings=MAGIC_LENGTHS.map(length=>{
  const seq=[]
  for(let i=0;i<length;i++){
   const prev=seq.at(-1),slots=prev==null?6:5
   let value=clamp(Math.floor(rng()*slots),0,slots-1)
   if(prev!=null&&value>=prev)value++
   seq.push(value)
  }
  return seq
 })
 // Ambient game state only. The timer never depends on display frames or tab visibility.
 return {rings,round:0,shown:0,entered:0,reviewRings:[],completed:0,hits:0,time:0,durations:{glyph,gap,prepare,input:MAGIC_LENGTHS.map(n=>Math.round((answerBase+n*perSymbol)*q))},phase:'prepare',deadline:prepare,result:null}
}
function step(s,action,t){
 if(s.result)return false
 const now=Math.max(s.time,Number.isFinite(t)?Math.floor(t):s.time)
 const seq=()=>s.rings[s.round]
 let changed=false
 // Catch up at exact scheduled boundaries, including after sleep or reload.
 while(s.deadline!==null&&now>=s.deadline&&!s.result){
  const at=s.deadline
  changed=true
  s.time=at
  if(s.phase==='prepare'){s.phase='show';s.deadline=at+s.durations.glyph}
  else if(s.phase==='show'){s.phase='gap';s.deadline=at+s.durations.gap}
  else if(s.phase==='gap'){
   s.shown++
   if(s.shown<seq().length){s.phase='show';s.deadline=at+s.durations.glyph}
   else{s.phase='input';s.deadline=at+s.durations.input[s.round]}
  }else if(s.phase==='input'){finish(s,false,`Время вышло. В кольце ${s.round+1} ты успел ввести ${s.entered} из ${seq().length} знаков.`,at)}
  else break
 }
 if(s.result||s.phase!=='input'||action?.type!=='rune'||!Number.isInteger(action.index)||action.index<0||action.index>=RUNES.length)return changed
 s.time=now
 const history=s.reviewRings??(s.reviewRings=[])
 const ring=history[s.round]??(history[s.round]={shown:[],answers:[],input:false})
 ring.answers[s.entered]=action.index
 if(action.index!==seq()[s.entered]){
  finish(s,false,`В кольце ${s.round+1} не совпал знак №${s.entered+1}.`,now)
  return true
 }
 s.entered++;s.hits++
 if(s.entered===seq().length){
  s.completed++
  if(s.completed===s.rings.length)finish(s,true,'Все три кольца отозвались. Сердце города снова бьётся.',now)
  else{s.round++;s.entered=0;s.shown=0;s.phase='prepare';s.deadline=now+s.durations.prepare}
 }
 return true
}

export { RUNES, start, step };
