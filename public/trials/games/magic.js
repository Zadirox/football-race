const RUNES=[
 {name:'Иней',ink:'#a7efff',slug:'frost'},
 {name:'Комета',ink:'#ffdd97',slug:'comet'},
 {name:'Грань',ink:'#bcb4ff',slug:'prism'},
 {name:'Прилив',ink:'#83f8e3',slug:'tide'},
 {name:'Месяц',ink:'#ece6ff',slug:'moon'},
 {name:'Жар',ink:'#ffb097',slug:'ember'},
]
export const MAGIC_LENGTHS=[4,6,8]
const ASSETS=RUNES.map(r=>new URL('../assets/game/magic-'+r.slug+'.webp',import.meta.url).href)
const artifact=(i,extra='')=>`<img class="mg-artifact ${extra}" src="${ASSETS[i]}" alt="" draggable="false" decoding="async">`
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

function present(s){
 if(s.result||!['show','input'].includes(s.phase))return false
 const history=s.reviewRings??(s.reviewRings=[])
 const ring=history[s.round]??(history[s.round]={shown:[],answers:[],input:false})
 if(s.phase==='input'){
  if(ring.input)return false
  ring.input=true;return true
 }
 if(ring.shown.includes(s.shown))return false
 ring.shown.push(s.shown);return true
}
const reviewRune=(i,index)=>({label:RUNES[i].name,image:ASSETS[i],position:index+1})
function review(s,context){
 if(!s||(!s.result&&!['win','loss','timeout'].includes(context?.status)))return null
 const sequences=(s.reviewRings??[]).flatMap((data,n)=>{
  if(!data)return []
  const seq=s.rings[n]
  const enters=data.answers??[]
  // Only painted glyphs count as presented, even if a later input reached an
  // unpainted position after an elapsed-time catch-up.
  const positions=[...new Set(data.shown)].filter(i=>Number.isInteger(i)&&i>=0&&i<seq.length).sort((a,b)=>a-b)
  if(!positions.length&&!data.input)return []
  const mismatch=enters.findIndex((v,i)=>Number.isInteger(v)&&v!==seq[i])
  const missing=seq.length-positions.length
  const detail=n<s.completed?'Кольцо собрано.':mismatch>=0?'Первый неверный знак: №'+(mismatch+1)+'.':
   data.input&&s.result?'Время ввода истекло.':'Кольцо не завершено.'
  return [{title:'Кольцо '+(n+1),player:enters.flatMap((r,i)=>Number.isInteger(r)&&RUNES[r]?[reviewRune(r,i)]:[]),
   correct:positions.map(i=>reviewRune(seq[i],i)),firstMismatch:mismatch>=0?mismatch:undefined,
   detail:detail+(missing?' Часть знаков не была показана: '+missing+'.':''),unseen:missing}]
 })
 return {version:1,game:'magic',kind:'magic',summary:sequences.length?'Что показала игра и что ты нажал.':'В этой попытке ни одно кольцо не успело появиться.',
  stats:[{label:'Кольца',value:s.completed+' / 3'},{label:'Верные знаки',value:s.hits+' / 18'}],sequences}
}
const mounts=new WeakMap()
const arc=Array.from({length:6},(_,i)=>`<i style="--bearing:${60*i}deg;--stone:${RUNES[i].ink}"></i>`).join('')
const stars=Array.from({length:14},(_,i)=>`<i style="--bearing:${137.5*i}deg;--distance:${40+(i%5)*12}%;--delay:${(.17*i).toFixed(2)}s"></i>`).join('')
function mount(host,api){
 host.classList.add('trial-magic')
 host.innerHTML=`<section class="mg-temple" aria-label="Сердце города">
   <header class="mg-inscription">
   <div class="mg-status"><small class="mg-state"></small><b class="mg-title"></b><span class="mg-detail"></span></div>
   <div class="mg-rounds" aria-label="Кольца"></div>
  </header>
  <div class="mg-chamber">
   <div class="mg-aurora" aria-hidden="true"></div><div class="mg-stars" aria-hidden="true">${stars}</div>
   <div class="mg-platform" aria-hidden="true"><div class="mg-etch"></div><div class="mg-etch mg-etch-inner"></div></div>
   <div class="mg-wheel" aria-hidden="true">
    <div class="mg-ring mg-ring-line"></div><div class="mg-ring mg-ring-inner"></div><div class="mg-crystals">${arc}</div>
    <div class="mg-sigil">${RUNES.map((r,i)=>`<span data-sigil="${i}" style="--rune:${r.ink}" hidden>${artifact(i)}</span>`).join('')}
     <svg class="mg-dormant" viewBox="0 0 64 64"><path d="M32 4l21 14v28L32 60 11 46V18zM32 4v56M11 18l21 14 21-14M11 46l21-14 21 14"/></svg>
    </div>
   </div>
   <div class="mg-altar" role="group" aria-label="Шесть магических знаков">${RUNES.map((r,i)=>`<button type="button" class="mg-rune" data-rune="${i}" style="--rune:${r.ink};--x:${[50,84,84,50,16,16][i]}%;--y:${[13,32,71,90,71,32][i]}%" aria-keyshortcuts="${i+1}" aria-label="${r.name}, клавиша ${i+1}"><kbd>${i+1}</kbd>${artifact(i)}<span>${r.name}</span></button>`).join('')}</div>
  </div>
  <div class="mg-runeline"><div class="mg-progress" aria-label="Знаки текущего кольца"></div>
  <p class="mg-hint">Нажимай артефакты на алтаре или клавиши <kbd>1</kbd>–<kbd>6</kbd>.</p></div>
  <span class="mg-sr" aria-live="polite" aria-atomic="true"></span>
 </section>`
 const get=c=>host.querySelector(c), els={
   temple:get('.mg-temple'),state:get('.mg-state'),title:get('.mg-title'),detail:get('.mg-detail'),rounds:get('.mg-rounds'),
   progress:get('.mg-progress'),wheel:get('.mg-wheel'),dormant:get('.mg-dormant'),live:get('.mg-sr'),
   runes:[...host.querySelectorAll('.mg-rune')],sigils:[...host.querySelectorAll('[data-sigil]')],
 }
 const ctx={...els,api,s:null,note:null,token:null,lastHits:null,lastPhase:null,lastRound:null,lastLit:null,frame:null,lastPresentation:null}
 const pressed=e=>{
   const target=e.target instanceof Element?e.target.closest('[data-rune]'):null
   if(!target||!host.contains(target)||ctx.s?.phase!=='input')return
   ctx.api.send({type:'rune',index:Number(target.dataset.rune)})
 }
 const keys=e=>{
   if(!host.isConnected||host.hidden||!host.getClientRects().length||ctx.s?.phase!=='input'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||!(/^[1-6]$/.test(e.key)))return
   if(e.target instanceof HTMLElement&&(e.target.matches('input,textarea,select')||e.target.isContentEditable))return
   e.preventDefault();ctx.api.send({type:'rune',index:+e.key-1})
 }
 host.addEventListener('click',pressed)
 document.addEventListener('keydown',keys)
 ctx.dispose=()=>{host.removeEventListener('click',pressed);document.removeEventListener('keydown',keys)}
 mounts.set(host,ctx);return ctx
}
function view(host,s,api){
 const m=mounts.get(host)||mount(host,api)
 m.api=api;m.s=s
 const sequence=s.rings[s.round],len=sequence.length,input=s.phase==='input'
 const pending=input?Math.min(s.pending?.length??0,len-s.entered):0
 const active=s.phase==='show'?sequence[s.shown]:null
 const phaseChanged=m.lastPhase!==s.phase||m.lastRound!==s.round||(s.phase==='show'&&m.lastShown!==s.shown)
 m.temple.dataset.phase=s.phase;m.temple.dataset.ring=String(s.round+1);m.temple.dataset.reduced=String(!!api.reduced)
 m.wheel.style.setProperty('--beam',active===null?'var(--accent, #8eeed6)':RUNES[active].ink)
 for(let i=0;i<6;i++){
  const showSigil=i===active
  m.sigils[i].hidden=!showSigil
  if(showSigil && phaseChanged){
   const art=m.sigils[i].querySelector('.mg-artifact')
   if(art){ art.style.animation='none'; void art.offsetWidth; art.style.animation='' }
  }
  m.runes[i].setAttribute('aria-disabled',String(!input))
  m.runes[i].dataset.lit=String(showSigil)
  m.runes[i].toggleAttribute('data-awaiting',pending>0&&i===s.pending.at(-1))
  m.runes[i].tabIndex=input?0:-1
 }
 m.dormant.toggleAttribute('hidden',active!==null)
 const show=s.phase==='gap'||s.phase==='show'
 const preparing=s.phase==='prepare'
 m.temple.dataset.visibleIndex=active===null?'':String(active)
 m.temple.dataset.phaseDeadline=String(s.deadline??'')
 const practice=s.rings.length===1
 m.state.textContent=practice?'Бесплатная тренировка':preparing&&s.round?'Кольцо собрано':'Сердце города'
 m.title.textContent=preparing?'Приготовься':input?'Теперь повтори':s.result?.won?(practice?'Точно!':'Город пробудился'):s.result?'Свет погас':'Запоминай'
 m.detail.textContent=show?`${s.shown+1} / ${len}${active!==null?' · '+RUNES[active].name:''}`:input?`${s.entered} / ${len} · Тот же порядок`:preparing?`Будет знаков: ${len}`:''
 if(phaseChanged||m.lastHits!==s.hits){
  m.rounds.innerHTML=(practice?[len]:MAGIC_LENGTHS).map((n,i)=>`<span class="${i<s.completed?'is-done':i===s.round?'is-current':''}" aria-label="Кольцо ${i+1}: ${n} рун">${['I','II','III'][i]}</span>`).join('')
 }
 if(phaseChanged||m.lastHits!==s.hits||m.lastPending!==pending){
  m.progress.innerHTML=Array.from({length:len},(_,i)=>`<i class="${input&&i<s.entered?'filled':pending&&i<s.entered+pending?'awaiting':active!==null&&i===s.shown?'live':show&&i<s.shown?'seen':''}"></i>`).join('')
 }
 if(active!==null&&phaseChanged){
  m.live.textContent=`${s.shown+1}. ${RUNES[active].name}`
 }else if(input&&(phaseChanged||m.lastHits!==s.hits||m.lastPending!==pending))m.live.textContent=`Повтори последовательность. Подтверждено ${s.entered} из ${len}.${pending?' Ожидают подтверждения: '+pending+'.':''}`
 if(m.lastHits!==null&&s.hits>m.lastHits&&(input||preparing)){
  const r=m.runes[(preparing?s.rings[s.round-1]:sequence)[preparing?s.rings[s.round-1].length-1:s.entered-1]]
  if(r&&!api.reduced&&typeof r.animate==='function')r.animate([{filter:'brightness(1.75)'},{filter:'brightness(1)'}],{duration:220})
  api.sound('tap')
 }
 if(preparing&&phaseChanged&&s.round>0&&m.lastRound!==null)api.sound('round',s.round)
 if(phaseChanged){
  const at=Math.round(api.now())
  if(m.lastPhase==='show'&&m.lastPresentation!==null)api.record?.('magic-hidden',{round:m.lastRound+1,index:m.lastShown+1,visibleFor:at-m.lastPresentation})
  if(active!==null){
   m.lastPresentation=at
   m.lastShown=s.shown
   api.record?.('magic-shown',{round:s.round+1,index:s.shown+1,artifact:active,at,scheduled:s.deadline-s.durations.glyph})
  }else m.lastPresentation=null
 }
 m.lastHits=s.hits;m.lastPhase=s.phase;m.lastRound=s.round;m.lastLit=active;m.lastPending=pending
 if(preparing&&s.deadline!==null)api.timer?.(s.deadline,`Подготовка · кольцо ${s.round+1}`)
 if(input&&s.deadline!==null)api.timer?.(s.deadline,`Ввод · кольцо ${s.round+1}`)
 if(show&&s.deadline!==null){
   const rest=(len-1-s.shown)*(s.durations.glyph+s.durations.gap)
   api.timer?.(s.deadline+rest+(active!==null?s.durations.gap:0),`Показ · кольцо ${s.round+1}`)
 }
}
function animate(host,s,t,api){
 const m=mounts.get(host)
 if(!m)return
 // Exactly one tone per shown rune; no burst of missed tones after resuming.
 const key=s.phase==='show'?`${s.round}:${s.shown}`:null
 if(key!==null&&key!==m.token&&t<s.deadline){
  m.token=key
  if(t<s.deadline-s.durations.glyph+245)api.sound('rune',s.rings[s.round][s.shown])
 }
}
/** Called before the scheduler consumes overdue transitions. A delay is voidable
 * only when this one foreground mount observed both sides of the missed boundary.
 * Host suspend() clears continuity; an initially loaded mid-show is never replayed. */
