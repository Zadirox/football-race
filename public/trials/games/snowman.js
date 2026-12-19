const DURATION=35000, REQUIRED=24, MAX_STRIKES=3, COOLDOWN=155
const rule=(value,lo,hi,fallback)=>Number.isInteger(value)&&value>=lo&&value<=hi?value:fallback
const pick=(rng,lo,hi)=>lo+Math.floor(Math.max(0,Math.min(.999999,rng()))*(hi-lo+1))
const lanes=['Левый','Центр','Правый']
const laneX=[19,50,81]
const asset=name=>new URL('../assets/game/'+name,import.meta.url).href
const actors=Array.from({length:4},(_,i)=>asset('snow-sprite-'+(i+1)+'.webp'))
const ground=asset('snow-arena.webp')
const assets=[ground,...actors]
const avatar=i=>`<img class="sn-sprite" src="${actors[i]}" alt="" draggable="false">`
const FLIGHT=225
export function start(rng,cfg){
 const duration=rule(cfg?.round,10000,60000,DURATION)
 const required=rule(cfg?.hits,1,36,REQUIRED),maxStrikes=rule(cfg?.strikes,1,6,MAX_STRIKES)
 const scale=duration/DURATION,stretch=n=>Math.round(n*scale),targets=[]
 // Four disjoint columns guarantee pointer reachability; secondary phases and lifetime are seeded.
 for(let wave=0;wave<9;wave++){
  for(let col=0;col<4;col++){
   const begins=stretch(160+wave*3780+pick(rng,0,460))
   targets.push({id:wave*4+col,key:col+1,begins,ends:Math.min(duration,begins+stretch(pick(rng,2920,3250))),x:16+col*22.65,y:51+pick(rng,-13,13),rx:pick(rng,31,55)/10,ry:pick(rng,24,55)/10,phase:pick(rng,0,628)/100,speed:pick(rng,17,25)/10000,tone:pick(rng,0,3),motion:pick(rng,0,3)})
  }
 }
 const attacks=[]
 let warn=Math.max(2000,stretch(pick(rng,3130,3570)))
 while(warn+1460<duration){
  const at=warn+pick(rng,1150,1440)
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
const mounts=new WeakMap()

const iconDot='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 5l3 3 3-3m-6 14 3-3 3 3M5 8v4l-3 3m17 1v-4l3-3M5 16v-4L2 9m17-1v4l3 3" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/></svg>'
function mount(host,api,s){
 host.innerHTML=`<article class="sn-shell sn-v67"><div class="sn-mark" aria-hidden="true"><span><i></i> СНЕЖНАЯ АРЕНА</span><strong>РАУНД 01</strong></div>
 <div class="sn-arena" tabindex="0" role="group" aria-label="Снежная арена. Клавиши 1–4 бросают снежок; стрелки влево и вправо меняют полосу.">
  <img class="sn-landscape" src="${ground}" alt="" draggable="false"><div class="sn-haze" aria-hidden="true"></div>
  <div class="sn-visor" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <header class="sn-head">
   <div class="sn-hits"><small>Попадания</small><b data-sn-count>00 <em>/ ${s.required}</em></b></div>
   <div class="sn-sight" aria-hidden="true"><svg viewBox="0 0 42 42" fill="none" stroke="currentColor"><circle cx="21" cy="21" r="13"/><path d="M21 2v12m0 14v12M2 21h12m14 0h12"/><circle cx="21" cy="21" r="1.5" fill="currentColor"/></svg></div>
   <div class="sn-integrity"><small>Здоровье</small><span class="sn-health" role="img" data-sn-health>${iconDot.repeat(s.maxStrikes)}</span></div>
  </header>
  <div class="sn-danger" data-sn-danger hidden aria-hidden="true"></div>
  <img class="sn-thrower" src="${actors[1]}" alt="" hidden><div class="sn-incoming" data-sn-incoming hidden aria-hidden="true"></div><div class="sn-flight" hidden aria-hidden="true"></div><div class="sn-flight" hidden aria-hidden="true"></div>
  <div class="sn-fx" data-sn-fx aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><b>+1</b></div>
  <div class="sn-roster"></div>
  <div class="sn-marker" data-sn-marker aria-hidden="true"><b></b><small>ТЫ</small></div>
  <div class="sn-corridor" data-sn-corridor aria-hidden="true">${lanes.map((_,i)=>`<i data-sn-cell="${i}"></i>`).join('')}</div>
  <div class="sn-message" data-sn-message role="status" aria-live="polite">Снеговики на подходе.</div>
 </div>
 <div class="sn-command" role="group" aria-label="Сменить полосу уклонения">
  ${lanes.map((x,i)=>`<button type="button" class="sn-lane" data-sn-lane="${i}" aria-keyshortcuts="${['ArrowLeft','ArrowDown','ArrowRight'][i]}" aria-pressed="${i===1}"><kbd>${['←','↓','→'][i]}</kbd><span>${x}</span></button>`).join('')}
 </div>
 <p class="sn-help"><span>Бросок: снеговик или <kbd>1</kbd>–<kbd>4</kbd></span><span>Уклонение: полоса или <kbd>←</kbd> <kbd>↓</kbd> <kbd>→</kbd></span></p>
 </article>`
 const find=x=>host.querySelector(x)
 const ctx={state:null,arena:find('.sn-arena'),count:find('[data-sn-count]'),health:find('[data-sn-health]'),marker:find('[data-sn-marker]'),danger:find('[data-sn-danger]'),incoming:find('[data-sn-incoming]'),thrower:find('.sn-thrower'),flight:[...host.querySelectorAll('.sn-flight')],fx:find('[data-sn-fx]'),message:find('[data-sn-message]'),list:find('.sn-roster'),controls:[...host.querySelectorAll('[data-sn-lane]')],cells:[...host.querySelectorAll('[data-sn-cell]')],targets:[],lane:-1,hits:-1,strikes:-1,shot:-1,warn:-1,flash:-1,messageText:''}
 const onClick=(ev)=>{
  const button=ev.target.closest?.('[data-sn-target],[data-sn-lane]')
  const s=ctx.state
  if(!s||s.result)return
  if(button?.hasAttribute('data-sn-target')) api.send({type:'throw',id:Number(button.dataset.snTarget),reduced:api.reduced})
  else if(button?.hasAttribute('data-sn-lane')) api.send({type:'move',lane:Number(button.dataset.snLane)})
  else if(ctx.arena.contains(ev.target))api.send({type:'throw',reduced:api.reduced})
 }
 const onKey=(ev)=>{
  const s=ctx.state
  if(!s||s.result||ev.altKey||ev.metaKey||ev.ctrlKey||ev.repeat)return
  const delta=['ArrowLeft','a','A','ф','Ф'].includes(ev.key)?-1:['ArrowRight','d','D','в','В'].includes(ev.key)?1:0
  if(delta){ev.preventDefault();api.send({type:'move',delta});return}
  if(ev.key==='ArrowDown'){ev.preventDefault();api.send({type:'move',lane:1});return}
  if(/^[1-4]$/.test(ev.key)){
   ev.preventDefault();const now=api.now(),z=s.targets.find(x=>x.key===Number(ev.key)&&visible(s,x,now))
   if(z)api.send({type:'throw',id:z.id,reduced:api.reduced})
  }
 }
 host.addEventListener('click',onClick);host.addEventListener('keydown',onKey)
 ctx.cleanup=()=>{host.removeEventListener('click',onClick);host.removeEventListener('keydown',onKey)}
 return ctx
}
function position(ctx,s,t,reduced){
 if(s.result)return
 for(let i=0;i<ctx.targets.length;i++){
  const entry=ctx.targets[i],z=s.targets[i]
  const alive=visible(s,z,t)
  if(entry.visible!==alive){
   if(!alive&&document.activeElement===entry.button)ctx.arena.focus({preventScroll:true})
   entry.button.hidden=!alive;entry.visible=alive
  }
  if(alive){
   const [x,y]=targetAt(z,t,reduced)
   // Only small composited sprite anchors are animated; terrain and controls never repaint.
   const dx=Math.round((x-z.x)*ctx.width*.1)*.1,dy=Math.round((y-z.y)*ctx.height*.1)*.1
   const next=`translate3d(${dx}px,${dy}px,0)`
   if(entry.transform!==next){entry.button.style.transform=next;entry.transform=next}
  }
 }
 const flying=(s.shots??[]).filter(q=>!q.done&&q.arrival>t)
 for(let i=0;i<ctx.flight.length;i++){
  const el=ctx.flight[i],q=flying[i]
  el.hidden=!q||reduced
  if(!q||reduced)continue
  const p=Math.max(0,Math.min(1,(t-q.at)/FLIGHT))
  const x=laneX[q.lane]+(q.x-laneX[q.lane])*p
  const y=86+(q.y-86)*p-12*Math.sin(p*Math.PI)
  const dx=(q.x-laneX[q.lane])*ctx.width*.01
  const dy=(q.y-86-12*Math.PI*Math.cos(p*Math.PI))*ctx.height*.01
  el.style.transform=`translate3d(${(x*ctx.width*.01).toFixed(1)}px,${(y*ctx.height*.01).toFixed(1)}px,0) rotate(${Math.atan2(dy,dx)}rad)`
 }
 const warning=s.warning
 if(warning&&(!reduced||ctx.incoming.hidden)){
  const p=s.practice?.36:Math.max(0,Math.min(1,(t-warning.warn)/(warning.at-warning.warn)))
  const x=warning.source+(laneX[warning.target]-warning.source)*p
  const y=24+61*p-15*Math.sin(p*Math.PI)
  ctx.incoming.style.transform=`translate3d(${(x*ctx.width*.01).toFixed(1)}px,${(y*ctx.height*.01).toFixed(1)}px,0) rotate(${Math.atan2((61-15*Math.PI*Math.cos(p*Math.PI))*ctx.height,(laneX[warning.target]-warning.source)*ctx.width)}rad)`
  ctx.incoming.hidden=false
 }
}
function view(host,s,api){
 let ctx=mounts.get(host)
 if(!ctx||!host.contains(ctx.arena)){
  if(ctx)dispose(host)
  ctx=mount(host,api,s);mounts.set(host,ctx)
  ctx.list.innerHTML=s.targets.map(z=>`<button type="button" hidden class="sn-target" data-sn-target="${z.id}" aria-label="Снеговик ${z.key}" style="left:${z.x}%;top:${z.y}%"><div>${avatar(z.tone)}<kbd>${z.key}</kbd></div></button>`).join('')
  ctx.targets=[...ctx.list.children].map(button=>({button,visible:false,transform:''}))
  ctx.width=ctx.arena.clientWidth;ctx.height=ctx.arena.clientHeight
  const resize=()=>{ctx.width=ctx.arena.clientWidth;ctx.height=ctx.arena.clientHeight}
  if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(resize);observer.observe(ctx.arena);ctx.resize=()=>observer.disconnect()}
  ctx.arena.focus({preventScroll:true})
 }
 ctx.state=s
 const now=api.now()
 if(ctx.hits!==s.hits){ctx.count.innerHTML=`${String(s.hits).padStart(2,'0')} <em>/ ${s.required}</em>`;ctx.hits=s.hits}
 if(ctx.strikes!==s.strikes){[...ctx.health.children].forEach((n,i)=>n.classList.toggle('sn-spent',i>=s.maxStrikes-s.strikes));ctx.health.setAttribute('aria-label',`Осталось ${s.maxStrikes-s.strikes} из ${s.maxStrikes}`);ctx.strikes=s.strikes}
 if(ctx.lane!==s.lane){
  if(ctx.lane>=0)api.sound('tap')
  ctx.lane=s.lane
  ctx.marker.style.left=laneX[s.lane]+'%'
  ctx.controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===s.lane)))
  ctx.cells.forEach((b,i)=>b.classList.toggle('is-player',i===s.lane))
 }
 const launched=(s.shots??[]).at(-1)
 if(launched&&ctx.shot!==launched.at){
  ctx.shot=launched.at
  if(now-launched.at<FLIGHT)api.sound('snow-throw')
 }
 if(Number.isInteger(s.missCount)&&ctx.missCount!==s.missCount){
  // Signal only a fresh resolved miss; do not replay history after opening.
  if(ctx.missCount!=null&&s.missCount>ctx.missCount)api.sound('snow-miss')
  ctx.missCount=s.missCount
 }
 if(s.impact&&ctx.impact!==s.impact.at){
  ctx.impact=s.impact.at
  if(now-s.impact.at<350){
   api.sound('snow-hit')
   const fx=ctx.fx,n=s.impact
   fx.dataset.flare=String((Number(fx.dataset.flare??0)+1)%2)
   fx.dataset.kind='hit'
   fx.style.setProperty('--shot-x',n.x+'%');fx.style.setProperty('--shot-y',n.y+'%')
   fx.style.setProperty('--sn-hit-sprite',`url(${actors[s.targets.find(z=>z.id===n.id)?.tone??0]})`)
  }
 }
 if(ctx.warn!==(s.warning?.warn??-1)){
  ctx.warn=s.warning?.warn??-1
  ctx.danger.hidden=!s.warning;ctx.incoming.hidden=true;ctx.thrower.hidden=!s.warning
  ctx.controls.forEach((b,i)=>b.classList.toggle('is-danger',i===s.warning?.target))
  if(s.warning){
   ctx.danger.dataset.lane=s.warning.target
   ctx.thrower.style.left=s.warning.source+'%'
   ctx.danger.style.setProperty('--sn-warning-ms',Math.max(1,s.warning.at-now)+'ms')
   api.sound('warning',1)
  }
 }
 if(s.flash&&ctx.flash!==s.flash.at){
  ctx.flash=s.flash.at
  if(now-s.flash.at<430){
   api.sound(s.flash.kind==='strike'?'snow-damage':'dodge',s.flash.kind==='strike'?0:4)
   ctx.arena.dataset.flash=s.flash.kind+String(s.attackIndex%2)
  }
 }
 const message=s.practice?(s.practice==='throw'?'1/2 · Нажми на снеговика.':'2/2 · Уйди с подсвеченной полосы.') : s.warning?(s.lane===s.warning.target?'В ТЕБЯ ЛЕТИТ СНЕЖОК · СМЕНИ ПОЛОСУ':'УГРОЗА · НЕ ВОЗВРАЩАЙСЯ НА ЯРКУЮ ПОЛОСУ'):
  s.flash&&now-s.flash.at<1300?(s.flash.kind==='strike'?'В тебя попали. Следи за полосами.':'Увернулся! Бросай дальше.') :
  s.hits>=s.required?'Цель выполнена · продержись до конца':'Бросай в снеговиков · уходи из-под удара'
 if(message!==ctx.messageText){ctx.message.textContent=message;ctx.messageText=message}
 ctx.arena.classList.toggle('sn-alert',Boolean(s.warning))
 ctx.arena.classList.toggle('sn-evading',Boolean(s.warning&&s.lane!==s.warning.target))
 ctx.arena.classList.toggle('sn-teach-throw',s.practice==='throw')
 ctx.arena.classList.toggle('sn-teach-dodge',s.practice==='dodge')
 ctx.arena.classList.toggle('sn-quiet',Boolean(api.reduced))
 position(ctx,s,now,api.reduced)
}
function animate(host,s,t,api){
 const ctx=mounts.get(host)
 if(ctx)position(ctx,s,t,api.reduced)
}
function dispose(host){
 const ctx=mounts.get(host)
 if(ctx){ctx.cleanup();ctx.resize?.();mounts.delete(host)}
}
const hud=(s,_t)=>`${s.hits}/${s.required} целей · ${s.maxStrikes-s.strikes} из ${s.maxStrikes} снежинок`
function tutorial(host,api){
 const inserted=!host.classList.contains('trial-snowman')
 if(inserted)host.classList.add('trial-snowman')
 const now=()=>performance.now()-began,began=performance.now()
 const s=start(()=>.42,{hits:1})
 s.practice='throw';s.targets=[{id:0,key:1,begins:0,ends:Infinity,x:57,y:49,rx:0,ry:0,phase:0,speed:0,tone:0}]
 s.attacks=[];s.duration=Infinity
 let raf=0,stopped=false
 const cleanup=(keepClass=false)=>{
  stopped=true;cancelAnimationFrame(raf);dispose(host)
  if(inserted&&!keepClass)host.classList.remove('trial-snowman')
 }
 const viewApi={
  get reduced(){return Boolean(api.reduced)},now,sound:(kind,n)=>api.sound(kind,n),
  send(action){
   if(stopped)return
   if(s.practice==='throw'&&action.type==='throw'&&action.id===0){step(s,action,now());view(host,s,viewApi)}
   if(s.practice==='dodge'&&action.type==='move'&&
    (Number.isInteger(action.lane)?action.lane!==1:Boolean(action.delta))){
    api.sound('dodge');cleanup(true)
    host.innerHTML='<div class="sn-tutorial-finish"><strong>Цель поражена. Ты уклонился!</strong><p>Попади 24 раза и продержись 35 секунд. Перед ударом уходи с яркой полосы.</p><button class="primary" type="button" data-sn-tutorial-done>К правилам</button></div>'
    const button=host.querySelector('[data-sn-tutorial-done]')
    button.onclick=api.done;button.focus({preventScroll:true})
   }
  },
 }
 const loop=()=>{
  if(stopped||!host.isConnected||!host.querySelector('.sn-arena')){cleanup();return}
  const t=now()
  if(s.practice==='throw'&&step(s,{type:'tick'},t)){
   if(s.hits){s.practice='dodge';s.warning={source:48,target:1,warn:t,at:t+60000}}
   view(host,s,viewApi)
  }
  animate(host,s,t,viewApi);raf=requestAnimationFrame(loop)
 }
 view(host,s,viewApi);raf=requestAnimationFrame(loop)
 return ()=>cleanup()
}
export default {start,step,view,review,animate,css:'snow-v67.css',dispose,hud,tutorial,assets}
