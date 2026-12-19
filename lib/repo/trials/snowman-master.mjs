// Master source: source/public/trials/games/snowman.js; source SHA-256: 7221b07730fab473b335b7b0c1ece5ab28483a4e35c428b827939553bfc5e50c
const DURATION=35000, REQUIRED=24, MAX_STRIKES=3, COOLDOWN=155
const rule=(value,lo,hi,fallback)=>Number.isInteger(value)&&value>=lo&&value<=hi?value:fallback
const pick=(rng,lo,hi)=>lo+Math.floor(Math.max(0,Math.min(.999999,rng()))*(hi-lo+1))
const FLIGHT=225
export function start(rng,cfg){
 const duration=rule(cfg?.round,10000,60000,DURATION)
 const required=rule(cfg?.hits,1,36,REQUIRED),maxStrikes=rule(cfg?.strikes,1,6,MAX_STRIKES)
 const scale=duration/DURATION,stretch=n=>Math.round(n*scale),targets=[]
 // Four disjoint columns guarantee pointer reachability; secondary phases and lifetime are seeded.
 for(let wave=0;wave<9;wave++){
  for(let col=0;col<4;col++){
   const begins=stretch(160+wave*3780+pick(rng,0,460))
   targets.push({id:wave*4+col,key:col+1,begins,ends:Math.min(duration,begins+stretch(pick(rng,2920,3250)-(cfg?.precision ? Math.max(0,wave-2)*95 : 0))),x:16+col*22.65,y:51+pick(rng,-13,13),rx:pick(rng,31,55)/10,ry:pick(rng,24,55)/10,phase:pick(rng,0,628)/100,speed:pick(rng,17,25)/10000,tone:pick(rng,0,3),motion:pick(rng,0,3)})
  }
 }
 const attacks=[]
 let warn=Math.max(2000,stretch(pick(rng,3130,3570)))
 while(warn+1460<duration){
  const at=warn+pick(rng,1150,1440)-(cfg?.precision && warn>duration*.55 ? 140 : 0)
  attacks.push({warn,at,source:pick(rng,17,82)})
  warn=at+pick(rng,1930,2420)
 }
 return {phase:'arena',duration,required,maxStrikes,deadline:duration,targets,attacks,hits:0,hitIds:[],strikes:0,lane:1,attackIndex:0,warning:null,readyAt:0,shots:[],throwCount:0,missCount:0,impact:null,flash:null,lastTime:0,result:null}
}
const targetAt=(z,t,reduced=false)=>{
 if(reduced)return [z.x,z.y]
 const p=t*z.speed+z.phase
 const x=Math.sin(p)
 // Bounded first harmonics keep all four profiles inside their own shooting columns.
 const [xMove,yMove]=z.motion===1?[x*.88,Math.sin(p*.95+1.75)]:
  z.motion===2?[x*.64+Math.sin(p*1.52+.45)*.26,Math.sin(p*.53-.6)*.82]:
  z.motion===3?[x*.79,Math.sin(p*.48+1.45)*.61+Math.sin(p*.98)*.31]:
  [x,Math.sin(p*.69+1.5)]
 return [z.x+z.rx*xMove,z.y+z.ry*yMove]
}
const visible=(s,z,t)=>z.begins<=t&&(t<z.ends||s.shots?.some(q=>!q.done&&q.id===z.id))&&!s.hitIds.includes(z.id)
const score=s=>`${s.hits} / ${s.required} целей · ${s.strikes} / ${s.maxStrikes} попаданий по тебе`
function end(s,at,trigger){
 const won=trigger==='time'&&s.hits>=s.required
 const reason=won?'Снеговики отбиты. Ты продержался до конца.':trigger==='strikes'?`Ты пропустил слишком много снежков. Уходи с подсвеченной полосы до удара.`:`Время вышло. Нужно попасть ${s.required} раз.`
 s.result={won,reason,score:score(s),at};s.finishTrigger=trigger
 s.phase='done'
 s.deadline=null
 s.warning=null
}
export function step(s,a,time){
 if(s.result)return false
 const t=Math.max(s.lastTime,Math.min(s.duration,Math.floor(time)))
 let changed=false
 // Process original boundaries, including shots in flight after tab hide or reload.
 const shots=s.shots??(s.shots=[])
 while(true){
  const threat=s.attacks[s.attackIndex]
  const next=threat?(s.warning?threat.at:threat.warn):Infinity
  const flight=shots.find(q=>!q.done&&q.arrival<=t)
  if(flight&&flight.arrival<next){
   flight.done=true
   if(flight.id>=0){s.hits++;s.hitIds.push(flight.id);s.impact={...flight,at:flight.arrival}}
   else if(Number.isInteger(s.missCount))s.missCount++
   changed=true;continue
  }
  if(next>t)break
  if(!s.warning){s.warning={...threat,target:s.lane};changed=true;continue}
  const struck=s.warning.target===s.lane
  if(struck)s.strikes++
  s.flash={kind:struck?'strike':'evaded',at:threat.at,target:s.warning.target}
  s.attackIndex++;s.warning=null;changed=true
  if(s.strikes>=s.maxStrikes){end(s,threat.at,'strikes');return true}
 }
 if(t>=s.duration){end(s,s.duration,'time');return true}
 // Appearance is driven by animate; a boundary tick also gives tab-return and
 // reduced-motion views a fast state snapshot without rebuilding DOM per frame.
 if(s.targets.some(z=>(z.begins>s.lastTime&&z.begins<=t)||(z.ends>s.lastTime&&z.ends<=t)))changed=true
 if(a?.type==='move'){
  const lane=Number.isInteger(a.lane)?a.lane:Math.max(0,Math.min(2,s.lane+Math.sign(a.delta||0)))
  if(lane>=0&&lane<3&&lane!==s.lane){s.lane=lane;changed=true}
 }
 if(a?.type==='throw'&&t>=s.readyAt){
  const z=s.targets.find(x=>x.id===a.id&&t<x.ends&&visible(s,x,t)&&!shots.some(q=>!q.done&&q.id===x.id))
  // Opening a shot owns that target until the snowball actually reaches it.
  if(z||a.id==null){
   s.readyAt=t+COOLDOWN
   if(Number.isInteger(s.throwCount))s.throwCount++
   const aim=z?targetAt(z,t+FLIGHT,Boolean(a.reduced)):[50,41]
   s.shots=shots.filter(q=>!q.done).concat({at:t,arrival:t+FLIGHT,x:aim[0],y:aim[1],lane:s.lane,id:z?.id??-1,done:false})
   changed=true
  }
 }
 if(changed)s.lastTime=t
 return changed
}