function inspectFrame(host,t){
 const m=mounts.get(host)
 if(!m||!Number.isFinite(t)||document.hidden)return null
 const previous=m.frame;m.frame=t
 if(previous===null||t-previous<350||t<=previous)return null
 const s=m.s
 if(!s||s.result||s.deadline==null)return null
 const next=s.phase==='prepare'?s.deadline
   :s.phase==='gap'&&s.shown+1<s.rings[s.round].length?s.deadline
   :s.phase==='show'&&s.shown+1<s.rings[s.round].length?s.deadline+s.durations.gap:null
 if(next===null||previous>=next||t-next<Math.min(360,s.durations.glyph*.29))return null
 m.api.record?.('magic-presentation-missed',{round:s.round+1,scheduled:next,observed:t,frameGap:Math.round(t-previous)})
 return 'presentation'
}
function dispose(host){
 const m=mounts.get(host)
 if(m)m.dispose()
 mounts.delete(host)
}
function tutorial(host,api){
 // Separate, fixed two-artifact rehearsal; no service, attempt, timer, progress, or cleanup writes.
 let timers=[],closed=false
 const stop=()=>{closed=true;timers.forEach(clearTimeout);timers=[];dispose(host)}
 const restart=()=>{
   dispose(host);timers.forEach(clearTimeout);timers=[]
   const state={...start(()=>0),rings:[[1,4]],durations:{glyph:1200,gap:300,prepare:1000,input:[Infinity]},deadline:1000}
   const at=performance.now()
   const now=()=>performance.now()-at
   const info=document.createElement('p');info.className='mg-teach-message';info.setAttribute('role','status')
   const render=()=>{
      view(host,state,local)
      if(!host.querySelector('.mg-teach-message'))host.querySelector('.mg-temple')?.append(info)
   }
   const local={...api,now,reduced:api.reduced,timer:()=>{},send(action){
    if(state.phase!=='input'||closed)return
    if(action.index===state.rings[0][state.entered]){
     state.entered++;state.hits++
     if(state.entered===2){
      state.phase='done';state.result={won:true};state.deadline=null
      render();api.sound('round');info.textContent='Готово: ты запомнил оба знака.'
      const ok=document.createElement('button');ok.type='button';ok.className='mg-teach-button';ok.textContent='К испытанию';ok.onclick=()=>{stop();api.done?.()};info.after(ok);ok.focus({preventScroll:true})
     }else render()
    }else{
     api.sound('bad');info.textContent='Порядок не совпал. Сейчас покажем ещё раз.'
     state.phase='prepare';render();timers.push(setTimeout(()=>{if(!closed)restart()},950))
    }
   }}
   const go=()=>{
    if(closed||!host.isConnected)return
    step(state,{type:'tick'},now())
    render();animate(host,state,now(),local)
    if(state.phase!=='input'&&state.deadline!==null)timers.push(setTimeout(go,Math.max(1,state.deadline-now()+4)))
   }
   go()
 }
 restart()
 return stop
}
export default {start,step,view,present,review,animate,inspectFrame,tutorial,assets:ASSETS,css:'magic.css',
 suspend(host){const m=mounts.get(host);if(m){m.frame=null;m.lastPresentation=null;if(m.s?.phase==='show')m.token=`${m.s.round}:${m.s.shown}`}},
 hud:s=>({label:'Кольцо '+(s.round+1)+' / 3',value:s.hits+' / 18'}),dispose
}