function review(s,context){
 if(!s||(!s.result&&!['win','loss','timeout'].includes(context?.status)))return null
 const known=Number.isInteger(s.throwCount)&&Number.isInteger(s.missCount)
 const pending=(s.shots??[]).filter(q=>!q.done).length
 const landed=s.hits+(known?s.missCount:0)
 const goal=s.hits>=s.required, survived=s.strikes<s.maxStrikes&&s.finishTrigger!=='strikes'
 const stats=[
  {label:'Броски',value:known?s.throwCount:'Нет записи'},
  {label:'Попадания',value:s.hits},{label:'Промахи',value:known?s.missCount:'Нет записи'},
  {label:'Точность',value:known?(landed?Math.round(s.hits/landed*100)+'%':'—'):'Нет записи'},
  {label:'Полученный урон',value:s.strikes+' / '+s.maxStrikes},
 ]
 if(known&&pending)stats.push({label:'Не долетели до конца',value:pending})
 const rows=[
  {title:'Попадания: '+s.hits+' из '+s.required,status:goal?'ok':'wrong',
   explanation:goal?'Условие выполнено.':'Нужно попасть не менее чем в '+s.required+' целей.'},
  {title:'Продержаться до конца',status:survived&&s.finishTrigger==='time'?'ok':'wrong',
   explanation:survived&&s.finishTrigger==='time'?'Ты продержался до конца.':
    (s.finishTrigger==='strikes'?'Снеговики попали в тебя слишком много раз. ':'Раунд не завершён. ')+'При предупреждении нужно уйти с подсвеченной полосы до удара.'}
 ]
 return {version:1,game:'snowman',kind:'snowman',summary:s.result?.reason??'Раунд завершён по общему времени испытания.',stats,rows}
}

export { review };
